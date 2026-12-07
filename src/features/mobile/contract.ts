// The native app's API, version 1 (/api/m/v1). One list of routes, shared by the route handler, the contract test and
// the app (apps/zillions-native/src/api.ts mirrors these names). Pure code: no server or database import, so it runs
// in unit tests and can be read by the app build. Ported from the reference brand's mobile API, adapted to Zillions:
// customers sign in with an emailed link (no passwords), so the app trades the link's one-time token for its own.
//
// Auth: an opaque bearer token (32 random bytes, base64url) minted when the emailed link is opened in the app. Only its
// SHA-256 lives in the database, in the same session table as the site's cookie, so signing out or deleting the account
// ends both. There is no JWT, so there is no algorithm to confuse (security checklist 8). Cookies are never read on
// these routes, so a cross-site page cannot ride a customer's browser session into them (checklist 19).

import { COMMERCE_ROUTES } from './commerce-contract';

export const MOBILE_API_VERSION = 1;
/** The oldest app build this server still serves; an older app shows "Update Zillions" (the store link). */
export const MOBILE_MIN_BUILD = 1;

export type Method = 'GET' | 'POST';
export interface MobileRoute {
  method: Method;
  /** path under /api/m/v1, with :id for one segment */
  path: string;
  /** 'customer' needs a bearer token; 'public' does not */
  auth: 'customer' | 'public';
  /** calls a minute allowed per customer (signed in) or per address (public): one limit per operation (checklist 5) */
  perMinute: number;
  what: string;
}

export const MOBILE_ROUTES: readonly MobileRoute[] = [
  { method: 'GET', path: '/meta', auth: 'public', perMinute: 60, what: 'API version, oldest supported build, site links' },
  { method: 'GET', path: '/screen', auth: 'public', perMinute: 60, what: 'A public site page as native blocks: ?path=/about (REQ-094)' },
  { method: 'POST', path: '/auth/link', auth: 'public', perMinute: 5, what: 'Email a sign-in link that opens the app' },
  { method: 'POST', path: '/auth/verify', auth: 'public', perMinute: 10, what: 'The link\'s one-time token to an app token' },
  { method: 'POST', path: '/auth/sign-out', auth: 'customer', perMinute: 30, what: 'Ends this token' },
  { method: 'GET', path: '/me', auth: 'customer', perMinute: 120, what: 'The customer, unread updates, data checks, pending terms' },
  { method: 'GET', path: '/orders', auth: 'customer', perMinute: 120, what: 'My orders, newest first' },
  { method: 'GET', path: '/orders/:id', auth: 'customer', perMinute: 120, what: 'One of my orders by its number' },
  { method: 'GET', path: '/updates', auth: 'customer', perMinute: 120, what: 'Account updates, newest first' },
  { method: 'GET', path: '/rewards', auth: 'customer', perMinute: 60, what: 'Zillions Rewards: tier, points, history' },
  { method: 'GET', path: '/notifications', auth: 'customer', perMinute: 60, what: 'Notification choices' },
  { method: 'POST', path: '/notifications', auth: 'customer', perMinute: 20, what: 'Save notification choices (locked topics stay on)' },
  { method: 'POST', path: '/terms/ack', auth: 'customer', perMinute: 20, what: 'One-click "I agree" to the updated terms' },
  { method: 'POST', path: '/push', auth: 'customer', perMinute: 20, what: 'Register this phone for alerts' },
  { method: 'POST', path: '/push/remove', auth: 'customer', perMinute: 20, what: 'Stop alerts on this phone' },
  ...COMMERCE_ROUTES
] as const;

/** A slug, an order number or a uuid: letters, digits and dashes, at most 120 characters (one class, one bound: no backtracking). */
const ID = /^[A-Za-z0-9-]{1,120}$/;

/** The route for a method and a path under /api/m/v1, and the :id it carried. */
export function matchRoute(method: string, path: string): { route: MobileRoute; id: string | null } | null {
  const segs = path.replace(/\/+$/, '').split('/').filter(Boolean);
  if (segs.length === 0 || segs.length > 4) return null;
  for (const r of MOBILE_ROUTES) {
    if (r.method !== method.toUpperCase()) continue;
    const want = r.path.split('/').filter(Boolean);
    if (want.length !== segs.length) continue;
    let id: string | null = null, ok = true;
    for (let i = 0; i < want.length; i++) {
      if (want[i] === ':id') { if (!ID.test(segs[i]!)) { ok = false; break; } id = segs[i]!; }
      else if (want[i] !== segs[i]) { ok = false; break; }
    }
    if (ok) return { route: r, id };
  }
  return null;
}

/** The token from an Authorization header: exactly 43 base64url characters (32 bytes), else null. */
export function bearerToken(h: string | null | undefined): string | null {
  const m = /^Bearer ([A-Za-z0-9_-]{43})$/.exec((h ?? '').slice(0, 60));
  return m ? m[1]! : null;
}

/** Identity text as the database reads it: Unicode NFKC, lower case, trimmed (checklist 20; app.email_norm). */
export const foldIdentity = (v: unknown): string => (typeof v === 'string' ? v.normalize('NFKC').toLowerCase().trim() : '');

/** The sign-in link request: an email, capped before anything else reads it (checklist 2). */
export function readLink(b: unknown): { ok: true; email: string } | { ok: false; message: string } {
  const o = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
  const email = foldIdentity(o.email);
  if (!email || email.length > 254 || !/^[^@\s]{1,64}@[^@\s]{1,189}$/.test(email)) return { ok: false, message: 'Enter a valid email address.' };
  return { ok: true, email };
}

export interface VerifyBody { t: string; device: string; platform: 'ios' | 'android' }
/** The one-time token of the emailed link, and what the phone calls itself. */
export function readVerify(b: unknown): { ok: true; v: VerifyBody } | { ok: false; message: string } {
  const o = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
  const t = typeof o.t === 'string' && /^[A-Za-z0-9_-]{20,100}$/.test(o.t) ? o.t : '';
  if (!t) return { ok: false, message: 'This sign-in link has expired or was already used. Ask for a new one.' };
  const platform = o.platform === 'android' ? 'android' : 'ios';
  const device = typeof o.device === 'string' ? o.device.replace(/[^\p{L}\p{N} ._'-]/gu, '').slice(0, 80) : '';
  return { ok: true, v: { t, device: device || 'Phone', platform } };
}

const CHANNELS = ['email', 'push', 'text'] as const;
export interface NotifyBody { topics: Record<string, { email: boolean; push: boolean; text: boolean }>; cadence: 'instant' | 'daily' | 'weekly'; quiet_on: boolean; quiet_from: string; quiet_until: string }
/** Notification choices from JSON, checked key by key into a map with no prototype (checklist 16). */
export function readNotify(b: unknown): NotifyBody {
  const o = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
  const topics = Object.create(null) as NotifyBody['topics'];
  const t = o.topics && typeof o.topics === 'object' ? (o.topics as Record<string, unknown>) : {};
  for (const code of Object.keys(t).slice(0, 40)) {
    if (!/^[a-z_]{3,20}$/.test(code) || code === 'constructor' || code === 'prototype' || code === '__proto__') continue;
    const c = (t[code] && typeof t[code] === 'object' ? t[code] : {}) as Record<string, unknown>;
    topics[code] = { email: c.email === true, push: c.push === true, text: c.text === true };
  }
  const time = (v: unknown) => (typeof v === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(v) ? v : '');
  const cadence = o.cadence === 'daily' || o.cadence === 'weekly' ? o.cadence : 'instant';
  return { topics, cadence, quiet_on: o.quiet_on === true, quiet_from: time(o.quiet_from), quiet_until: time(o.quiet_until) };
}
/** The same choices as the web form sends them (t_<topic>_<channel> = on), which app.notify_save_who reads. */
export function notifyFields(n: NotifyBody): Record<string, string> {
  const p: Record<string, string> = Object.create(null) as Record<string, string>;
  for (const [topic, c] of Object.entries(n.topics)) for (const ch of CHANNELS) if (c[ch]) p[`t_${topic}_${ch}`] = 'on';
  p.cadence = n.cadence;
  if (n.quiet_on) p.quiet_on = 'on';
  if (n.quiet_from) p.quiet_from = n.quiet_from;
  if (n.quiet_until) p.quiet_until = n.quiet_until;
  return { ...p };
}

/** Every answer is JSON with this shape: ok, then data or the words to show. */
export type MobileAnswer<T> = { ok: true; data: T } | { ok: false; error: string; code: 'auth' | 'not_found' | 'refused' | 'rate' | 'bad_request' | 'update_app' };
