import 'server-only';
import { cardSetupFromEnv, dbHelcimStore, helcimAdapter, type CardSetup, type HelcimAdapter, type Intent, type PaymentsDb } from '@almash/kit/payments';
import { call, callNamed, type Arg } from './db';
import { env } from './env';
import type { Order } from '@/types/database';

// Card payments on Helcim (owner rule 2026-11-24: Helcim only, nothing on Stripe), ported from EJAR
// (src/integrations/payments). Helcim is on only with HELCIM_API_TOKEN and HELCIM_VERIFIER_TOKEN; with one missing
// cards are off and the order page shows the Interac e-Transfer steps. One Helcim payment per order and total (the
// idempotency key), kept on the order as its session id; a paid payment settles the order through the same
// app.stripe_event_apply a Stripe Checkout payment used (amount checked against the order total, once per event id).
const g = globalThis as unknown as { __zilHelcim?: CardSetup };
const db: PaymentsDb = { rpc: <T>(fn: string, args?: Record<string, unknown>) => callNamed<T>(fn as never, (args ?? {}) as Record<string, Arg>) };

function setup(): CardSetup {
  g.__zilHelcim ??= cardSetupFromEnv({ PAYMENTS_PROVIDER: env.paymentsProvider, HELCIM_API_TOKEN: process.env.HELCIM_API_TOKEN, HELCIM_VERIFIER_TOKEN: process.env.HELCIM_VERIFIER_TOKEN,
    HELCIM_TERMINAL_ID: process.env.HELCIM_TERMINAL_ID, ALMASH_ENV: process.env.APP_ENV === 'production' ? 'production' : process.env.APP_ENV },
  (token, terminalId) => helcimAdapter(token, dbHelcimStore(db), { terminalId, customerPrefix: 'ZL' }));
  return g.__zilHelcim;
}
/** The Helcim adapter, only when Helcim is the card processor with its keys (else null: cards off). */
export const helcimOnly = (): HelcimAdapter | null => { try { const p = setup(); return p.provider === 'helcim' ? (p.adapter as HelcimAdapter) : null; } catch { return null; } };
export const helcimVerifier = (): string | null => process.env.HELCIM_VERIFIER_TOKEN || null;

type PayOrder = Pick<Order, 'id' | 'number' | 'total_cents'>;
/** The order's Helcim payment (made once per order and total; a repeat returns the same one, with a live card window). */
export async function orderIntent(h: HelcimAdapter, o: PayOrder): Promise<Intent> {
  const i = await h.createIntent({ amountCents: o.total_cents, customerId: '', capture: 'automatic', saveCard: false, description: `Zillions order ${o.number}`,
    metadata: { order_id: o.id, order_number: o.number }, idempotencyKey: `order:${o.id}:${o.total_cents}` });
  await call('order_set_session', o.id, i.id);
  return i;
}

/** A Helcim payment's state applied to its order (paid or declined), once per payment and state. */
export async function applyIntent(i: Intent, eventId?: string): Promise<Record<string, unknown>> {
  const orderId = i.metadata?.order_id;
  if (!orderId || !/^[0-9a-f-]{36}$/.test(orderId)) return { ok: true, applied: false, reason: 'not_an_order' };
  if (i.status === 'succeeded') {
    return call('stripe_event_apply', { id: eventId ?? `helcim:${i.id}:paid`, type: 'payment_intent.succeeded', payment_intent: i.id, session_id: i.id, reference: orderId, amount_cents: i.amountReceivedCents });
  }
  if (i.lastError) {
    return call('stripe_event_apply', { id: eventId ?? `helcim:${i.id}:failed:${Date.now()}`, type: 'payment_intent.payment_failed', payment_intent: i.id, reference: orderId, reason: i.lastError });
  }
  return { ok: true, applied: false, reason: 'not_paid_yet' };
}

/** After the card window says yes: read the payment again (the browser's word is never taken) and settle the order. */
export async function settleOrderCard(token: string): Promise<{ ok: boolean; message?: string }> {
  const h = helcimOnly();
  if (!h) return { ok: false, message: 'Card payments are paused. Pay by Interac e-Transfer.' };
  const o = /^[0-9a-f]{48}$/.test(token) ? await call<Order | null>('order_by_token', token) : null;
  if (!o) return { ok: false, message: 'This order was not found.' };
  if (o.status !== 'new') return { ok: true };
  const i = await h.retrieveIntent((await orderIntent(h, o)).id);
  if (i.status !== 'succeeded') return { ok: false, message: i.lastError ?? 'The payment is not confirmed yet. Try again in a moment.' };
  const r = await applyIntent(i);
  return r.ok === false || r.reason === 'amount_mismatch' ? { ok: false, message: 'The payment could not be matched to this order. Our team has been told and will contact you.' } : { ok: true };
}
