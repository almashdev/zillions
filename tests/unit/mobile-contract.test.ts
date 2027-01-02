import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { COMMERCE_ROUTES, isPoStep, payMode, readCatalogQuery, readToken } from '../../src/features/mobile/commerce-contract';
import { bearerToken, matchRoute, MOBILE_ROUTES, notifyFields, readAct, readLink, readNotify, readStaffPath, readTrade, readVerify } from '../../src/features/mobile/contract';

const root = new URL('../../', import.meta.url).pathname;

describe('mobile API v1 contract', () => {
  test('every route matches itself and nothing else', () => {
    for (const r of MOBILE_ROUTES) {
      const m = matchRoute(r.method, r.path.replace(':id', 'Z-1042'));
      expect(m?.route, r.path).toBe(r);
    }
    expect(matchRoute('DELETE', '/me')).toBeNull();
    expect(matchRoute('GET', '/orders/../../etc')).toBeNull();
    expect(matchRoute('GET', '/orders/a%2Fb')).toBeNull();
    expect(matchRoute('GET', '/')).toBeNull();
    expect(matchRoute('GET', '/a/b/c/d/e')).toBeNull();
    expect(matchRoute('GET', `/orders/${'a'.repeat(121)}`)).toBeNull();
  });

  test('every contract route has a handler, and every handler is in the contract', () => {
    const src = ['src/server/mobile.ts', 'src/server/mobile/portals.ts', 'src/server/mobile/commerce.ts'].map((f) => readFileSync(`${root}${f}`, 'utf8')).join('\n');
    const handled = [...src.matchAll(/^ {2}'((?:GET|POST) \/[^']*)':/gm)].map((m) => m[1]).sort();
    expect(handled).toEqual(MOBILE_ROUTES.map((r) => `${r.method} ${r.path}`).sort());
  });

  test('only the sign-in steps and meta are public, and they are limited tighter than reads', () => {
    // the e-sign link and the investor's private page are keyed by their link token, as on the site; /voice checks the person's own token itself (staff or customer)
    const PUBLIC = ['/meta', '/screen', '/attest/challenge', '/attest/register', '/auth/link', '/auth/verify', '/sign', '/sign/proof', '/sign/changes', '/voice', '/investor/link', '/investor/verify', '/investor/page', '/investor/calc', '/investor/statement', '/glance/forget', '/profile/email-confirm'];
    for (const r of MOBILE_ROUTES) expect(r.auth, r.path).toBe(PUBLIC.includes(r.path) || r.path === '/staff/auth/trade' || r.path === '/staff/restore' || COMMERCE_ROUTES.includes(r) ? 'public' : r.path.startsWith('/staff/') ? 'staff' : r.path.startsWith('/investor/') ? 'investor' : 'customer');
    expect(MOBILE_ROUTES.find((r) => r.path === '/auth/link')!.perMinute).toBeLessThanOrEqual(5);
    expect(MOBILE_ROUTES.find((r) => r.path === '/auth/verify')!.perMinute).toBeLessThanOrEqual(10);
    for (const p of ['/investor/link', '/investor/verify', '/sign', '/sign/changes']) expect(MOBILE_ROUTES.find((r) => r.path === p && r.method === 'POST')!.perMinute, p).toBeLessThanOrEqual(10);
  });

  test('bearer tokens are exactly 32 bytes of base64url; anything else is no token (no JWT, checklist 8)', () => {
    const t = 'A'.repeat(43);
    expect(bearerToken(`Bearer ${t}`)).toBe(t);
    for (const bad of [`Bearer ${t}x`, `bearer ${t}`, `Bearer ${'A'.repeat(42)}`, 'Bearer eyJhbG' + 'ciOiJu' + 'b25lIn' + '0.e30.', '', null, `Basic ${t}`]) expect(bearerToken(bad)).toBeNull();
  });

  test('the link request folds look-alike text and caps length (checklists 2 and 20)', () => {
    expect(readLink({ email: '  Ｓam@Example.TEST ' })).toEqual({ ok: true, email: 'sam@example.test' });
    expect(readLink({ email: `${'a'.repeat(250)}@example.test` }).ok).toBe(false);
    expect(readLink({ email: 'no-at-sign' }).ok).toBe(false);
    expect(readLink(null).ok).toBe(false);
  });

  test('the link token must look like one, and the device name is cleaned', () => {
    expect(readVerify({ t: 'short' }).ok).toBe(false);
    const r = readVerify({ t: 'a'.repeat(43), device: 'Sam\'s <iPhone>\u0000', platform: 'android' });
    expect(r.ok && r.v).toEqual({ t: 'a'.repeat(43), device: 'Sam\'s iPhone', platform: 'android' });
  });

  test('notification choices never reach a prototype and become the web form fields (checklist 16)', () => {
    const n = readNotify(JSON.parse('{"topics":{"__proto__":{"email":true},"constructor":{"email":true},"orders":{"email":true,"push":false,"text":"yes"},"BAD":{"email":true}},"cadence":"weekly","quiet_on":true,"quiet_from":"21:00","quiet_until":"8:00"}'));
    expect(Object.keys(n.topics)).toEqual(['orders']);
    expect(({} as Record<string, unknown>).email).toBeUndefined();
    expect(notifyFields(n)).toEqual({ t_orders_email: 'on', cadence: 'weekly', quiet_on: 'on', quiet_from: '21:00' });
  });

  test('the route handler reads only bearer tokens, never cookies (checklist 19)', () => {
    const src = ['src/server/mobile.ts', 'src/server/mobile/portals.ts'].map((f) => readFileSync(`${root}${f}`, 'utf8')).join('\n');
    expect(src).not.toMatch(/cookies\(|currentCustomer\(/);
    expect(readFileSync(`${root}src/server/mobile/staff.ts`, 'utf8')).not.toMatch(/cookies\(|currentStaff\(/);
  });

  test('the staff trade limit is as tight as the customer sign-in, and every other staff call needs a staff token', () => {
    expect(MOBILE_ROUTES.find((r) => r.path === '/staff/auth/trade')!.perMinute).toBeLessThanOrEqual(10);
    expect(MOBILE_ROUTES.filter((r) => r.path.startsWith('/staff/') && r.path !== '/staff/auth/trade' && r.path !== '/staff/restore').every((r) => r.auth === 'staff')).toBe(true);
    // a paused person has no standing token: the handler reads the token itself, and the database names who it was issued to
    expect(MOBILE_ROUTES.find((r) => r.path === '/staff/restore')!.perMinute).toBeLessThanOrEqual(5);
  });

  test('the app code is exactly 43 base64url characters; the device name is cleaned', () => {
    expect(readTrade({ code: 'a'.repeat(43), device: 'Sam\'s <iPhone>', platform: 'android' })).toEqual({ ok: true, code: 'a'.repeat(43), device: 'Sam\'s iPhone', platform: 'android' });
    for (const bad of [{ code: 'a'.repeat(42) }, { code: 'a'.repeat(44) }, { code: 'a b'.padEnd(43, 'x') }, {}, null]) expect(readTrade(bad).ok).toBe(false);
  });

  test('a staff page address stays inside /staff with plain segments', () => {
    expect(readStaffPath('/staff')).toMatchObject({ path: '/staff', segs: [] });
    expect(readStaffPath('/admin/audit?actor=x')).toMatchObject({ path: '/admin/audit', segs: ['audit'] });
    expect(readStaffPath('/admin')).toMatchObject({ path: '/admin', segs: [] });
    expect(readStaffPath('/staff/orders/abc-1?status=paid')).toMatchObject({ path: '/staff/orders/abc-1', segs: ['orders', 'abc-1'] });
    for (const bad of ['/administrator', '/adminx/audit', '/admin/../staff', '/staffx', '/staff/../admin', '/staff//orders', '/staff/a/b/c/d/e', 'https://evil.test/staff', `/staff/${'a'.repeat(121)}`, '/staff/orders?q=' + 'a'.repeat(121), 7, null]) expect(readStaffPath(bad), String(bad)).toBeNull();
  });

  test('a staff action takes a plain name and text fields only, with no prototype keys', () => {
    const r = readAct(JSON.parse('{"action":"alert_read","path":"/staff","fields":{"id":"x","__proto__":"y","n":5,"bad key":"z"}}'));
    expect(r.ok && r.a.fields).toEqual({ id: 'x' });
    expect(readAct({ action: 'Bad-Name' }).ok).toBe(false);
    expect(readAct({ action: 'note', fields: { a: 'x'.repeat(100_001) } }).ok).toBe(false);
  });

  test('shop routes are public, limited per address, and every write is limited tighter than a read', () => {
    for (const r of COMMERCE_ROUTES) {
      expect(r.auth, r.path).toBe('public');
      if (r.method === 'POST' && !r.path.startsWith('/shop/price') && !r.path.startsWith('/shop/cart') && !r.path.startsWith('/shop/totals') && !r.path.startsWith('/shop/estimate') && r.path !== '/shop/sizes' && r.path !== '/shop/tool' && r.path !== '/shop/chat' /* read every 3 seconds; what is sent has the limit of the site's chat in the handler */ && !r.path.endsWith('/totals')) expect(r.perMinute, r.path).toBeLessThanOrEqual(10);
    }
    // a whole team answers a size list from one office address; the reads of the list go through the same route
    expect(COMMERCE_ROUTES.find((r) => r.path === '/shop/sizes')!.perMinute).toBeLessThanOrEqual(60);
    expect(COMMERCE_ROUTES.find((r) => r.path === '/shop/lead')!.perMinute).toBeLessThanOrEqual(3);
  });

  test('link tokens have the site pages\' shapes and nothing else is looked up', () => {
    expect(readToken('order', 'a'.repeat(48))).toBe('a'.repeat(48));
    expect(readToken('order', 'A'.repeat(48))).toBeNull();
    expect(readToken('notify', 'a'.repeat(48))).toBeNull();
    expect(readToken('notify', 'f'.repeat(64))).not.toBeNull();
    expect(readToken('sign', 'a_b-'.repeat(8))).not.toBeNull();
    expect(readToken('sign', 'short')).toBeNull();
    expect(readToken('partner', ['x'])).toBeNull();
    expect(readToken('partner', 'a'.repeat(101))).toBeNull();
  });

  test('catalogue queries keep only listed filters, cut the search and bound the page', () => {
    const q = readCatalogQuery(new URLSearchParams('type=hoodie&method=evil&q=' + 'x'.repeat(90) + '&page=-4'), ['', 'hoodie'], ['', 'dtf']);
    expect(q).toEqual({ type: 'hoodie', method: '', q: 'x'.repeat(60), page: 1 });
    expect(readCatalogQuery(new URLSearchParams('page=99999'), [''], ['']).page).toBe(500);
  });

  test('purchase order steps and pay modes', () => {
    expect(isPoStep('shipped')).toBe(true);
    expect(isPoStep('delete')).toBe(false);
    expect(payMode({ status: 'new', owed_cents: 100 }, 'airwallex')).toBe('card');
    expect(payMode({ status: 'new', owed_cents: 100 }, 'fake')).toBe('test');
    expect(payMode({ status: 'new', owed_cents: 100 }, 'off')).toBe('etransfer');
    expect(payMode({ status: 'paid', owed_cents: 0 }, 'airwallex')).toBe('paid');
    expect(payMode({ status: 'in_production', owed_cents: 100 }, 'airwallex')).toBe('card');
    expect(payMode({ status: 'cancelled', owed_cents: 0 }, 'off')).toBe('closed');
  });

  test('the shop handlers never read cookies', () => {
    expect(readFileSync(`${root}src/server/mobile/commerce.ts`, 'utf8')).not.toMatch(/cookies\(|currentCustomer\(/);
  });
});

describe('staff act with a picked file (multipart)', () => {
  test('text parts become the same fields as the JSON body, the file part is the file', async () => {
    const { readActForm, FILE_ACTIONS } = await import('../../src/features/mobile/contract');
    const f = new FormData();
    f.set('action', 'proof_upload'); f.set('path', '/staff/orders/x'); f.set('order_id', 'o1'); f.set('__proto__', 'bad'); f.set('file', new File([new Uint8Array([1, 2])], 'p.pdf'));
    const r = readActForm(f);
    expect(r.ok && r.a).toEqual({ path: '/staff/orders/x', action: 'proof_upload', fields: { order_id: 'o1' } });
    expect(r.ok && r.file?.name).toBe('p.pdf');
    expect(readActForm(new FormData()).ok).toBe(false);
    expect([...FILE_ACTIONS].sort()).toEqual(['company_document_add', 'customers_import', 'expense_add', 'expense_receipt', 'investor_admin', 'payout_file_import', 'proof_upload', 'skus_import']);
  });
});
