import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forPhone, KEEP } from './kept.ts';

const kept = (p: string) => KEEP.some((k) => k.test(p));
const phone = (url: string, data: unknown) => (JSON.parse(forPhone(JSON.stringify({ url, body: { ok: true, data } }))) as { body: { data: Record<string, never> } }).body.data;

test('only public pages and a person\'s own orders and jobs stay on the phone', () => {
  for (const p of ['/screen?path=%2Fabout', '/shop/products', '/shop/products/tee-1', '/shop/quote-form', '/careers?all=1', '/guide?portal=print-shop', '/me', '/orders', '/orders/Z-1001', '/orders/Z-1001/extras', '/updates?limit=30&mark_read=1', '/shop/home', '/shop/jobs/7b1']) assert.ok(kept(p), p);
  for (const p of ['/meta', '/screen?path=%2Forder%2Fabc', '/screen?path=%2Fa%3Ft%3Dabc', '/staff/desk?path=/staff', '/staff/me', '/investor/home', '/investor/page?token=a', '/sign?token=a', '/shop/order?t=a', '/quote-link?t=a', '/shop/payouts', '/shop/statements', '/shop/referrals', '/shop/store', '/profile', '/rewards', '/notifications', '/orders/Z-1001/invoice', '/orders/Z-1001/file?doc=1', '/shop/jobs/7b1/file?which=design', '/shop/qc/1', '/voice']) assert.ok(!kept(p), p);
});
test('an order on the phone has no key and says nothing of what is still to pay', () => {
  const o = { number: 'Z-1001', token: 'k', total_cents: 5000, paid_cents: 1000, owed_cents: 4000, credit_cents: 0 };
  for (const x of [phone('/orders/Z-1001', o), (phone('/orders', { rows: [o] }) as unknown as { rows: unknown[] }).rows[0]]) assert.deepEqual(x, { number: 'Z-1001', token: null, total_cents: 5000, paid_cents: 0, owed_cents: 0, credit_cents: 0 });
});
test('a shop\'s job on the phone has no customer and no money', () => {
  const j = { id: '1', number: '7', item: 'Tee', payout_cents: 900, revenue_cents: 1, platform_fee_cents: 1, blanks_cost_cents: 1, print_cost_cents: 5, blanks: { po_number: 'P1', lines: [{ qty: 2, cost_cents: 7 }] }, ship_to: { name: 'Made Up', line1: '1 Example St' } }, clean = { id: '1', number: '7', item: 'Tee', blanks: { po_number: 'P1', lines: [{ qty: 2 }] }, ship_to: null };
  assert.deepEqual(phone('/shop/jobs/1', j), clean);
  assert.deepEqual(phone('/shop/home', { email: 'a@example.test', home: { shop: { name: 'S' }, rates: [1], payouts: [1], jobs: [j] } }).home, { shop: { name: 'S' }, rates: [], payouts: [], jobs: [clean] });
  assert.equal(phone('/shop/home', { email: 'a@example.test', home: null }).home, null);
});
test('an update keeps its words, not a link with a key in it', () => {
  const r = (link: string | null) => (phone('/updates?limit=30', { rows: [{ title: 'T', link }] }) as unknown as { rows: Array<{ link: string | null }> }).rows[0]!.link;
  for (const l of ['/order/abc', 'https://zillions.ink/order/abc', '/sign/abc', '/q/abc', '/cart/abc', '/account/orders?t=abc']) assert.equal(r(l), null, l);
  for (const l of ['/account/orders/Z-1001', '/shop/jobs/1', '/catalog', null]) assert.equal(r(l), l);
});
test('an update with an amount or a code keeps only its title', () => {
  const r = (title: string, body: string) => (phone('/updates?limit=30', { rows: [{ title, body, link: null }] }) as unknown as { rows: unknown[] }).rows[0];
  assert.deepEqual(r('We have not seen $1,420.50 yet', 'Send $1,420.50 by Interac e-Transfer.'), { title: 'We have not seen the amount yet', body: null, link: null });
  assert.deepEqual(r('A gift', 'Use ZIL-1234 at checkout within 30 days.'), { title: 'A gift', body: null, link: null });
  assert.deepEqual(r('Your order shipped', 'It arrives Friday.'), { title: 'Your order shipped', body: 'It arrives Friday.', link: null });
});
