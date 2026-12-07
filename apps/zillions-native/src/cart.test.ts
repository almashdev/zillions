import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCart, toLines, type CartItem } from './cart.ts';

const mem = (start: string | null = null) => { let v = start; return { get: async () => v, set: async (x: string) => { v = x; }, peek: () => v }; };
const line = (over: Partial<CartItem> = {}) => ({ productId: 'p1', productName: 'Tee', productType: 'tshirts', image: null, color: 'Black', sizeBreakdown: { M: 12, L: 12 }, printMethod: 'screen_print' as const, locations: ['front'], specs: { print_size: 'large' as const }, speedTier: 'economy' as const, unit_cents: 1000, setup_cents: 5000, line_total_cents: 29000, ...over });

test('adding counts the pieces from the size breakdown and tells listeners', () => {
  const cart = createCart(mem()); let n = 0;
  cart.subscribe(() => { n++; });
  cart.add(line());
  assert.equal(cart.count(), 24);
  assert.equal(cart.subtotal(), 29000);
  assert.equal(n, 1);
});

test('remove and clear keep the totals right', () => {
  const cart = createCart(mem());
  cart.add(line()); cart.add(line({ line_total_cents: 1000, sizeBreakdown: { M: 1 } }));
  cart.remove(cart.get()[0]!.id);
  assert.equal(cart.get().length, 1);
  assert.equal(cart.count(), 1);
  cart.clear();
  assert.equal(cart.get().length, 0);
});

test('the cart survives a restart and drops broken lines and other versions', async () => {
  const s = mem(); const a = createCart(s);
  a.add(line());
  const b = createCart(s); await b.load();
  assert.equal(b.get().length, 1);
  const old = createCart(mem(JSON.stringify({ v: 1, items: [line()] }))); await old.load();
  assert.equal(old.get().length, 0);
  const bad = createCart(mem('{not json')); await bad.load();
  assert.equal(bad.get().length, 0);
  const empty = createCart(mem(JSON.stringify({ v: 2, items: [{ productId: 'p', sizeBreakdown: { M: 0 } }] }))); await empty.load();
  assert.equal(empty.get().length, 0);
});

test('the server gets only the fields it reads, not the prices the phone showed', () => {
  const cart = createCart(mem()); cart.add(line());
  const [l] = toLines(cart.get());
  assert.equal('unit_cents' in l!, false);
  assert.equal('line_total_cents' in l!, false);
  assert.equal(l!.productId, 'p1');
});
