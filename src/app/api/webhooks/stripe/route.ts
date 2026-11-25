import { readWebhook } from '@almash/kit/payments';
import { env } from '@/server/env';
import { applyStripeEvent } from '@/server/stripe-events';

// The test processor's signed events (owner rule 2026-11-24: no card runs on Stripe; the shape is kept for the test
// checkout and the smoke run). The signature is checked on the raw body and it fails closed without the secret; closed
// in production. Each event id is stored, so a retry applies once.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  if (env.isProduction) return Response.json({ ok: false }, { status: 400 });
  const raw = await req.text();
  const v = readWebhook({ secretKey: '', webhookSecret: env.stripeWebhookSecret }, raw, req.headers.get('stripe-signature'));
  if (!v.ok) return Response.json({ ok: false }, { status: 400 });
  try { return Response.json(await applyStripeEvent(v.event)); }
  catch { return Response.json({ ok: false }, { status: 500 }); }
}
