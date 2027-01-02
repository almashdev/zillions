import { uploadKey } from '@almash/kit/uploads/server';
import { orderDo } from '@/server/order-help';
import { allowed } from '@/server/session';
import { body, dbRefusal, json, refuse, tooMany } from '@/server/http';

// The buyer's own steps on an order page (src/server/order-help.ts): sent, cancel, artwork, change, again.
export async function POST(req: Request, { params }: { params: Promise<{ what: string }> }) {
  if (!(await allowed('order_do', 40, '10 minutes'))) return tooMany();
  const b = await body(req, 8000);
  if (!b) return refuse('This could not be read. Reload the page.');
  try { const r = await orderDo((await params).what, b, uploadKey(req.headers)); return json(r, r.ok ? 200 : 'status' in r && r.status === 503 ? 503 : 400); } catch (e) { return dbRefusal(e); }
}
