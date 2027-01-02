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
  /** 'customer' needs a customer bearer token, 'investor' an investor one, 'staff' a staff one (each its own kind: a token of one kind never opens another's route); 'public' none */
  auth: 'customer' | 'investor' | 'staff' | 'public';
  /** calls a minute allowed per customer (signed in) or per address (public): one limit per operation (checklist 5) */
  perMinute: number;
  what: string;
}

export const MOBILE_ROUTES: readonly MobileRoute[] = [
  { method: 'GET', path: '/meta', auth: 'public', perMinute: 60, what: 'API version, oldest supported build, site links' },
  { method: 'GET', path: '/screen', auth: 'public', perMinute: 60, what: 'A public site page as native blocks: ?path=/about (REQ-094)' },
  { method: 'GET', path: '/attest/challenge', auth: 'public', perMinute: 30, what: 'A single use challenge for device attestation: ?purpose=register|form (kit attest)' },
  { method: 'POST', path: '/attest/register', auth: 'public', perMinute: 10, what: 'iOS, once per install: register the App Attest key with its attestation' },
  { method: 'POST', path: '/auth/link', auth: 'public', perMinute: 5, what: 'Email a sign-in link that opens the app' },
  { method: 'POST', path: '/auth/verify', auth: 'public', perMinute: 10, what: 'The link\'s one-time token to an app token' },
  { method: 'POST', path: '/auth/sign-out', auth: 'customer', perMinute: 30, what: 'Ends this token' },
  { method: 'GET', path: '/me', auth: 'customer', perMinute: 120, what: 'The customer, unread updates, data checks, pending terms' },
  { method: 'GET', path: '/orders', auth: 'customer', perMinute: 120, what: 'My orders, newest first' },
  { method: 'GET', path: '/invoices', auth: 'customer', perMinute: 60, what: 'My invoices without an order, newest first' },
  { method: 'GET', path: '/orders/:id', auth: 'customer', perMinute: 120, what: 'One of my orders by its number' },
  { method: 'GET', path: '/updates', auth: 'customer', perMinute: 120, what: 'Account updates, newest first' },
  { method: 'POST', path: '/account/deletion', auth: 'customer', perMinute: 5, what: 'Ask for the account to be deleted, or keep it: { do: request | withdraw }' },
  { method: 'GET', path: '/rewards', auth: 'customer', perMinute: 60, what: 'Zillions Rewards: tier, points, history' },
  { method: 'GET', path: '/notifications', auth: 'customer', perMinute: 60, what: 'Notification choices' },
  { method: 'POST', path: '/notifications', auth: 'customer', perMinute: 20, what: 'Save notification choices (locked topics stay on)' },
  { method: 'POST', path: '/terms/ack', auth: 'customer', perMinute: 20, what: 'One-click "I agree" to the updated terms' },
  { method: 'POST', path: '/push', auth: 'customer', perMinute: 20, what: 'Register this phone for alerts' },
  { method: 'POST', path: '/push/remove', auth: 'customer', perMinute: 20, what: 'Stop alerts on this phone' },
  // the widget and the Lock Screen card (almash REQ-120)
  { method: 'POST', path: '/glance', auth: 'customer', perMinute: 30, what: 'This phone, and what its widget and card show (a print shop member gets the shop\'s jobs)' },
  { method: 'POST', path: '/glance/card', auth: 'customer', perMinute: 30, what: 'A card runs on this phone, or is over' },
  { method: 'POST', path: '/glance/forget', auth: 'public', perMinute: 20, what: 'Nobody is signed in on this phone: forget it (it only forgets the phone whose own secret alert address it carries)' },
  // account extras (REQ-094, portals slice)
  { method: 'GET', path: '/profile', auth: 'customer', perMinute: 60, what: 'My name, phone and email' },
  { method: 'POST', path: '/profile/email', auth: 'customer', perMinute: 5, what: 'Ask for a new sign-in email: a link goes to the new address' },
  { method: 'POST', path: '/profile/email-confirm', auth: 'public', perMinute: 5, what: 'The link of a new sign-in email, pressed' },
  { method: 'POST', path: '/profile', auth: 'customer', perMinute: 20, what: 'Save my name and phone' },
  { method: 'GET', path: '/guide', auth: 'customer', perMinute: 60, what: 'A portal guide as blocks: ?portal=customer|print-shop' },
  { method: 'GET', path: '/orders/:id/extras', auth: 'customer', perMinute: 120, what: 'An order\'s proofs, problem reports and links' },
  { method: 'GET', path: '/orders/:id/invoice', auth: 'customer', perMinute: 20, what: 'The invoice PDF' },
  { method: 'GET', path: '/orders/:id/file', auth: 'customer', perMinute: 60, what: 'A proof or signed approval of the order: ?doc=' },
  { method: 'POST', path: '/orders/:id/proof-link', auth: 'customer', perMinute: 10, what: 'A fresh sign link for the open proof' },
  { method: 'POST', path: '/orders/:id/claim', auth: 'customer', perMinute: 5, what: 'Report a problem: photos sent before it by their keys (photo_id), or with it from an older app (multipart)' },
  { method: 'POST', path: '/orders/:id/claim-photo', auth: 'customer', perMinute: 60, what: 'One photo of a problem report, sent in the background (multipart, idempotency-key)' },
  { method: 'GET', path: '/rewards/kits', auth: 'customer', perMinute: 60, what: 'Merch kits and the friend code' },
  { method: 'POST', path: '/rewards/redeem', auth: 'customer', perMinute: 20, what: 'Points to a checkout code' },
  { method: 'POST', path: '/rewards/cancel', auth: 'customer', perMinute: 20, what: 'Give a code back' },
  { method: 'POST', path: '/rewards/birthday', auth: 'customer', perMinute: 10, what: 'Save the birthday' },
  { method: 'POST', path: '/rewards/kit', auth: 'customer', perMinute: 10, what: 'Points for a merch kit' },
  // e-sign by link token (proofs, shop agreement, investment agreement): the link is the key, as on the site
  { method: 'GET', path: '/sign', auth: 'public', perMinute: 30, what: 'The text to sign for a link token: ?token=' },
  { method: 'GET', path: '/sign/proof', auth: 'public', perMinute: 30, what: 'The proof file for a link token: ?token=' },
  { method: 'POST', path: '/sign', auth: 'public', perMinute: 10, what: 'Sign by typing a name' },
  { method: 'POST', path: '/sign/changes', auth: 'public', perMinute: 5, what: 'Ask for changes to a proof' },
  // print shop portal: a customer token whose email is on a shop's member list (the database checks it on every call)
  { method: 'GET', path: '/shop/home', auth: 'customer', perMinute: 120, what: 'The shop, its jobs, rates and payouts' },
  { method: 'GET', path: '/shop/jobs/:id', auth: 'customer', perMinute: 120, what: 'One job' },
  { method: 'POST', path: '/shop/jobs/:id/act', auth: 'customer', perMinute: 30, what: 'Move a job to its next step or report a problem' },
  { method: 'POST', path: '/shop/jobs/:id/qc', auth: 'customer', perMinute: 60, what: 'Add a quality check photo (multipart)' },
  { method: 'GET', path: '/shop/jobs/:id/file', auth: 'customer', perMinute: 60, what: 'The approved proof, artwork or mock-up: ?which=' },
  { method: 'GET', path: '/shop/qc/:id', auth: 'customer', perMinute: 120, what: 'A quality check photo' },
  { method: 'POST', path: '/shop/profile', auth: 'customer', perMinute: 20, what: 'Save the shop profile and rates' },
  { method: 'GET', path: '/shop/payouts', auth: 'customer', perMinute: 60, what: 'Payments and the bank account' },
  { method: 'POST', path: '/shop/bank', auth: 'customer', perMinute: 10, what: 'Save the bank account' },
  { method: 'POST', path: '/shop/payout-setup', auth: 'customer', perMinute: 10, what: 'Payout account set-up (test provider only)' },
  { method: 'GET', path: '/shop/store', auth: 'customer', perMinute: 60, what: 'The shop\'s own store' },
  { method: 'POST', path: '/shop/store', auth: 'customer', perMinute: 20, what: 'Save the store (multipart, with the logo)' },
  { method: 'POST', path: '/shop/plan', auth: 'customer', perMinute: 10, what: 'Choose, pay, stop or keep the Pro plan of the store; a payment answers with the address of the pay page' },
  { method: 'GET', path: '/shop/statements', auth: 'customer', perMinute: 60, what: 'Monthly statements' },
  { method: 'GET', path: '/shop/statements/:id', auth: 'customer', perMinute: 60, what: 'One statement' },
  { method: 'GET', path: '/shop/referrals', auth: 'customer', perMinute: 60, what: 'The referral link and rewards' },
  { method: 'GET', path: '/shop/documents', auth: 'customer', perMinute: 60, what: 'The papers of the shop: asked for, in check, approved' },
  { method: 'POST', path: '/shop/documents', auth: 'customer', perMinute: 10, what: 'Send a paper (multipart)' },
  { method: 'GET', path: '/shop/documents/:id/file', auth: 'customer', perMinute: 60, what: 'The file of a paper' },
  { method: 'GET', path: '/shop/agreement/copy', auth: 'customer', perMinute: 30, what: 'The signed partner agreement (PDF)' },
  { method: 'POST', path: '/shop/agreement/start', auth: 'customer', perMinute: 5, what: 'A fresh sign link for the partner agreement' },
  // investor portal: its own bearer session (the site's investor session, 14 days, ended by sign-out)
  { method: 'POST', path: '/investor/link', auth: 'public', perMinute: 5, what: 'Email the investor a sign-in link' },
  { method: 'POST', path: '/investor/verify', auth: 'public', perMinute: 10, what: 'The investor link\'s one-time token to an app token' },
  { method: 'POST', path: '/investor/sign-out', auth: 'investor', perMinute: 30, what: 'Ends the investor session' },
  { method: 'GET', path: '/investor/home', auth: 'investor', perMinute: 60, what: 'The investor, the document library and the update feed' },
  { method: 'POST', path: '/investor/updates/read', auth: 'investor', perMinute: 30, what: 'Mark the notices read' },
  { method: 'GET', path: '/investor/documents/:id/open', auth: 'investor', perMinute: 30, what: 'A 5-minute link to a library document' },
  { method: 'GET', path: '/investor/page', auth: 'public', perMinute: 30, what: 'The investor\'s private page by its key: ?token=' },
  { method: 'POST', path: '/investor/calc', auth: 'public', perMinute: 30, what: 'The return calculator' },
  { method: 'GET', path: '/investor/statement', auth: 'public', perMinute: 10, what: 'A yearly statement PDF: ?token=&year=' },
  // staff (REQ-094): the code from /staff/app-link on the site becomes an app staff token; every other call needs it
  { method: 'GET', path: '/voice', auth: 'public', perMinute: 60, what: 'Is voice on for the person whose token this is (staff or customer)' },
  { method: 'POST', path: '/voice', auth: 'public', perMinute: 20, what: 'A recording to words, for staff and customers (their token is checked by the handler)' },
  { method: 'POST', path: '/staff/auth/trade', auth: 'public', perMinute: 10, what: 'The one-time code from /staff/app-link to an app staff token' },
  { method: 'POST', path: '/staff/restore', auth: 'public', perMinute: 5, what: 'A paused staff member asks for access back (the app staff token proves who asks)' },
  { method: 'POST', path: '/staff/auth/sign-out', auth: 'staff', perMinute: 30, what: 'Ends this staff token' },
  { method: 'GET', path: '/staff/me', auth: 'staff', perMinute: 120, what: 'The staff member, their menu and what the hub check allows' },
  { method: 'GET', path: '/staff/desk', auth: 'staff', perMinute: 240, what: 'One staff page as a desk: ?path=/staff/orders' },
  { method: 'POST', path: '/staff/act', auth: 'staff', perMinute: 90, what: 'One staff action through the door (the same names as the site)' },
  { method: 'GET', path: '/staff/file', auth: 'staff', perMinute: 30, what: 'A file a staff page links to, as bytes: ?name=money_export&month=... (the same bytes as the site route)' },
  { method: 'GET', path: '/staff/live', auth: 'staff', perMinute: 120, what: 'The versions of the live topics' },
  { method: 'GET', path: '/staff/live-map', auth: 'staff', perMinute: 60, what: 'The Live map: everything, ?now=1 who is on the site at this moment, ?since= after something new came in' },
  { method: 'POST', path: '/staff/bug-report', auth: 'staff', perMinute: 30, what: 'Report a bug, or one picture ahead of it (the same form as the site)' },
  { method: 'POST', path: '/staff/glance', auth: 'staff', perMinute: 30, what: 'This phone, and what its widget shows' },
  { method: 'POST', path: '/staff/push', auth: 'staff', perMinute: 20, what: 'Register this phone for staff alerts' },
  { method: 'POST', path: '/staff/push/remove', auth: 'staff', perMinute: 20, what: 'Stop staff alerts on this phone' },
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

/** The app code from the site's /staff/app-link: 43 base64url characters. */
export function readTrade(b: unknown): { ok: true; code: string; device: string; platform: 'ios' | 'android' } | { ok: false; message: string } {
  const o = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
  const code = typeof o.code === 'string' && /^[A-Za-z0-9_-]{43}$/.test(o.code) ? o.code : '';
  if (!code) return { ok: false, message: 'This sign-in expired or was already used. Start again from the app.' };
  const device = typeof o.device === 'string' ? o.device.replace(/[^\p{L}\p{N} ._'-]/gu, '').slice(0, 80) : '';
  return { ok: true, code, device: device || 'Phone', platform: o.platform === 'android' ? 'android' : 'ios' };
}

/** A staff page address in the app: /staff, /staff/orders/<id>, or an Admin page /admin/audit, with a short query. Anything else is null (no path tricks, no other area).
 *  Only an Admin is shown an /admin page: the desk router answers every other role the closed page. */
export function readStaffPath(v: unknown): { path: string; segs: string[]; query: URLSearchParams } | null {
  if (typeof v !== 'string' || v.length > 300) return null;
  const [p, q = ''] = v.split('?', 2) as [string, string?];
  if (!/^\/(staff|admin)(\/[A-Za-z0-9._-]{1,120}){0,4}$/.test(p) || p.includes('..')) return null;
  const query = new URLSearchParams(q);
  if ([...query].some(([k, x]) => k.length > 40 || x.length > 120)) return null;
  return { path: p, segs: p.split('/').filter(Boolean).slice(1), query };
}

/** The files a staff desk link may ask for (GET /staff/file?name=). Each is served by the function of the same name in src/server/staff-files.ts. */
export const STAFF_FILE_NAMES: readonly string[] = ['money_export', 'money_pdf', 'model_excel', 'accounting_export', 'order_invoice', 'written_invoice', 'invoices_owing', 'expense_receipt', 'dispute_kit', 'company_document_file', 'order_document', 'qc_photo', 'claim_photo', 'design', 'investor_version', 'sign_doc_file', 'bug_picture', 'shop_document', 'shop_agreement'];
/** The name and the query of a file request: a known name, at most 6 short plain parts. Anything else is null. */
export function readStaffFile(sp: URLSearchParams): { name: string; query: Record<string, string> } | null {
  const name = sp.get('name') ?? '';
  if (!STAFF_FILE_NAMES.includes(name)) return null;
  const query: Record<string, string> = Object.create(null) as Record<string, string>;
  let n = 0;
  for (const [k, v] of sp) {
    if (k === 'name') continue;
    if (!/^[a-z][a-z_]{0,20}$/.test(k) || k === '__proto__' || v.length > 200 || ++n > 6) return null;
    query[k] = v;
  }
  return { name, query: { ...query } };
}

export interface ActBody { path: string; action: string; fields: Record<string, string> }
/** A staff action: the name, and text fields only (each at most 100,000 characters in all, as the site's form). */
export function readAct(b: unknown): { ok: true; a: ActBody } | { ok: false; message: string } {
  const o = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
  const action = typeof o.action === 'string' && /^[a-z][a-z0-9_]{1,62}$/.test(o.action) ? o.action : '';
  if (!action) return { ok: false, message: 'That action is not available.' };
  const fields: Record<string, string> = Object.create(null) as Record<string, string>;
  const f = o.fields && typeof o.fields === 'object' ? (o.fields as Record<string, unknown>) : {};
  let total = 0;
  for (const k of Object.keys(f).slice(0, 60)) {
    if (!/^[A-Za-z][A-Za-z0-9_]{0,40}$/.test(k) || k === '__proto__' || k === 'constructor') continue;
    const v = f[k];
    if (typeof v !== 'string') continue;
    total += v.length;
    if (total > 100_000) return { ok: false, message: 'That is too long to send.' };
    fields[k] = v;
  }
  return { ok: true, a: { path: typeof o.path === 'string' ? o.path.slice(0, 300) : '/staff', action, fields: { ...fields } } };
}

/** The biggest file the act route takes (a proof is 25 MB at most on the site); the request body may carry a little more for its fields. */
export const MAX_ACT_FILE_BYTES = 25 * 1024 * 1024;
/** The actions that carry a picked file (a proof, the payout report, a company document, an investor library PDF, a customer or catalogue CSV). Every other action is JSON text only. */
export const FILE_ACTIONS: ReadonlySet<string> = new Set(['proof_upload', 'payout_file_import', 'expense_add', 'expense_receipt', 'company_document_add', 'investor_admin', 'customers_import', 'skus_import']);
/** A picked file sent as multipart form data to POST /staff/act: text parts are read as readAct reads JSON fields, the part named `file` is the file. */
export function readActForm(form: FormData): { ok: true; a: ActBody; file: File | null } | { ok: false; message: string } {
  const fields: Record<string, string> = {};
  let path = '/staff', action = '';
  for (const [k, v] of form.entries()) {
    if (typeof v !== 'string') continue;
    if (k === 'action') action = v; else if (k === 'path') path = v; else fields[k] = v;
  }
  const r = readAct({ action, path, fields });
  if (!r.ok) return r;
  const f = form.get('file');
  return { ok: true, a: r.a, file: f instanceof File && f.size > 0 ? f : null };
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
export type MobileAnswer<T> = { ok: true; data: T } | { ok: false; error: string; code: 'auth' | 'not_found' | 'refused' | 'rate' | 'bad_request' | 'update_app' | 'step_up' | 'suspended' | 'in_hand' };
