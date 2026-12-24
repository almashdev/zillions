import assert from 'node:assert/strict';
import { test } from 'node:test';
import { planNav, sitePath } from './nav-plan.ts';
import { needsCustomer } from './routes.ts';

const T = { '/': { portal: 'shop', tab: 'home' }, '/catalog': { portal: 'shop', tab: 'catalog' }, '/staff': { portal: 'staff', tab: 'today' } };
test('a page opens on top, so Back returns to the page before it', () => {
  assert.deepEqual(planNav(['/catalog'], '/product/a', T, ['shop']), { do: 'push' });
  assert.deepEqual(planNav(['/catalog', '/product/a'], '/product/b', T, ['shop']), { do: 'push' });
});
test('a tab address shows the tab when the person has that portal, else it opens as a page', () => {
  assert.deepEqual(planNav(['/', '/cart'], '/catalog', T, ['shop']), { do: 'tab', portal: 'shop', tab: 'catalog' });
  assert.deepEqual(planNav(['/'], '/staff', T, ['shop']), { do: 'push' });
});
test('a page already behind this one is gone back to; the same page with other filters replaces itself', () => {
  assert.deepEqual(planNav(['/', '/staff/orders', '/staff/orders/1'], '/staff/orders', T, ['shop']), { do: 'back', steps: 1 });
  assert.deepEqual(planNav(['/', '/staff/orders'], '/staff/orders?status=new', T, ['shop']), { do: 'replace' });
});
test('addresses of the site become paths; mail, phone and other sites do not', () => {
  const S = 'https://zillions.ink';
  assert.equal(sitePath('https://zillions.ink/faq?x=1', S), '/faq?x=1'); assert.equal(sitePath('https://www.zillions.ink/faq', S), '/faq'); assert.equal(sitePath(S, S), '/');
  for (const x of ['mailto:a@example.test', 'tel:1', 'https://zillions.ink.evil.test/a', 'https://evil.test/?https://zillions.ink/']) assert.equal(sitePath(x, S), null);
});
test('account and print shop pages ask for the sign-in; signing links and the shop page of the site do not', () => {
  for (const p of ['/account', '/account/orders?x=1', '/shop', '/shop/jobs/1', '/shop/agreement']) assert.equal(needsCustomer(p), true, p);
  for (const p of ['/account/login', '/shop/agreement/abc', '/shops', '/shops/dtf', '/accounts', '/']) assert.equal(needsCustomer(p), false, p);
});
