import 'server-only';
import { linePicture } from '@/lib/editor/sides';
import { call, dbMessage } from './db';
import { myInvoices } from './invoices';
import { invoiceRowWords } from '@/features/money/written-invoice';
import { myNotices, myOrders, readMyNotices } from './my-orders';
import { glanceCard, glanceForget, glanceOpen } from './glance';
import { queueEmail } from './email';
import { env } from './env';
import { htmlToBlocks, readablePath, type ScreenDoc } from '@/features/mobile/screens';
import { allowed, newToken, sha256, type Customer } from './session';
import { COMMERCE_HANDLERS } from './mobile/commerce';
import { PORTAL_HANDLERS, type Ctx as PortalCtx } from './mobile/portals';
import { fail, ok, readBody } from './mobile/respond';
import { attestChallenge, attestRegister } from './attest';
import { ATTEST_FAILED_REGISTER, ATTEST_NOT_READY, readPurpose, readRegister } from '@/features/mobile/attest-contract';
import { investorDeps } from './investor';
import { investorMe } from '@almash/kit/investor';
import { bearerToken, matchRoute, MOBILE_API_VERSION, MOBILE_MIN_BUILD, notifyFields, readLink, readNotify, readVerify, type MobileRoute } from '@/features/mobile/contract';
import { bugReport } from './bug-report';
import { liveMap } from './live-map';
import { mobileVoice } from './mobile/voice';
import { staffHandlers, staffFromToken, type StaffCtx } from './mobile/staff';

// The native app's API (/api/m/v1, contract in src/features/mobile/contract.ts). Every answer is JSON and no-store.
// The customer always comes from the bearer token; a customer id in a body or a query is never read.
// A public page read for the app: the site's own HTML cut to blocks (features/mobile/screens.ts), kept a minute.
const pages = new Map<string, { at: number; doc: ScreenDoc }>();
async function readPage(path: string): Promise<ScreenDoc | 404 | 502> {
  const hit = pages.get(path);
  if (hit && Date.now() - hit.at < 60_000) return hit.doc;
  const r = await fetch(`${env.origin}${path}`, { headers: { accept: 'text/html', 'user-agent': 'ZillionsApp/1', 'x-zillions-app': '1' }, redirect: 'follow', signal: AbortSignal.timeout(8000) }).catch(() => null);
  if (!r) return 502;
  if (r.status === 404) return 404;
  if (!r.ok || !(r.headers.get('content-type') ?? '').includes('text/html')) return 502;
  const { title, description, blocks } = htmlToBlocks((await r.text()).slice(0, 2_000_000), env.origin);
  if (!blocks.length) return 404;
  const doc: ScreenDoc = { path, title: title.replace(/\s*[|\u2013-]\s*Zillions.*$/, '') || 'Zillions', description, blocks };
  if (pages.size > 500) pages.clear();
  pages.set(path, { at: Date.now(), doc });
  return doc;
}

const MAX_BODY = 16 * 1024;
const body = (req: Request) => readBody(req, MAX_BODY);

type Ctx = PortalCtx & { staff: StaffCtx | null };
type Handler = (c: Ctx) => Promise<Response>;
const HANDLERS: Record<string, Handler> = {
  ...PORTAL_HANDLERS,
  'GET /meta': async () => ok({ version: MOBILE_API_VERSION, min_build: MOBILE_MIN_BUILD, site: env.origin, help: `${env.origin}/faq`, privacy: `${env.origin}/privacy`, terms: `${env.origin}/terms`, shop: `${env.origin}/catalog`, delete_account: `${env.origin}/account/updates` }),
  'GET /screen': async ({ url }) => {
    const path = readablePath(url.searchParams.get('path') ?? '');
    if (!path) return fail('bad_request', 'That page is not available in the app this way.', 400);
    const d = await readPage(path);
    if (d === 404) return fail('not_found', 'The address may be old or mistyped.', 404);
    if (d === 502) return fail('refused', 'This page could not load. Try again.', 502);
    return ok(d);
  },
  'GET /attest/challenge': async ({ url }) => {
    const purpose = readPurpose(url.searchParams.get('purpose'));
    if (!purpose) return fail('bad_request', 'Say what the challenge is for: register or form.', 400);
    const challenge = await attestChallenge(purpose);
    return challenge ? ok({ challenge }) : fail('refused', ATTEST_NOT_READY, 503);
  },
  'POST /attest/register': async ({ req }) => {
    const r = readRegister(await body(req));
    if (!r.ok) return fail('bad_request', 'That request could not be read.', 400);
    return (await attestRegister(r.v)).ok ? ok({ registered: true }) : fail('refused', ATTEST_FAILED_REGISTER, 403);
  },
  'POST /auth/link': async ({ req }) => {
    const r = readLink(await body(req));
    if (!r.ok) return fail('bad_request', r.message, 400);
    const token = newToken();
    const s = await call<{ ok: boolean; sent?: boolean; first_name?: string | null }>('signin_request', r.email, sha256(token), '/account/orders');
    if (!s.ok) return fail('bad_request', 'Enter a valid email address.', 400);
    // the same link as the site's: on a phone with the app it opens the app (universal links), which trades it below
    if (s.sent) await queueEmail('account_sign_in_link', r.email, { first_name: s.first_name ?? '', link: `${env.origin}/account/verify?t=${token}` });
    return ok({ sent: true });   // the same answer whether or not the address has an account
  },
  'POST /auth/verify': async ({ req }) => {
    const r = readVerify(await body(req));
    if (!r.ok) return fail('bad_request', r.message, 400);
    const token = newToken();
    const v = await call<{ ok: boolean; message?: string }>('signin_verify', sha256(r.v.t), sha256(token));
    if (!v.ok) return fail('refused', v.message ?? 'This sign-in link has expired or was already used. Ask for a new one.', 401);
    return ok({ token, expires_in_days: 30 });
  },
  'POST /auth/sign-out': async ({ token }) => { await call('session_end', sha256(token!)); return ok({}); },
  'GET /me': async ({ me }) => {
    const [n, terms, checks, shop] = await Promise.all([myNotices(me!.id, 1), call<unknown>('customer_terms', me!.id).catch(() => null), call<unknown[]>('customer_data_checks', me!.id).catch(() => []), call<string | null>('shop_of', me!.id).catch(() => null)]);
    // the roles decide which portals the app shows: a shop member is a customer whose email is on a shop's member list (app.shop_of)
    return ok({ id: me!.id, name: me!.name, email: me!.email, unread: n.unread ?? 0, terms, data_checks: checks, roles: shop ? ['customer', 'shop'] : ['customer'] });
  },
  'GET /orders': async ({ me }) => ok({ rows: await myOrders(me!.id) }),
  'GET /invoices': async ({ me }) => ok({ rows: (await myInvoices(me!.id)).flatMap((v) => (v.token ? [{ number: v.number, token: v.token, words: invoiceRowWords(v), total_cents: v.total_cents }] : [])) }),
  'GET /orders/:id': async ({ me, id }) => {
    const [o] = await myOrders<{ items: Array<{ specs: Record<string, unknown> }> }>(me!.id, id);
    return o ? ok({ ...o, items: o.items.map((i) => ({ ...i, ...linePicture(i.specs) })) }) : fail('not_found', 'This order is not on your account.', 404);
  },
  'GET /updates': async ({ me, url }) => {
    const n = await myNotices(me!.id, Math.min(50, Math.max(1, Number(url.searchParams.get('limit')) || 30)));
    if (n.unread && url.searchParams.get('mark_read') === '1') await readMyNotices(me!.id);
    return ok(n);
  },
  // Support removes the account within 30 days (the same request as the site's button on /account/updates)
  'POST /account/deletion': async ({ req, me }) => {
    const b = (await body(req)) as { do?: unknown };
    if (b?.do !== 'request' && b?.do !== 'withdraw') return fail('bad_request', 'Choose to delete or to keep your account.', 400);
    return ok(await call('customer_deletion', me!.id, b.do));
  },
  'GET /rewards': async ({ me }) => ok(await call('customer_rewards', me!.id)),
  'GET /notifications': async ({ me }) => ok(await call('customer_notify', me!.id, 'customer')),
  'POST /notifications': async ({ req, me }) => ok(await call('customer_notify', me!.id, 'customer', notifyFields(readNotify(await body(req))))),
  'POST /terms/ack': async ({ req, me }) => {
    const b = (await body(req)) as { version?: unknown; audience?: unknown };
    const version = Number(b?.version);
    if (!Number.isInteger(version) || version < 1) return fail('bad_request', 'Those terms were not found. Refresh and try again.', 400);
    return ok(await call('customer_terms', me!.id, { audience: b?.audience === 'shop' ? 'shop' : 'customer', version }));
  },
  'POST /push': async ({ req, me }) => {
    const b = (await body(req)) as { token?: unknown; platform?: unknown; device?: unknown };
    if (typeof b?.token !== 'string' || b.token.length < 20) return fail('bad_request', 'This phone did not give an alert address. Try again.', 400);
    return ok(await call('push_register', { customer_id: me!.id, token: b.token.slice(0, 4096), platform: b.platform === 'android' ? 'android' : 'ios', device: String(b.device ?? 'Phone').slice(0, 80) }));
  },
  'POST /push/remove': async ({ req, me }) => {
    const b = (await body(req)) as { token?: unknown };
    return ok(await call('push_unregister', { customer_id: me!.id, token: typeof b?.token === 'string' ? b.token.slice(0, 4096) : '' }));
  },
  'POST /glance': async ({ req, me, token }) => glanceOpen({ customer_id: me!.id, session: sha256(token!) }, await body(req)),
  'POST /glance/card': async ({ req, me }) => glanceCard(me!.id, await body(req)),
  'POST /glance/forget': async ({ req }) => glanceForget(await body(req)),
  'GET /voice': ({ req }) => mobileVoice(req),
  'POST /voice': ({ req }) => mobileVoice(req),
  ...COMMERCE_HANDLERS,
  // staff: src/server/mobile/staff.ts (the token is a staff token, never a customer token)
  'POST /staff/auth/trade': ({ req }) => staffHandlers.trade({ req }),
  'POST /staff/restore': ({ req, token }) => staffHandlers.restore(req, token),
  'POST /staff/auth/sign-out': ({ staff }) => staffHandlers.signOut(staff!),
  'GET /staff/me': ({ staff }) => staffHandlers.me(staff!),
  'GET /staff/desk': ({ staff }) => staffHandlers.desk(staff!),
  'POST /staff/act': ({ staff }) => staffHandlers.act(staff!),
  'GET /staff/file': ({ staff }) => staffHandlers.file(staff!),
  'GET /staff/live': () => staffHandlers.live(),
  'GET /staff/live-map': async ({ url, staff }) => ok(await liveMap.part(staff!.staff, url.searchParams)),
  'POST /staff/bug-report': ({ req, staff }) => bugReport(req, staff!.staff),
  'POST /staff/glance': async ({ req, staff }) => glanceOpen({ staff_id: staff!.staff.id }, await body(req)),
  'POST /staff/push': ({ staff }) => staffHandlers.push(staff!),
  'POST /staff/push/remove': ({ staff }) => staffHandlers.pushRemove(staff!)
};

const key = (r: MobileRoute) => `${r.method} ${r.path}`;

export async function handleMobile(req: Request, segments: string[]): Promise<Response> {
  const url = new URL(req.url);
  const m = matchRoute(req.method, `/${segments.join('/')}`);
  if (!m || !Object.hasOwn(HANDLERS, key(m.route))) return fail('not_found', 'Not found.', 404);
  const build = Number(req.headers.get('x-zillions-build') ?? '0');
  if (build && build < MOBILE_MIN_BUILD) return fail('update_app', 'Update Zillions to keep going.', 426);
  const token = bearerToken(req.headers.get('authorization'));
  const isStaff = m.route.auth === 'staff';
  const isInvestor = m.route.auth === 'investor';
  const me = token && !isStaff && !isInvestor ? ((await call<Customer | null>('session_customer', sha256(token)).catch(() => null)) ?? null) : null;
  if (m.route.auth === 'customer' && !me) return fail('auth', 'Sign in again to continue.', 401);
  // an investor session is the portal's own (kit investor), not a customer's
  const investor = token && isInvestor ? await investorMe(investorDeps(), token) : null;
  if (isInvestor && !investor) return fail('auth', 'Sign in again to continue.', 401);
  const staff = token && isStaff ? await staffFromToken(token) : null;
  if (isStaff && !staff) {
    // a paused person keeps their token only to ask for access back (POST /staff/restore): the app shows that screen
    if (token && (await call<boolean>('staff_app_paused', sha256(token)).catch(() => false))) return fail('suspended', 'Your access is paused. Ask for it back.', 403);
    return fail('auth', 'Sign in again to continue.', 401);
  }
  // one limit per operation, not per request: per customer when signed in, else per address (checklist 5)
  const who = me?.id ?? investor?.id ?? staff?.staff.id;
  const limited = who ? await call<boolean>('rate_check', `m:${key(m.route)}:${who}`, m.route.perMinute, '1 minute').catch(() => false) : await allowed(`m:${key(m.route)}`, m.route.perMinute);
  if (!limited) return fail('rate', 'Too many requests. Wait a moment.', 429);
  try { return await HANDLERS[key(m.route)]!({ req, url, id: m.id, me, investor, token, staff: staff ? { ...staff, req, url } : null }); }
  catch (e) {
    if (e instanceof SyntaxError || e instanceof RangeError) return fail('bad_request', 'That request could not be read.', 400);
    return fail('refused', dbMessage(e), 422);
  }
}
