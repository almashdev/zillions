import { NextResponse } from 'next/server';
import { beginSignIn, STATE_COOKIE_MAX_AGE_S } from '@almash/kit/sso';
import { env } from '@/server/env';
import { SSO_COOKIE } from '@/server/sso';

// Staff sign in at the Almash hub (single sign-on, two-step there). This sends the browser to the hub with a random
// state and nonce kept in a short cookie.
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const f = beginSignIn({ slug: env.slug, hubPublicUrl: env.hubPublicUrl, next: new URL(req.url).searchParams.get('next') });
  const res = NextResponse.redirect(f.url, 302);
  res.cookies.set(SSO_COOKIE, f.cookie.split(';')[0]!.split('=').slice(1).join('='), { path: '/', httpOnly: true, secure: env.isProduction, sameSite: 'lax', maxAge: STATE_COOKIE_MAX_AGE_S });
  return res;
}
