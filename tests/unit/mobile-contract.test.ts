import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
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
    const src = readFileSync(`${root}src/server/mobile.ts`, 'utf8');
    const handled = [...src.matchAll(/^ {2}'((?:GET|POST) \/[^']*)':/gm)].map((m) => m[1]).sort();
    expect(handled).toEqual(MOBILE_ROUTES.map((r) => `${r.method} ${r.path}`).sort());
  });

  test('only the sign-in steps and meta are public, and they are limited tighter than reads', () => {
    for (const r of MOBILE_ROUTES) expect(r.auth, r.path).toBe(['/meta', '/screen', '/auth/link', '/auth/verify', '/staff/auth/trade'].includes(r.path) ? 'public' : r.path.startsWith('/staff/') ? 'staff' : 'customer');
    expect(MOBILE_ROUTES.find((r) => r.path === '/auth/link')!.perMinute).toBeLessThanOrEqual(5);
    expect(MOBILE_ROUTES.find((r) => r.path === '/auth/verify')!.perMinute).toBeLessThanOrEqual(10);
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
    const src = readFileSync(`${root}src/server/mobile.ts`, 'utf8');
    expect(src).not.toMatch(/cookies\(|currentCustomer\(/);
    expect(readFileSync(`${root}src/server/mobile/staff.ts`, 'utf8')).not.toMatch(/cookies\(|currentStaff\(/);
  });

  test('the staff trade limit is as tight as the customer sign-in, and every other staff call needs a staff token', () => {
    expect(MOBILE_ROUTES.find((r) => r.path === '/staff/auth/trade')!.perMinute).toBeLessThanOrEqual(10);
    expect(MOBILE_ROUTES.filter((r) => r.path.startsWith('/staff/') && r.path !== '/staff/auth/trade').every((r) => r.auth === 'staff')).toBe(true);
  });

  test('the app code is exactly 43 base64url characters; the device name is cleaned', () => {
    expect(readTrade({ code: 'a'.repeat(43), device: 'Sam\'s <iPhone>', platform: 'android' })).toEqual({ ok: true, code: 'a'.repeat(43), device: 'Sam\'s iPhone', platform: 'android' });
    for (const bad of [{ code: 'a'.repeat(42) }, { code: 'a'.repeat(44) }, { code: 'a b'.padEnd(43, 'x') }, {}, null]) expect(readTrade(bad).ok).toBe(false);
  });

  test('a staff page address stays inside /staff with plain segments', () => {
    expect(readStaffPath('/staff')).toMatchObject({ path: '/staff', segs: [] });
    expect(readStaffPath('/staff/orders/abc-1?status=paid')).toMatchObject({ path: '/staff/orders/abc-1', segs: ['orders', 'abc-1'] });
    for (const bad of ['/admin/audit', '/staffx', '/staff/../admin', '/staff//orders', '/staff/a/b/c/d/e', 'https://evil.test/staff', `/staff/${'a'.repeat(121)}`, '/staff/orders?q=' + 'a'.repeat(121), 7, null]) expect(readStaffPath(bad), String(bad)).toBeNull();
  });

  test('a staff action takes a plain name and text fields only, with no prototype keys', () => {
    const r = readAct(JSON.parse('{"action":"alert_read","path":"/staff","fields":{"id":"x","__proto__":"y","n":5,"bad key":"z"}}'));
    expect(r.ok && r.a.fields).toEqual({ id: 'x' });
    expect(readAct({ action: 'Bad-Name' }).ok).toBe(false);
    expect(readAct({ action: 'note', fields: { a: 'x'.repeat(100_001) } }).ok).toBe(false);
  });
});
