import { helcimWebhook } from '@almash/kit/payments';
import { applyIntent, helcimOnly, helcimVerifier } from '@/server/helcim';

// Helcim's webhook (a cardTransaction event), ported from EJAR. The kit checks the signature on the raw body (fails
// closed), reads the transaction from Helcim and ties it to its payment; the order is then settled through
// app.stripe_event_apply once per event id, so a customer who closed the card window still has a paid order.
export const dynamic = 'force-dynamic';
export async function POST(req: Request): Promise<Response> {
  const h = helcimOnly(), secret = helcimVerifier();
  if (!h || !secret) return Response.json({ error: 'not configured' }, { status: 503 });
  const raw = await req.text();
  const w = await helcimWebhook(h, raw, { id: req.headers.get('webhook-id'), timestamp: req.headers.get('webhook-timestamp'), signature: req.headers.get('webhook-signature') }, secret);
  if (!w.ok) return Response.json({ error: w.error }, { status: w.status });
  if (!w.event) return Response.json({ ok: true, ignored: w.ignored });
  try {
    const i = await h.retrieveIntent(String(w.event.data.object.id));
    return Response.json(await applyIntent(i, w.eventId));
  } catch { return Response.json({ error: 'processing failed' }, { status: 500 }); }
}
