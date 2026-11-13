import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { gscExchange } from '@almash/kit/seo';
import { safeEqual } from '@almash/kit/auth';
import { gscConfig } from '@/integrations/gsc';
import { call } from '@/server/db';
import { env } from '@/server/env';
import { originOf } from '@/server/http';
import { currentStaff } from '@/server/session';

// Google sends the administrator back with a code. The refresh token goes straight to the database vault; it is never
// logged, returned or stored in a table.
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const origin = originOf(req);
  const back = (why: string) => { const r = NextResponse.redirect(`${origin}/admin/seo?why=${why}`, 303); r.cookies.set('zil_gsc', '', { path: '/admin/seo', maxAge: 0 }); return r; };
  const staff = await currentStaff();
  if (!staff || staff.role !== 'admin' || staff.aal !== 'aal2') return NextResponse.redirect(`${origin}/staff`, 303);
  const u = new URL(req.url);
  const state = (await cookies()).get('zil_gsc')?.value ?? '';
  const code = u.searchParams.get('code');
  if (!code || state.length < 20 || !safeEqual(state, u.searchParams.get('state') ?? '')) return back('refused');
  try {
    const r = await gscExchange(gscConfig({ origin, ...env.google }), code);
    if (!r.refreshToken || !r.scopeOk) return back('refused');
    await call('gsc_token_set', r.refreshToken);
    await call('gsc_connect', r.email ?? '', staff.id);
  } catch { return back('refused'); }
  return back('connected');
}
