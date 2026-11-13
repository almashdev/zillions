import { readWebhook } from '@almash/kit/payments';
import { env } from '@/server/env';
import { applyStripeEvent } from '@/server/stripe-events';

// Stripe webhook: the signature is checked on the raw body before anything is parsed, and it fails closed without the
// secret. Each event id is stored, so a retry applies once.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const raw = await req.text();
  const v = readWebhook({ secretKey: env.stripeSecretKey ?? '', webhookSecret: env.stripeWebhookSecret }, raw, req.headers.get('stripe-signature'));
  if (!v.ok) return Response.json({ ok: false }, { status: 400 });
  try { return Response.json(await applyStripeEvent(v.event)); }
  catch { return Response.json({ ok: false }, { status: 500 }); }
}
