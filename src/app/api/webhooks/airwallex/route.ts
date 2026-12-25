import { airwallexWebhook } from '@almash/kit/payments';
import { airwallexOnly, airwallexSecret, applyDispute, applyIntent, applyRefund } from '@/server/airwallex';
import { settlePayIntent } from '@/server/plans';

// Airwallex's webhook. The kit checks the signature on the raw body (fails closed), reads the payment from Airwallex and
// ties it to its order; the order is settled through app.stripe_event_apply once per event id, so a customer who closed
// the payment form still has a paid order; a pay link (the Pro plan) settles the same way. Refund and dispute events are read again from Airwallex and recorded once each.
export const dynamic = 'force-dynamic';
export async function POST(req: Request): Promise<Response> {
  const a = airwallexOnly(), secret = airwallexSecret();
  if (!a || !secret) return Response.json({ error: 'not configured' }, { status: 503 });
  const raw = await req.text();
  const w = await airwallexWebhook(a, raw, { timestamp: req.headers.get('x-timestamp'), signature: req.headers.get('x-signature') }, secret).catch(() => null);
  if (!w) return Response.json({ error: 'processing failed' }, { status: 500 });
  if (!w.ok) return Response.json({ error: w.error }, { status: w.status });
  try {
    if (w.other) {
      const { name, object } = w.other, intent = typeof object.payment_intent_id === 'string' ? object.payment_intent_id : '', id = typeof object.id === 'string' ? object.id : '';
      if (id && intent && name.startsWith('refund.')) return Response.json(await applyRefund(a, id, intent));
      if (id && intent && name.startsWith('payment_dispute.')) { await applyDispute(a, id, intent); return Response.json({ ok: true, dispute: true }); }
      return Response.json({ ok: true, ignored: name });
    }
    if (!w.event) return Response.json({ ok: true, ignored: w.ignored });
    const i = await a.retrieveIntent(String(w.event.data.object.id));
    return Response.json(await settlePayIntent(a, i) ?? await applyIntent(i, w.eventId));
  } catch { return Response.json({ error: 'processing failed' }, { status: 500 }); }
}
