import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { exchangeCode, newSession, readFlowCookie, seal, verifyAssertion, SESSION_LIFETIME_S } from '@almash/kit/sso';
import { call } from '@/server/db';
import { env } from '@/server/env';
import { hubPost, STAFF_ROLES } from '@/server/session';
import { hubKeys, jtiStore, SSO_COOKIE, STAFF_COOKIE } from '@/server/sso';
import { originOf } from '@/server/http';

// The hub sends the browser back with a one-time code. The server trades it for the signed assertion on the private
// network, checks every claim (kit sso verifyAssertion: signature, audience, age, nonce, single use, second factor,
// known role), makes or updates the staff row, and sets the 12 hour session cookie.
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const origin = originOf(req);
  const fail = (why: string) => NextResponse.redirect(`${origin}/staff/no-access?why=${why}`, 303);
  const u = new URL(req.url);
  const jar = await cookies();
  const flow = readFlowCookie(jar.get(SSO_COOKIE)?.value, u.searchParams.get('state'));
  if (!flow || !env.sessionSecret) return fail('state');
  const assertion = await exchangeCode(hubPost, u.searchParams.get('code') ?? '');
  if (!assertion) return fail('code');
  const v = await verifyAssertion(assertion, { slug: env.slug, nonce: flow.nonce, roles: STAFF_ROLES, jti: jtiStore, keys: hubKeys(), issuer: env.hubIssuer });
  if (!v.ok) return fail(v.reason);
  const c = v.claims;
  if (c.sid.startsWith('bg-')) return fail('code');   // that prefix marks the local break-glass session only
  // made before the sign-in is kept: when the hub ends the person in between, that end is later than this session
  const session = newSession({ sid: c.sid, sub: c.sub, role: c.role, functions: c.functions, aal: c.aal, sfa: c.sfa, mv: c.mv });
  let row: { active: boolean; refused?: boolean };
  try { row = await call<{ active: boolean; refused?: boolean }>('staff_from_sso', c.sub, c.email, c.name, c.role, c.owner, c.mv); } catch { return fail('role'); }
  if (row.refused) return fail('ended');
  if (!row.active) return fail('suspended');
  const res = NextResponse.redirect(origin + flow.next, 303);
  res.cookies.set(STAFF_COOKIE, await seal(session, env.sessionSecret), { path: '/', httpOnly: true, secure: env.isProduction, sameSite: 'lax', maxAge: SESSION_LIFETIME_S });
  res.cookies.delete(SSO_COOKIE);
  return res;
}
