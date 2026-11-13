import { CartProblem } from '@/server/checkout';
import { call } from '@/server/db';
import { body, dbRefusal, json, originOf, refuse, str, tooMany } from '@/server/http';
import { approveQuote, quoteByToken, TOKEN } from '@/server/quotes';
import { allowed, callerKey } from '@/server/session';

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
  const a = (b.address && typeof b.address === 'object' ? b.address : {}) as Record<string, unknown>;
  const address = { line1: str(a.line1, 200) ?? '', line2: str(a.line2, 200), city: str(a.city, 100) ?? '', province: (str(a.province, 2) ?? '').toUpperCase(), postal_code: str(a.postal_code, 10) ?? '' };
  if (q.status === 'sent') {
    const missing: string[] = [];
    if (!(str(b.name, 120) ?? q.customer_name)) missing.push('your name');
    if (!address.line1) missing.push('the street address');
    if (!address.city) missing.push('the city');
    if (!address.province) missing.push('the province');
    if (!/^[A-Za-z]\d[A-Za-z]\s?\d[A-Za-z]\d$/.test(address.postal_code)) missing.push('a Canadian postal code');
    if (missing.length) return json({ ok: false, missing, message: 'Some details are missing.' }, 422);
  }
  try {
    const r = await approveQuote(token, { name: str(b.name, 120), phone: str(b.phone, 40), address }, originOf(req));
    await call('track_event', { visitor: await callerKey(), kind: 'checkout', path: '/q' }).catch(() => {});
    return json({ ok: true, payUrl: r.payUrl, number: r.number });
  } catch (e) { return e instanceof CartProblem ? refuse(e.message) : dbRefusal(e); }
}
