import 'server-only';
import { redirect } from 'next/navigation';
import { cache } from 'react';
import { cookies, headers } from 'next/headers';
import { createHash, randomBytes } from 'node:crypto';
import { open, seal, standing, applyCheck, cookieName, type StaffSession, type CheckReply } from '@almash/kit/sso';
import { signRequest } from '@almash/kit/internal';
import { clearSharedReads } from '@almash/kit/db';
import { addressKey } from '@almash/kit/security';
import { call } from './db';
import { clientIp } from '@/lib/client-ip';
import { env } from './env';
import { viewKey } from './view-as';

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export const newToken = () => randomBytes(32).toString('base64url');

// ---------------------------------------------------------------- customers (own sessions, email link sign-in)
export const CUSTOMER_COOKIE = env.isProduction ? '__Host-zil_session' : 'zil_session';
export interface Customer { id: string; email: string; name: string | null }

export async function currentCustomer(): Promise<Customer | null> {
  const view = await viewKey();   // an Admin views this account: read only (src/server/view-as.ts)
  if (view) return (await call<Customer | null>('view_as', view)) ?? null;
  const v = (await cookies()).get(CUSTOMER_COOKIE)?.value;
  if (!v || v.length < 20) return null;
  return (await call<Customer | null>('session_customer', sha256(v))) ?? null;
}

/** What the banner of an Admin's view says: whose account and until when (null: this request is no view; who null: it ended). */
export async function viewed(): Promise<{ who: string | null; until: string | null } | null> {
  const view = await viewKey();
  if (!view) return null;
  const c = await call<(Customer & { until: string }) | null>('view_as', view).catch(() => null);
  return { who: c ? (c.name ? `${c.name} (${c.email})` : c.email) : null, until: c ? new Date(c.until).toLocaleTimeString('en-CA', { timeZone: 'America/Toronto', hour: 'numeric', minute: '2-digit' }) : null };
}

// ---------------------------------------------------------------- staff (hub single sign-on, kit sso)
/** A customer page: the visitor signs in first. Under a loading skeleton the account layout has already sent a visitor
 * away with a real 307 (docs/almash-port/design-rules-reels.md, HTTP status), so this never redirects late there. */
export async function requireCustomer(next: string): Promise<Customer> {
  const me = await currentCustomer();
  if (!me) redirect(`/account/login?next=${encodeURIComponent(next)}`);
  return me;
}
export const STAFF_ROLES = ['admin', 'sales', 'support', 'production', 'finance'] as const;
export type StaffRole = (typeof STAFF_ROLES)[number];
/** sfa: when the second factor was last passed (seconds); mv: the hub's membership version. Both come from the hub session. */
export interface Staff { id: string; role: StaffRole; name: string; aal: 'aal1' | 'aal2'; sid: string; sfa?: number; mv?: number }

/** A signed POST to the hub with its answer kept: the status and the hub's plain message (problem envelope) for the caller to show. */
async function hubCall(path: string, body: unknown): Promise<{ status: number; message: string | null; body: unknown }> {
  if (!env.hubInternalUrl || !env.hubCallKeyId || !env.hubCallSecret) throw new Error('hub not configured');
  const raw = JSON.stringify(body);
  const r = await fetch(env.hubInternalUrl.replace(/\/$/, '') + path, { method: 'POST', body: raw, signal: AbortSignal.timeout(4000),
    headers: { 'content-type': 'application/json', ...signRequest({ keyId: env.hubCallKeyId, secret: env.hubCallSecret, method: 'POST', pathAndQuery: path, body: raw }) } });
  const j = (await r.json().catch(() => null)) as { error?: { message?: unknown } } | null;
  return { status: r.status, message: typeof j?.error?.message === 'string' ? j.error.message : null, body: j };
}
async function hubPost(path: string, body: unknown): Promise<unknown> {
  const r = await hubCall(path, body);
  if (r.status < 200 || r.status > 299) throw new Error(`hub ${r.status}`);
  return r.body;
}
export { hubPost, hubCall };

/** The signed-in staff member, or null. Checked on every request: the session cookie's signature and age, the database's
 *  revoked list and active flag (a suspended person is refused at once), and the hub every 5 minutes (kit sso standing). */
export const currentStaff = cache(readStaff);
const suspended = cache((): { id: string | null } => ({ id: null }));
/** The id of the person whose valid session is suspended, or null (read after currentStaff answered null). */
export async function suspendedStaffId(): Promise<string | null> { await currentStaff(); return suspended().id; }
async function readStaff(): Promise<Staff | null> {
  if (!env.sessionSecret) return null;
  const jar = await cookies();
  const name = env.isProduction ? cookieName(env.slug) : 'zil_staff';   // the same name as STAFF_COOKIE in sso.ts
  const opened = await open(jar.get(name)?.value, env.sessionSecret);
  if (!opened) return null;
  let s: StaffSession = opened;
  const state = await call<{ active: boolean; revoked: boolean; role: string | null; name: string | null; suspended?: boolean }>('staff_state', s.staff_id, s.sid, s.checked_at);
  if (!state.active) return null;
  // suspended (days without the portal, or by an Admin): no portal, only the page that asks for access back
  if (state.suspended) { suspended().id = s.staff_id; return null; }
  let st = standing(s, state.revoked);
  // a break-glass session exists because the hub is down: it is not checked there, lasts one hour, and is still ended
  // by the revoked list and the active flag above
  if (st.state === 'check' && !s.sid.startsWith('bg-')) {
    let reachable = true;
    try {
      const reply = (await hubPost('/internal/v1/sso/check', { sid: s.sid, staff_id: s.staff_id })) as CheckReply;
      const next = applyCheck(s, reply);
      if (!next) return null;
      s = next;
      try { jar.set(name, await seal(s, env.sessionSecret), { path: '/', httpOnly: true, secure: env.isProduction, sameSite: 'lax', maxAge: Math.max(1, s.exp - Math.floor(Date.now() / 1000)) }); } catch { /* a server component cannot set cookies; the next action or route does */ }
    } catch { reachable = false; }
    st = standing(s, state.revoked, undefined, reachable ? undefined : false);
    if (reachable) st = { state: 'ok' };
  }
  if (st.state === 'ended') return null;
  if (!(STAFF_ROLES as readonly string[]).includes(s.role)) return null;
  return { id: s.staff_id, role: s.role as StaffRole, name: state.name ?? 'Staff', aal: s.aal === 'aal2' ? 'aal2' : 'aal1', sid: s.sid, sfa: s.sfa, mv: s.mv };
}

/** Call the staff door as the signed-in person. The database decides what the role may do. */
export async function door<T = Record<string, unknown>>(staff: Staff, kind: 'staff_read' | 'staff_do' | 'ops_read' | 'ops_do' | 'admin_read' | 'admin_do', name: string, p: Record<string, unknown> = {}): Promise<T> {
  const r = await call<T>('door', staff.id, staff.aal, kind, name, p);
  if (kind.endsWith('_do')) clearSharedReads();   // what a save changed is read again by the next visitor
  return r;
}

/** A salted daily key of the caller's network address, for rate limits and the visitor id. The address is never stored. */
export async function callerKey(): Promise<string> {
  const h = await headers();
  const ip = clientIp((n) => h.get(n)) ?? '0.0.0.0';
  return (await addressKey(ip, env.visitorSalt)) ?? 'unknown';
}

/** True when the caller is within the limit for this action (app.rate_check). */
export async function allowed(action: string, max: number, window = '1 minute'): Promise<boolean> {
  if (await viewKey()) return true;   // an Admin reading as a customer: changes are refused before this, and nothing is counted
  // fails closed: when the limit cannot be checked the write is refused (kit 0.1.1 rule)
  try { return await call<boolean>('rate_check', `${action}:${await callerKey()}`, max, window); } catch { return false; }
}
