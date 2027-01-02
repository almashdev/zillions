import 'server-only';
import { airwallexAdapter, airwallexApi, airwallexRecordCalls, cardRefusedAlert, cardSetupFromEnv, cardTroubleAlert, type AirwallexAdapter, type CardSetup, type Intent } from '@almash/kit/payments';
import { call, callNamed, type JsonArg } from './db';
import type { AppFunction } from '@/lib/db/types';
import { env } from './env';
import { viewKey } from './view-as';
import type { Order } from '@/types/database';

// Card payments on Airwallex (REQ-064: one joint Almash account, kit 0.4.9). Airwallex is on only with
// AIRWALLEX_CLIENT_ID and AIRWALLEX_API_KEY; with either missing cards are off and the order page shows the Interac
// e-Transfer steps. One Airwallex payment per order and amount owed (the idempotency key), kept on the order as its session
// id and in zil.card_forms until it is paid or closed; a paid payment settles the order through app.stripe_event_apply
// (amount checked against what the order owes, once per event id; money that is not the order's goes to Finance).
const g = globalThis as unknown as { __zilAwx?: CardSetup };

// a payment that will not open, or a card window that stayed empty, is told to the Admins and Finance, one To do an order or plan
// (app.card_payment_refused, 0093); the To do closes when the order is paid or ends
export const cardRefused = cardRefusedAlert(() => ({ rpc: (fn, a) => call(fn as AppFunction, a!.p as JsonArg) }), { url: (r) => (r.reference?.startsWith('PLAN-') ? '/staff/print-shops' : '/staff/orders') });

function setup(): CardSetup {
  g.__zilAwx ??= cardSetupFromEnv({ PAYMENTS_PROVIDER: env.paymentsProvider, AIRWALLEX_CLIENT_ID: process.env.AIRWALLEX_CLIENT_ID, AIRWALLEX_API_KEY: process.env.AIRWALLEX_API_KEY,
    AIRWALLEX_WEBHOOK_SECRET: process.env.AIRWALLEX_WEBHOOK_SECRET, AIRWALLEX_ENV: process.env.AIRWALLEX_ENV, ALMASH_ENV: process.env.APP_ENV === 'production' ? 'production' : process.env.APP_ENV },
  (c) => airwallexAdapter(airwallexApi(c), { env: c.env, descriptor: 'ZILLIONS', brand: 'Zillions', customerPrefix: 'ZL', onRefused: cardRefused }));
  return g.__zilAwx;
}
/** The Airwallex adapter, only when Airwallex is the card processor with its keys (else null: cards off). */
export const airwallexOnly = (): AirwallexAdapter | null => { try { const p = setup(); return p.provider === 'airwallex' ? (p.adapter as AirwallexAdapter) : null; } catch { return null; } };
export const airwallexSecret = (): string | null => { try { return setup().webhookSecret; } catch { return null; } };

type PayOrder = Pick<Order, 'id' | 'number'>;
interface CardFacts { status: string; due_cents: number; intent_id: string | null }
/** Null while an Admin views the customer's account: a page that is only looked at opens and settles no payment. Else:
 *  the order's Airwallex payment for what it still owes: the open one while its form is fresh, else a new one (one per
 *  order and amount; a repeat gives the same). A payment that went through already settles the order here. Null: nothing
 *  to pay. The one it replaces is closed by the next checkCardForms. */
export async function orderIntent(a: AirwallexAdapter, o: PayOrder): Promise<Intent | null> {
  if (await viewKey()) return null;
  let f = await call<CardFacts | null>('order_card', o.id);
  if (!f || f.due_cents <= 0) return null;
  const cur = f.intent_id ? await a.retrieveIntent(f.intent_id).catch(() => null) : null;
  if (cur?.status === 'succeeded') {
    await applyIntent(cur);
    // money that did not settle the order (an old amount) went to Finance: the order still needs its own payment
    const now = await call<CardFacts | null>('order_card', o.id);
    if (!now || now.due_cents <= 0) return cur;
    f = now;
  } else if (cur?.status === 'processing' || (cur?.clientSecret && cur.amountCents === f.due_cents)) return cur;
  const due = f.due_cents, spent = f.intent_id;
  const make = (idempotencyKey: string) => a.createIntent({ amountCents: due, customerId: '', capture: 'automatic', saveCard: false, description: `Zillions order ${o.number}`,
    metadata: { order_id: o.id, order_number: o.number }, idempotencyKey });
  let i = await make(`order:${o.id}:${due}`);
  // that amount had a payment before (closed, or used for an earlier part of this order): the next one follows it. Two people who
  // press at the same moment follow the same one, so they get the same new payment.
  for (let n = 0; n < 12 && (i.status === 'canceled' || i.status === 'succeeded'); n++) {
    if (i.status === 'succeeded') {
      if (i.id !== spent) await applyIntent(i);
      const now = await call<CardFacts | null>('order_card', o.id);
      if (!now || now.due_cents !== due) return i;   // it was the payment of this amount: the page reads the order again
    }
    i = await make(`order:${o.id}:${due}:after:${i.id}`);
  }
  if (i.id !== spent) await call('order_set_session', o.id, i.id);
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
    return call('stripe_event_apply', { id: eventId ?? `airwallex:${i.id}:failed:${i.chargeId ?? i.lastErrorCode}`, type: 'payment_intent.payment_failed', payment_intent: i.id, reference: orderId, reason: i.lastError });
  }
  return { ok: true, applied: false, reason: 'not_paid_yet' };
}

/** A refund event: the refunds of the payment are read again from Airwallex, and their total is applied once per refund and
 *  total: a refund the bank sends back later lowers the total, and Finance is told. */
export async function applyRefund(a: AirwallexAdapter, refundId: string, intentId: string): Promise<Record<string, unknown>> {
  const all = (await a.api.refunds({ payment_intent_id: intentId, page_size: 100 })).items, state = (x: { status?: unknown }) => String(x.status).toUpperCase(), made = all.filter((x) => state(x) !== 'FAILED');
  // a payment of a plan (0110) keeps its own refunds; the database knows which payments those are
  let plan = false;
  for (const x of all) plan = !!(await callNamed('refund_event', { p: { refund_id: String(x.id), intent_id: intentId, amount: Math.round(Number(x.amount ?? 0) * 100), status: ['ACCEPTED', 'SETTLED'].includes(state(x)) ? 'succeeded' : state(x) === 'FAILED' ? 'failed' : 'pending' } })) || plan;
  if (plan) return { ok: true, applied: true, plan: true };
  const total = Math.round(made.reduce((t, x) => t + Number(x.amount ?? 0), 0) * 100);
  return call('stripe_event_apply', { id: `airwallex:refund:${refundId}:${total}`, type: 'charge.refunded', payment_intent: intentId, amount_cents: total });
}

/** A dispute event: the dispute is read again from Airwallex and kept for the Disputes desk (evidence due date, amount, reason). */
export async function applyDispute(a: AirwallexAdapter, disputeId: string, intentId: string): Promise<void> {
  for (const c of await airwallexRecordCalls(a.api, { name: 'payment_dispute.read', object: { id: disputeId, payment_intent_id: intentId } })) await callNamed(c.fn, c.args);
}

interface FormDue { intent_id: string; status: string; due_cents: number; keep: boolean }
/** Reads the open card forms again (the tick, every minute; or one order's, now): a payment whose webhook was lost settles
 *  its order, and a form that must not take money any more (the order was paid by e-Transfer, was cancelled, or changed its
 *  total) is closed at Airwallex. Closing loses a race with a customer who pays that second: then the payment is applied,
 *  and the database gives it to Finance as an extra payment. */
export async function checkCardForms(orderId: string | null = null): Promise<{ read: number; lastError: string | null }> {
  const a = airwallexOnly();
  const due = a ? await call<FormDue[]>('card_forms_due', orderId, 20) : [];
  let lastError: string | null = null, failed = 0;
  for (const f of due) {
    try {
      let i = await a!.retrieveIntent(f.intent_id);
      if (i.lastError) lastError = i.lastError;
      if (['requires_payment_method', 'requires_action', 'requires_capture'].includes(i.status) && (!f.keep || i.amountCents !== f.due_cents)) {
        i = await a!.cancelIntent(f.intent_id, `closed:${f.intent_id}`).catch(() => a!.retrieveIntent(f.intent_id));
      }
      if (i.status === 'succeeded') await applyIntent(i);
      if (i.status === 'succeeded' || i.status === 'canceled') await call('card_form_closed', f.intent_id);
    } catch (e) {
      // a payment of another Airwallex account (the test one, before going live) is not ours to read
      if ((e as { status?: number }).status === 404) await call('card_form_closed', f.intent_id); else failed++;
    }
  }
  if (failed && !orderId) throw new Error(`${failed} of ${due.length} card payments could not be read from Airwallex`);
  return { read: due.length, lastError };
}

/** After a staff action that ends an order's card payment (paid by e-Transfer, another price, cancelled), its form closes at once; the
 *  tick does it when Airwallex does not answer now. */
export async function afterStaffAction(name: string, p: Record<string, unknown>): Promise<void> {
  const order = name === 'bank_receipt_settle' ? /^order:(.+)$/.exec(String(p.item ?? ''))?.[1] : p.id;
  if ((['order_payment', 'order_payment_fix', 'bank_receipt_settle', 'order_charge'].includes(name) || (name === 'order_status' && p.status === 'cancelled')) && typeof order === 'string') await checkCardForms(order).catch(() => {});
}

/** The card window did not open in the customer's browser: staff hear of it once an order, while something is owed on it. */
export async function orderCardTrouble(token: string, what: string): Promise<void> {
  const o = /^[0-9a-f]{48}$/.test(token) ? await call<Order | null>('order_by_token', token) : null;
  if (o && o.owed_cents > 0) await cardTroubleAlert(cardRefused, what, { reference: o.number });
}

/** After the payment form says yes: read the payment again (the browser's word is never taken) and settle the order. */
export async function settleOrderCard(token: string): Promise<{ ok: boolean; message?: string }> {
  if (!airwallexOnly()) return { ok: false, message: 'Card payments are paused. Pay by Interac e-Transfer.' };
  const read = () => call<Order | null>('order_by_token', token);
  const o = /^[0-9a-f]{48}$/.test(token) ? await read() : null;
  if (!o) return { ok: false, message: 'This order was not found.' };
  const r = await checkCardForms(o.id);
  const now = await read();
  if (now?.status === 'cancelled') return { ok: false, message: 'This order was cancelled. If your card was charged, our team has been told and gives it back.' };
  return now && now.owed_cents <= 0 ? { ok: true } : { ok: false, message: r.lastError ?? 'The payment is not confirmed yet. This page updates when it is.' };
}
