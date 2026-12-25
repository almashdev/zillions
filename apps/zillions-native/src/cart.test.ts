import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createCart, fromSite, toLines, type CartItem } from './cart.ts';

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

test('an order takes only its own lines out of the cart, once', async () => {
  const s = mem(); const cart = createCart(s);
  cart.add(line()); cart.placed('tok1'); cart.add(line({ color: 'Navy' }));
  cart.done('an-older-order'); assert.equal(cart.get().length, 2);
  const again = createCart(s); await again.load(); again.done('tok1');   // the app was closed while the buyer paid
  assert.deepEqual(again.get().map((i) => i.color), ['Navy']);
  again.done('tok1'); assert.equal(again.get().length, 1);
});

test('new sizes change the pieces and the shown price; no pieces changes nothing', () => {
  const cart = createCart(mem()); cart.add(line({ unit_cents: 1000, setup_cents: 500 }));
  const id = cart.get()[0]!.id;
  cart.setSizes(id, { S: 1, M: 2, L: 0 });
  assert.deepEqual(cart.get()[0]!.sizeBreakdown, { S: 1, M: 2 });
  assert.equal(cart.get()[0]!.quantity, 3); assert.equal(cart.get()[0]!.line_total_cents, 3500);
  cart.setSizes(id, { S: 0 }); assert.equal(cart.get()[0]!.quantity, 3);
});

test('the files and the preview of each side travel with the line, from the site and back to it', () => {
  const sides = [{ location: 'front', files: ['/files/a.png'], render: '/files/r1.png' }, { location: 'back', files: [], render: '/files/r2.png' }];
  const cart = createCart(mem());
  cart.add(fromSite({ productId: 'p1', productName: 'Tee', productType: 'tshirts', color: 'Navy', sizeBreakdown: { M: 12 }, printMethod: 'screen_print', locations: ['front', 'back'], specs: { print_size: 'large' }, speedTier: 'economy', quantity: 12, unitPrice: 10, setupFees: 0, lineTotal: 120, sides, colorHex: '#1B2A4A' }));
  assert.equal(cart.get()[0]!.hex, '#1B2A4A');
  assert.deepEqual(toLines(cart.get())[0]!.sides, sides);
});
