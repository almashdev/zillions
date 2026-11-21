import { NextResponse } from 'next/server';
import { breakGlassSignIn, BREAK_GLASS_SESSION_S } from '@/server/break-glass';
import { env } from '@/server/env';
import { originOf } from '@/server/http';
import { call } from '@/server/db';
import { allowed } from '@/server/session';
import { STAFF_COOKIE } from '@/server/sso';

// The break-glass sign-in form posts here. See src/server/break-glass.ts for the rules.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  if (!env.breakGlass) return new Response('Not found', { status: 404 });
  const origin = originOf(req);
  const back = (why: string) => NextResponse.redirect(`${origin}/staff/break-glass?why=${why}`, 303);
  // 5 tries in 15 minutes per address, and 20 an hour from everywhere together, so many addresses cannot share the
  // guessing of one password and its six-digit code (security audit, checklist 6)
  if (!(await allowed('break_glass', 5, '15 minutes'))) return back('locked');
  if (!(await call<boolean>('rate_check', 'break_glass:all', 20, '1 hour').catch(() => false))) return back('locked');
  const form = await req.formData().catch(() => null);
  const password = String(form?.get('password') ?? ''), code = String(form?.get('code') ?? '');
  if (!password || !/^[0-9 ]{6,8}$/.test(code)) return back('refused');
  const r = await breakGlassSignIn(password, code);
  if (!r.ok) return r.why === 'off' ? new Response('Not found', { status: 404 }) : back(r.why);
  const res = NextResponse.redirect(`${origin}/staff`, 303);
  res.cookies.set(STAFF_COOKIE, r.cookie, { path: '/', httpOnly: true, secure: env.isProduction, sameSite: 'lax', maxAge: BREAK_GLASS_SESSION_S });
  return res;
}
