import 'server-only';
import type { StripeEvent } from '@almash/kit/payments';
import { call } from './db';
import { domainEventCall } from '@/integrations/subscriptions/stripe';

/** Reduce a verified Stripe event to what the database needs and apply it once (app.stripe_event_apply stores the id). */
export async function applyStripeEvent(event: StripeEvent): Promise<Record<string, unknown>> {
  const o = event.data.object;
  const s = (k: string) => (typeof o[k] === 'string' ? (o[k] as string) : null);
  const n = (k: string) => (typeof o[k] === 'number' ? (o[k] as number) : null);
  const meta = (o.metadata && typeof o.metadata === 'object' ? o.metadata : {}) as Record<string, unknown>;
  const p: Record<string, unknown> = { id: event.id, type: event.type };
  // a print shop store's own domain plan (0038): the database moves its state and tells the shop; a repeat changes nothing
  const domain = domainEventCall(event as never);
  if (domain) return call<Record<string, unknown>>('store_domain_event', domain);
  if (event.type.startsWith('checkout.session.')) {
    if (event.type === 'checkout.session.completed' && s('payment_status') !== 'paid') return { ok: true, applied: false, reason: 'not_paid_yet' };
    Object.assign(p, { session_id: s('id'), reference: s('client_reference_id'), payment_intent: s('payment_intent'), amount_cents: n('amount_total') });
  } else if (event.type.startsWith('payment_intent.')) {
    const err = (o.last_payment_error && typeof o.last_payment_error === 'object' ? o.last_payment_error : {}) as Record<string, unknown>;
    Object.assign(p, { payment_intent: s('id'), reference: typeof meta.order_id === 'string' ? meta.order_id : null, amount_cents: n('amount_received'), reason: typeof err.message === 'string' ? err.message : null });
    if (event.type === 'payment_intent.succeeded') return { ok: true, applied: false, reason: 'handled_by_checkout_session' };
  } else if (event.type === 'charge.refunded') {
    Object.assign(p, { payment_intent: s('payment_intent'), amount_cents: n('amount_refunded') });
  } else return { ok: true, applied: false, reason: 'ignored' };
  return call<Record<string, unknown>>('stripe_event_apply', p);
}
