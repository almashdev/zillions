import 'server-only';
import { randomBytes } from 'node:crypto';
import { applyCheck, moneyAllowed, standing, type CheckReply, type MoneyDecision, type StaffSession } from '@almash/kit/sso';
import { call, clearCache, dbMessage } from '../db';
import { allowed, door, hubPost, newToken, sha256, STAFF_ROLES, type Staff, type StaffRole } from '../session';
import { afterStaffAction } from '../airwallex';
import { ALLOWED, MONEY_ACTIONS, doneWords, onlyLook, prepareFields } from '../staff-allowed';
import { FILE_ACTIONS, MAX_ACT_FILE_BYTES, readAct, readActForm, readStaffFile, readStaffPath, readTrade } from '@/features/mobile/contract';
import { workFor, type StaffMe } from '@/features/mobile/desk';
import { staffNav } from '@/features/staff/nav';
import { fail, ok } from './answer';
import { buildDesk } from './desks';
import { CUSTOM } from './custom';
import { uploadKey } from '@almash/kit/uploads/server';

// The staff side of the native app's API (REQ-094). Sign-in: a signed-in aal2 web session opens /staff/app-link, which
// mints a one-time code (app.staff_app_code_make); the app trades it for an app staff token (app.staff_app_code_trade).
// The token is bound to the staff row (a suspended person is refused at once), is aal2 only, lasts 12 hours sliding up to
// 30 days, and the hub is asked every 5 minutes whether the person is still active (the kit's standing, as readStaff does).
// Every call then runs through the same door as the site, so the database keeps the role checks and the audit log.

/** The one-time code for the web session of this staff member, or the reason it was refused. */
export async function mintAppCode(staff: Staff): Promise<{ ok: true; code: string } | { ok: false; message: string; status: number }> {
  if (staff.aal !== 'aal2') return { ok: false, message: 'Confirm your second step at the Almash hub, then try again.', status: 403 };
  const code = randomBytes(32).toString('base64url');
  try { await call('staff_app_code_make', staff.id, staff.sid, staff.sfa ?? 0, staff.mv ?? 0, sha256(code)); }
  catch (e) { return { ok: false, message: dbMessage(e), status: 403 }; }
  return { ok: true, code };
}

export interface StaffCtx { req: Request; url: URL; staff: Staff; money: MoneyDecision; hubOk: boolean; token: string }
interface State { ok: boolean; staff_id: string; name: string; role: string; sid: string; sfa: number; mv: number; checked_at: number; exp: number }

/** The staff member behind a bearer token, or null: read from the database on every call, then the hub every 5 minutes. */
export async function staffFromToken(token: string): Promise<Omit<StaffCtx, 'req' | 'url'> | null> {
  const hash = sha256(token);
  const st = await call<State | null>('staff_app_token_state', hash).catch(() => null);
  if (!st?.ok || !(STAFF_ROLES as readonly string[]).includes(st.role)) return null;
  let s: StaffSession = { sid: st.sid, staff_id: st.staff_id, role: st.role, functions: [], aal: 'aal2', sfa: Number(st.sfa), mv: Number(st.mv), checked_at: Number(st.checked_at), exp: Number(st.exp) };
  let stand = standing(s, false);
  let reachable: boolean | undefined;
  if (stand.state === 'check') {
    try {
      const next = applyCheck(s, (await hubPost('/internal/v1/sso/check', { sid: s.sid, staff_id: s.staff_id })) as CheckReply);
      if (!next) { await call('staff_app_token_end', hash).catch(() => {}); return null; }
      s = next; reachable = true;
      await call('staff_app_token_checked', hash, s.sfa, s.mv).catch(() => {});
    } catch { reachable = false; }
    stand = reachable ? { state: 'ok' } : standing(s, false, undefined, false);
  }
  if (stand.state === 'ended') { await call('staff_app_token_end', hash).catch(() => {}); return null; }
  return { staff: { id: st.staff_id, role: st.role as StaffRole, name: st.name ?? 'Staff', aal: 'aal2', sid: st.sid, sfa: s.sfa, mv: s.mv }, money: moneyAllowed(s, stand), hubOk: stand.state !== 'grace', token };
}

const MONEY_WORDS = { hub_unavailable: 'The sign-in service is unavailable. Money steps wait until it is back. Try again shortly.', step_up: 'Confirm your second step again to move money. Sign out and sign in from the app.', demo: 'The review demo account cannot move money.' } as const;

async function trade({ req }: { req: Request }): Promise<Response> {
  const r = readTrade(await req.json().catch(() => null));
  if (!r.ok) return fail('bad_request', r.message, 400);
  const token = newToken();
  const t = await call<{ ok: boolean; message?: string; staff_id?: string; name?: string; role?: string }>('staff_app_code_trade', sha256(r.code), sha256(token), r.device, r.platform);
  if (!t.ok) return fail('refused', t.message ?? 'This sign-in expired or was already used. Start again from the app.', 401);
  return ok({ token, expires_in_hours: 12, staff: { id: t.staff_id, name: t.name, role: t.role } });
}

/** A paused staff member asks for access back (the site's /staff-restore, askRestore in src/server/r48-actions.ts): the app staff token names who asks. */
async function restore(req: Request, token: string | null): Promise<Response> {
  if (!token) return fail('auth', 'Sign in first, so we know who is asking.', 401);
  const b = (await req.json().catch(() => null)) as { note?: unknown } | null;
  if (!(await allowed('staff_restore', 5, '1 hour'))) return fail('rate', 'Your request was sent. An Admin will answer.', 429);
  try { await call('staff_app_restore_ask', sha256(token), String(b?.note ?? '').slice(0, 2000)); }
  catch (e) { return fail('refused', dbMessage(e), 422); }
  return ok({ message: 'Sent. An Admin will restore your access and you get an email.' });
}

export const staffHandlers = {
  trade, restore,
  signOut: async (c: StaffCtx) => { await call('staff_app_token_end', sha256(c.token)); return ok({}); },
  me: async (c: StaffCtx) => {
    const nav = staffNav(c.staff.role).filter(([p]) => p.startsWith('/staff')).map(([path, label]) => ({ path, label }));
    const me: StaffMe = { id: c.staff.id, name: c.staff.name, role: c.staff.role, nav, work: workFor(c.staff.role), money_ok: c.money.allowed, hub_ok: c.hubOk };
    return ok(me);
  },
  desk: async (c: StaffCtx) => {
    const p = readStaffPath(c.url.searchParams.get('path'));
    if (!p) return fail('bad_request', 'That page is not available in the app this way.', 400);
    const d = await buildDesk(c.staff, p);
    return d ? ok(d) : fail('not_found', 'The address may be old or mistyped.', 404);
  },
  act: async (c: StaffCtx) => {
    // JSON text, or multipart with one picked file for the two actions that take a file (size capped before the body is read)
    let file: { name: string; bytes: Uint8Array; key: string | null } | null = null;
    let r: ReturnType<typeof readAct>;
    if ((c.req.headers.get('content-type') ?? '').startsWith('multipart/form-data')) {
      if (Number(c.req.headers.get('content-length') ?? 0) > MAX_ACT_FILE_BYTES + 100_000) return fail('bad_request', 'The file is larger than 25 MB.', 413);
      const form = await c.req.formData().catch(() => null);
      const m = form ? readActForm(form) : null;
      if (!m) return fail('bad_request', 'The file could not be read.', 400);
      if (!m.ok) return fail('bad_request', m.message, 400);
      if (!FILE_ACTIONS.has(m.a.action)) return fail('bad_request', 'That action is not available.', 400);
      if (m.file) {
        if (m.file.size > MAX_ACT_FILE_BYTES) return fail('bad_request', 'The file is larger than 25 MB.', 413);
        file = { name: m.file.name, bytes: new Uint8Array(await m.file.arrayBuffer()), key: uploadKey(c.req.headers) };
      }
      r = { ok: true, a: m.a };
    } else r = readAct(await c.req.json().catch(() => null));
    if (!r.ok) return fail('bad_request', r.message, 400);
    const { action, fields } = r.a;
    const kind = ALLOWED[action];
    const custom = Object.hasOwn(CUSTOM, action) ? CUSTOM[action] : undefined;
    if (!kind && !custom) return fail('bad_request', 'That action is not available.', 400);
    // money steps need the hub to answer and a second step within 15 minutes (kit moneyAllowed), as the kit sso module sets
    if (MONEY_ACTIONS.has(action) && !c.money.allowed) return fail('step_up', MONEY_WORDS[c.money.reason], 403);
    if (custom) {
      try { return ok(await custom(c.staff, { ...fields }, file)); }
      catch (e) { return fail('refused', e instanceof Error && !(e as { code?: string }).code ? e.message : dbMessage(e), (e as { code?: string })?.code === '42501' ? 403 : (e as { status?: number })?.status ?? 422); }
    }
    const fixed = prepareFields(action, { ...fields }, c.staff);
    if (!fixed.ok) return fail('bad_request', fixed.message, 400);
    let r2: unknown;
    try { r2 = await door(c.staff, kind!, action, fixed.p); if (action === 'store_set') clearCache('tenant_map'); await afterStaffAction(action, fixed.p); }
    catch (e) { return fail('refused', dbMessage(e), (e as { code?: string })?.code === '42501' ? 403 : 422); }
    return ok({ message: doneWords(r2, 'Saved.'), ...onlyLook(r2) });
  },
  // A file a staff page links to: the same function the site's route calls (src/server/staff-files.ts), the same role checks.
  // The bytes come back as they are; a refusal comes back as the usual JSON answer.
  file: async (c: StaffCtx) => {
    const r = readStaffFile(c.url.searchParams);
    if (!r) return fail('bad_request', 'That file is not available in the app this way.', 400);
    const res = await (await import('../staff-files')).STAFF_FILES[r.name]!(c.staff, r.query);
    if (res.ok) return res;
    const words = (await res.text().catch(() => '')).slice(0, 200);
    return res.status === 404 ? fail('not_found', 'This file was not found.', 404) : fail('refused', words || 'This file could not be made. Try again.', res.status === 400 ? 400 : 422);
  },
  live: async () => ok(await call('live_versions')),
  push: async (c: StaffCtx) => {
    const b = (await c.req.json().catch(() => null)) as { token?: unknown; platform?: unknown; device?: unknown } | null;
    if (typeof b?.token !== 'string' || b.token.length < 20) return fail('bad_request', 'This phone did not give an alert address. Try again.', 400);
    return ok(await call('push_register', { staff_id: c.staff.id, token: b.token.slice(0, 4096), platform: b.platform === 'android' ? 'android' : 'ios', device: String(b.device ?? 'Phone').slice(0, 80) }));
  },
  pushRemove: async (c: StaffCtx) => {
    const b = (await c.req.json().catch(() => null)) as { token?: unknown } | null;
    return ok(await call('push_unregister', { staff_id: c.staff.id, token: typeof b?.token === 'string' ? b.token.slice(0, 4096) : '' }));
  }
};
