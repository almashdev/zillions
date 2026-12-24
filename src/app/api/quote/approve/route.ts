import { CartProblem } from '@/server/checkout';
import { call } from '@/server/db';
import { body, dbRefusal, json, refuse, str, tooMany } from '@/server/http';
import { approveQuote, quoteByToken, readApprover, TOKEN } from '@/server/quotes';
import { allowed, callerKey } from '@/server/session';
import { siteOrigin } from '@/server/tenant';

// The customer approves a quote with a shipping address: the database makes the order at the quoted prices and the
// browser is sent to the hosted payment page. An approved, unpaid quote reopens its payment page. A missing field is
// listed in plain words and nothing typed is lost.
export async function POST(req: Request) {
  if (!(await allowed('quote_approve', 10, '10 minutes'))) return tooMany();
  const b = await body(req, 8000);
  const token = str(b?.token, 64) ?? '';
  if (!b || !TOKEN.test(token)) return refuse('This quote could not be read. Reload the page.');
  const q = await quoteByToken(token);
  if (!q) return refuse('This quote is no longer open.', 404);
  const { approver, missing } = readApprover(b, q);
  if (missing.length) return json({ ok: false, missing, message: 'Some details are missing.' }, 422);
  try {
    const r = await approveQuote(token, approver, await siteOrigin(req));
    await call('track_event', { visitor: await callerKey(), kind: 'checkout', path: '/q' }).catch(() => {});
    return json({ ok: true, payUrl: r.payUrl, number: r.number });
  } catch (e) { return e instanceof CartProblem ? refuse(e.message) : dbRefusal(e); }
}
