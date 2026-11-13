import { NextResponse } from 'next/server';
import { gscConsentUrl } from '@almash/kit/seo';
import { gscConfig } from '@/integrations/gsc';
import { call } from '@/server/db';
import { env } from '@/server/env';
import { originOf } from '@/server/http';
import { currentStaff, newToken } from '@/server/session';

// An administrator starts the Google consent screen here. The state value is kept in a short cookie and checked on return.
export const dynamic = 'force-dynamic';
const GSC_STATE_COOKIE = 'zil_gsc';
export async function GET(req: Request) {
  const origin = originOf(req);
  const staff = await currentStaff();
  if (!staff || staff.role !== 'admin' || staff.aal !== 'aal2') return NextResponse.redirect(`${origin}/staff`, 303);
  if (env.gscFake) { await call('gsc_connect', 'search@example.test', staff.id); return NextResponse.redirect(`${origin}/admin/seo?why=connected`, 303); }
  const state = newToken();
  const url = gscConsentUrl(gscConfig({ origin, ...env.google }), state);
  if (!url) return NextResponse.redirect(`${origin}/admin/seo?why=keys`, 303);
  const res = NextResponse.redirect(url, 303);
  res.cookies.set(GSC_STATE_COOKIE, state, { path: '/admin/seo', httpOnly: true, secure: env.isProduction, sameSite: 'lax', maxAge: 600 });
  return res;
}
