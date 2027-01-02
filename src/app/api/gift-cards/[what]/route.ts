import { giftDo } from '@/server/gift-cards';
import { body, dbRefusal, humanCheck, json, refuse } from '@/server/http';

// A person who buys a gift card or checks what is on one (src/server/gift-cards.ts).
export async function POST(req: Request, { params }: { params: Promise<{ what: string }> }) {
  const b = await body(req, 4000), { what } = await params;
  if (!b) return refuse('This could not be read. Reload the page.');
  if (what === 'ask' && !(await humanCheck(b.turnstile, req))) return refuse('Please confirm you are a person and send again.');
  try { const r = await giftDo(what, b); return json(r, r.ok ? 200 : 400); } catch (e) { return dbRefusal(e); }
}
