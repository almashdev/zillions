import { body, dbRefusal, json, refuse, str, tooMany } from '@/server/http';
import { askQuoteAgain, TOKEN } from '@/server/quotes';
import { allowed } from '@/server/session';

// The customer asks for a closed quote again: one To do for the person who made it.
export async function POST(req: Request) {
  if (!(await allowed('quote_again', 5, '10 minutes'))) return tooMany();
  const b = await body(req, 2000);
  const token = str(b?.token, 64) ?? '';
  if (!TOKEN.test(token)) return refuse('This quote could not be read. Reload the page.');
  try { const r = await askQuoteAgain(token); return json(r, r.ok ? 200 : 409); }
  catch (e) { return dbRefusal(e); }
}
