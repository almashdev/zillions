import { safeNext } from '@almash/kit/security';
import { call } from '@/server/db';
import { queueEmail } from '@/server/email';
import { allowed, newToken, sha256 } from '@/server/session';
import { body, json, originOf, refuse, str, tooMany } from '@/server/http';

// Ask for a sign-in link. The answer is the same whether or not the address has an account.
export async function POST(req: Request) {
  if (!(await allowed('signin', 5, '10 minutes'))) return tooMany();
  const b = await body(req, 2000);
  const email = str(b?.email, 200) ?? '';
  const token = newToken();
  const next = safeNext(str(b?.next, 200), '/account/orders');
  const r = await call<{ ok: boolean; sent?: boolean; missing?: string[]; first_name?: string | null }>('signin_request', email, sha256(token), next);
  if (!r.ok) return json({ ok: false, missing: r.missing ?? [], message: 'Enter a valid email address.' }, 422);
  if (r.sent) await queueEmail('account_sign_in_link', email.toLowerCase(), { first_name: r.first_name ?? '', link: `${originOf(req)}/account/verify?t=${token}` });
  return json({ ok: true });
}
