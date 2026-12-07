import 'server-only';
import { signTestWebhook, readWebhook } from '@almash/kit/payments';
import { call } from './db';
import { env } from './env';
import { applyStripeEvent } from './stripe-events';
import type { Order } from '@/types/database';

/** The test adapter's answer (PAYMENTS_FAKE=1, never in production): the order settles through the same signed webhook path a real payment takes.
 *  Returns the order, or null when the test adapter is off or the order is unknown. */
export async function settleTestPayment(token: string, failed: boolean): Promise<Order | null> {
  if (!env.paymentsFake) return null;
  const o = await call<Order | null>('order_by_token', token);
  if (!o) return null;
  const raw = JSON.stringify(failed
    ? { id: `evt_fake_fail_${Date.now()}`, type: 'payment_intent.payment_failed', data: { object: { id: `pi_fake_${o.id}`, metadata: { order_id: o.id }, last_payment_error: { message: 'The test card was declined.' } } } }
    : { id: `evt_fake_${o.id}`, type: 'checkout.session.completed', data: { object: { id: `cs_fake_${o.id}`, client_reference_id: o.id, payment_status: 'paid', payment_intent: `pi_fake_${o.id}`, amount_total: o.total_cents } } });
  const secret = env.stripeWebhookSecret ?? 'whsec_local_test';
  const v = readWebhook({ secretKey: '', webhookSecret: secret }, raw, signTestWebhook(secret, raw));
  if (v.ok) await applyStripeEvent(v.event);
  return o;
}
