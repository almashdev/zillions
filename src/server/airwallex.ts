import 'server-only';
import { airwallexAdapter, airwallexApi, cardRefusedAlert, cardSetupFromEnv, type AirwallexAdapter, type CardSetup, type Intent } from '@almash/kit/payments';
import { call, type JsonArg } from './db';
import type { AppFunction } from '@/lib/db/types';
import { env } from './env';
import type { Order } from '@/types/database';

// Card payments on Airwallex (REQ-064: one joint Almash account, kit 0.4.9). Airwallex is on only with
// AIRWALLEX_CLIENT_ID and AIRWALLEX_API_KEY; with either missing cards are off and the order page shows the Interac
// e-Transfer steps. One Airwallex payment per order and total (the idempotency key), kept on the order as its session id;
// a paid payment settles the order through app.stripe_event_apply (amount checked against the order total, once per event id).
const g = globalThis as unknown as { __zilAwx?: CardSetup };

function setup(): CardSetup {
  g.__zilAwx ??= cardSetupFromEnv({ PAYMENTS_PROVIDER: env.paymentsProvider, AIRWALLEX_CLIENT_ID: process.env.AIRWALLEX_CLIENT_ID, AIRWALLEX_API_KEY: process.env.AIRWALLEX_API_KEY,
    AIRWALLEX_WEBHOOK_SECRET: process.env.AIRWALLEX_WEBHOOK_SECRET, AIRWALLEX_ENV: process.env.AIRWALLEX_ENV, ALMASH_ENV: process.env.APP_ENV === 'production' ? 'production' : process.env.APP_ENV },
  (c) => airwallexAdapter(airwallexApi(c), { env: c.env, descriptor: 'ZILLIONS', brand: 'Zillions', customerPrefix: 'ZL',
    // a payment that will not open is told to the Admins and Finance (app.card_payment_refused, 0093); the To do closes when the order is paid or ends
    onRefused: cardRefusedAlert(() => ({ rpc: (fn, a) => call(fn as AppFunction, a!.p as JsonArg) }), { url: () => '/staff/orders' }) }));
  return g.__zilAwx;
}
/** The Airwallex adapter, only when Airwallex is the card processor with its keys (else null: cards off). */
export const airwallexOnly = (): AirwallexAdapter | null => { try { const p = setup(); return p.provider === 'airwallex' ? (p.adapter as AirwallexAdapter) : null; } catch { return null; } };
export const airwallexSecret = (): string | null => { try { return setup().webhookSecret; } catch { return null; } };

type PayOrder = Pick<Order, 'id' | 'number' | 'total_cents'>;
/** The order's Airwallex payment (made once per order and total; a repeat returns the same one while its form is fresh). */
export async function orderIntent(a: AirwallexAdapter, o: PayOrder): Promise<Intent> {
  const i = await a.createIntent({ amountCents: o.total_cents, customerId: '', capture: 'automatic', saveCard: false, description: `Zillions order ${o.number}`,
    metadata: { order_id: o.id, order_number: o.number }, idempotencyKey: `order:${o.id}:${o.total_cents}` });
  await call('order_set_session', o.id, i.id);
  return i;
}

/** An Airwallex payment's state applied to its order (paid or declined), once per payment and state. */
export async function applyIntent(i: Intent, eventId?: string): Promise<Record<string, unknown>> {
  const orderId = i.metadata?.order_id;
  if (!orderId || !/^[0-9a-f-]{36}$/.test(orderId)) return { ok: true, applied: false, reason: 'not_an_order' };
  if (i.status === 'succeeded') {
    return call('stripe_event_apply', { id: eventId ?? `airwallex:${i.id}:paid`, type: 'payment_intent.succeeded', payment_intent: i.id, session_id: i.id, reference: orderId, amount_cents: i.amountReceivedCents });
  }
  if (i.lastError) {
    return call('stripe_event_apply', { id: eventId ?? `airwallex:${i.id}:failed:${Date.now()}`, type: 'payment_intent.payment_failed', payment_intent: i.id, reference: orderId, reason: i.lastError });
  }
  return { ok: true, applied: false, reason: 'not_paid_yet' };
}

/** A refund event: the refunds of the payment are read again from Airwallex and the order's refunded total is set once per refund. */
export async function applyRefund(a: AirwallexAdapter, refundId: string, intentId: string): Promise<Record<string, unknown>> {
  const made = (await a.api.refunds({ payment_intent_id: intentId, page_size: 100 })).items.filter((x) => String(x.status).toUpperCase() !== 'FAILED');
  const total = Math.round(made.reduce((t, x) => t + Number(x.amount ?? 0), 0) * 100);
  return call('stripe_event_apply', { id: `airwallex:refund:${refundId}`, type: 'charge.refunded', payment_intent: intentId, amount_cents: total });
}

/** A dispute event: the dispute is read again from Airwallex and kept for the Disputes desk (evidence due date, amount, reason). */
export async function applyDispute(a: AirwallexAdapter, disputeId: string, intentId: string): Promise<void> {
  const d = (await a.api.disputes({ payment_intent_id: intentId, size: 100 })).items.find((x) => x.id === disputeId);
  if (!d) return;
  await call('dispute_event', { dispute_id: d.id, intent_id: intentId, charge_id: null, status: String(d.status ?? 'unknown').toLowerCase(), amount: Math.round(Number(d.amount ?? 0) * 100),
    reason: d.reason?.type ?? null, evidence_due_at: d.due_at ?? null });
}

/** After the payment form says yes: read the payment again (the browser's word is never taken) and settle the order. */
export async function settleOrderCard(token: string): Promise<{ ok: boolean; message?: string }> {
  const a = airwallexOnly();
  if (!a) return { ok: false, message: 'Card payments are paused. Pay by Interac e-Transfer.' };
  const o = /^[0-9a-f]{48}$/.test(token) ? await call<Order | null>('order_by_token', token) : null;
  if (!o) return { ok: false, message: 'This order was not found.' };
  if (o.status !== 'new') return { ok: true };
  const i = await a.retrieveIntent((await orderIntent(a, o)).id);
  if (i.status !== 'succeeded') return { ok: false, message: i.lastError ?? 'The payment is not confirmed yet. Try again in a moment.' };
  const r = await applyIntent(i);
  return r.ok === false || r.reason === 'amount_mismatch' ? { ok: false, message: 'The payment could not be matched to this order. Our team has been told and will contact you.' } : { ok: true };
}
