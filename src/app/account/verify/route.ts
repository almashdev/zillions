import { NextResponse } from 'next/server';
import { safeNext } from '@almash/kit/security';
import { call } from '@/server/db';
import { env } from '@/server/env';
import { CUSTOMER_COOKIE, newToken, sha256 } from '@/server/session';
import { siteOrigin } from '@/server/tenant';

// The sign-in link lands here: the one-time token is traded for a session cookie (the stored value is only a hash).
export async function GET(req: Request) {
  const origin = await siteOrigin(req);
  const t = new URL(req.url).searchParams.get('t') ?? '';
  if (!/^[A-Za-z0-9_-]{20,100}$/.test(t)) return NextResponse.redirect(`${origin}/account/login?expired=1`, 303);
  const session = newToken();
  const r = await call<{ ok: boolean; next?: string | null }>('signin_verify', sha256(t), sha256(session));
  if (!r.ok) return NextResponse.redirect(`${origin}/account/login?expired=1`, 303);
  const res = NextResponse.redirect(origin + safeNext(r.next, '/account/orders'), 303);
  res.cookies.set(CUSTOMER_COOKIE, session, { path: '/', httpOnly: true, secure: env.isProduction, sameSite: 'lax', maxAge: 30 * 86400 });
  return res;
}
