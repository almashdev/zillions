import { describe, expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { bearerToken, matchRoute, MOBILE_ROUTES, notifyFields, readLink, readNotify, readVerify } from '../../src/features/mobile/contract';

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
    const src = ['src/server/mobile.ts', 'src/server/mobile/portals.ts'].map((f) => readFileSync(`${root}${f}`, 'utf8')).join('\n');
    const handled = [...src.matchAll(/^ {2}'((?:GET|POST) \/[^']*)':/gm)].map((m) => m[1]).sort();
    expect(handled).toEqual(MOBILE_ROUTES.map((r) => `${r.method} ${r.path}`).sort());
  });

  test('only the sign-in steps and meta are public, and they are limited tighter than reads', () => {
    // the e-sign link and the investor's private page are keyed by their link token, as on the site
    const PUBLIC = ['/meta', '/screen', '/auth/link', '/auth/verify', '/sign', '/sign/proof', '/sign/changes', '/investor/link', '/investor/verify', '/investor/page', '/investor/calc', '/investor/statement'];
    for (const r of MOBILE_ROUTES) expect(r.auth, r.path).toBe(PUBLIC.includes(r.path) ? 'public' : r.path.startsWith('/investor/') ? 'investor' : 'customer');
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
  });
});
