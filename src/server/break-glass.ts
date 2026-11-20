import 'server-only';
import { acceptedStep, checkCode, randomToken } from '@almash/kit/auth';
import { newSession, seal } from '@almash/kit/sso';
import { verifyPassword } from '@/lib/break-glass';
import { call } from './db';
import { env } from './env';

// The break-glass admin (hub spec 6.6): one local account for the hours the hub cannot be reached. It answers only when
// BREAK_GLASS=1 is set on the server, the account was set by scripts/break-glass.mjs, and the hub does not answer.
// It needs the password and a code from the authenticator. Every try is in the audit log, staff are emailed on a
// sign-in, and the session lasts one hour.
export const BREAK_GLASS_SESSION_S = 3600;
export const isBreakGlass = (sid: string) => sid.startsWith('bg-');
interface LocalAdmin { enabled: boolean; password_hash: string | null; totp_secret: string | null; locked: boolean }

export async function hubAnswers(): Promise<boolean> {
  if (!env.hubInternalUrl) return false;
  try { return (await fetch(`${env.hubInternalUrl.replace(/\/$/, '')}/api/health`, { signal: AbortSignal.timeout(2500), cache: 'no-store' })).ok; } catch { return false; }
}

export type BreakGlassResult = { ok: true; cookie: string } | { ok: false; why: 'off' | 'hub' | 'locked' | 'refused' };
export async function breakGlassSignIn(password: string, code: string): Promise<BreakGlassResult> {
  if (!env.breakGlass || !env.sessionSecret) return { ok: false, why: 'off' };
  const rec = await call<LocalAdmin | null>('local_admin_get');
  if (!rec?.enabled) return { ok: false, why: 'off' };
  if (await hubAnswers()) return { ok: false, why: 'hub' };
  const sid = `bg-${randomToken(16)}`;
  // a code works once: the step it is accepted at must be newer than the last accepted one (no replay within its 90 seconds)
  const step = rec.totp_secret ? acceptedStep(rec.totp_secret, code) : null;
  const good = !rec.locked && verifyPassword(password, rec.password_hash) && !!rec.totp_secret && checkCode(rec.totp_secret, code.replace(/\s/g, ''))
    && step !== null && (await call<boolean>('local_admin_step', step));
  const r = await call<{ ok: boolean; staff_id?: string }>('local_admin_sign_in', good, sid);
  if (!good || !r.staff_id) return { ok: false, why: rec.locked ? 'locked' : 'refused' };
  const now = Math.floor(Date.now() / 1000);
  const session = { ...newSession({ sid, sub: r.staff_id, role: 'admin', functions: [], aal: 'aal2', sfa: now, mv: 0 }, now), exp: now + BREAK_GLASS_SESSION_S };
  return { ok: true, cookie: await seal(session, env.sessionSecret) };
}
