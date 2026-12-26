import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { layBar, planFor, unnamed } from '@almash/kit/native-app/bar-map';
import { BAR_MAP, barLinks, isKeyed } from './bar-map.ts';

const SITE = 'https://zillions.ink', pages = Object.keys(JSON.parse(String(readFileSync(new URL('../parity.json', import.meta.url).pathname))) as Record<string, string>);
test('every page behind a sign-in or a private link has buttons chosen for it, and never Share', () => {
  const own = [...pages.filter(isKeyed), '/pay/key', '/r/club', '/link-expired', '/order/key', '/q/key', '/sizes/manage/key', '/cart/shared/key'];
  assert.ok(own.length > 60, String(own.length));
  assert.deepEqual(unnamed(BAR_MAP, own), []);
  for (const p of own) {
    const plan = planFor(BAR_MAP, { path: p });
    assert.ok(![...plan.main, ...(plan.more ?? [])].includes('share'), p);
    assert.equal(barLinks(p, ['public', 'staff', 'admin', 'customer', 'shop'], SITE).share, null, p);
  }
});
test('staff have Alerts in sight, and nobody else is offered a staff page', () => {
  assert.deepEqual(layBar(planFor(BAR_MAP, { path: '/staff/orders/1' }), () => true, false), { lead: [], main: ['alerts'], more: ['page', 'today', 'start', 'help'] });
  const s = barLinks('/admin/promos', ['staff', 'admin'], SITE);
  assert.deepEqual([s.alerts, s.today, s.help], ['/staff/alerts', '/staff', '/staff/guides']);
  assert.deepEqual([barLinks('/staff/orders', ['customer'], SITE).alerts, barLinks('/staff/orders', [''], SITE).help], [null, '/contact']);
});
test('a public page shares its own address without what was typed, and a page never offers itself', () => {
  assert.equal(barLinks('/product/x?color=red', [], SITE).share, `${SITE}/product/x`);
  assert.equal(barLinks('/staff/alerts?x=1', ['staff'], SITE).alerts, null);
  assert.equal(barLinks('/contact', [], SITE).help, null);
  assert.equal(barLinks('/account/orders/Z-1', ['customer'], SITE).help, '/account/guide');
});
