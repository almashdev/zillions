import { NextResponse } from 'next/server';
import { safeNext } from '@almash/kit/security';
import { call } from '@/server/db';
import { env } from '@/server/env';
import { originOf } from '@/server/http';
import { PARTNER_COOKIE } from '@/server/partners';

// A referral partner's link: the click is counted and the code remembered for the set days, then the visitor lands on
// the page the link names (only a path on this site). An unknown or paused code just lands; nothing is remembered.
export const dynamic = 'force-dynamic';
export async function GET(req: Request, { params }: { params: Promise<{ code: string }> }) {
  const { code } = await params;
  const to = safeNext(new URL(req.url).searchParams.get('to'), '/');
  const res = NextResponse.redirect(originOf(req) + to, 302);
  res.headers.set('x-robots-tag', 'noindex');
  if (!/^[a-zA-Z0-9-]{3,30}$/.test(code)) return res;
  const r = await call<{ ok: boolean; days?: number }>('partner_click', code).catch(() => ({ ok: false, days: 0 }));
  if (r.ok) res.cookies.set(PARTNER_COOKIE, code.toLowerCase(), { path: '/', httpOnly: true, secure: env.isProduction, sameSite: 'lax', maxAge: (r.days ?? 30) * 86400 });
  return res;
}
