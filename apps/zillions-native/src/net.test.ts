import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createNet, who, type Disk, type Init, type Res } from './net.ts';

const B = 'https://zillions.ink/api/m/v1';
const get = (auth?: string): Init => ({ method: 'GET', headers: auth ? { authorization: auth } : {} });
const res = (body: unknown, status = 200): Res => ({ status, json: async () => body });
const disk = (): Disk & { m: Map<string, string> } => { const m = new Map<string, string>(); return { m, get: async (k) => m.get(k) ?? null, set: async (k, v) => m.set(k, v), del: async (k) => m.delete(k) }; };
const tick = () => new Promise((r) => setTimeout(r, 5));

test('a read that fails once is asked again, a write is sent once only', async () => {
  let n = 0;
  const net = createNet(B, async () => { n++; if (n === 1) throw new Error('x'); return res({ ok: true, data: 1 }); }, undefined, { pauseMs: 0 });
  assert.equal((await net.fetch(`${B}/orders`, get())).status, 200); assert.equal(n, 2);
  let w = 0;
  const bad = createNet(B, async () => { w++; throw new Error('x'); }, undefined, { pauseMs: 0 });
  await assert.rejects(bad.fetch(`${B}/checkout`, { method: 'POST', headers: {} })); assert.equal(w, 1); assert.equal(bad.get().online, false);
});
test('with no signal the last answer comes back, says when it is from, and the screens hear when the signal is back', async () => {
  let up = true, back = 0; const d = disk();
  const send = async () => { if (!up) throw new Error('x'); return res({ ok: true, data: 'orders' }); };
  const net = createNet(B, send, d, { pauseMs: 0, now: () => 1000 });
  net.onBack(() => back++);
  await net.fetch(`${B}/orders`, get('Bearer a')); await tick();
  up = false;
  assert.deepEqual(await (await net.fetch(`${B}/orders`, get('Bearer a'))).json(), { ok: true, data: 'orders' });
  assert.deepEqual(net.get(), { online: false, from: 1000 });
  // after a restart the copy on the phone is used; another person never sees it
  const again = createNet(B, send, d, { pauseMs: 0 });
  assert.equal((await again.fetch(`${B}/orders`, get('Bearer a'))).status, 200);
  await assert.rejects(again.fetch(`${B}/orders`, get('Bearer b')));
  up = true; assert.equal(await net.ping(), true); assert.equal(back, 1); assert.deepEqual(net.get(), { online: true, from: null });
});
test('staff, investor and signing pages are never written to the phone, and sign-out forgets the rest', async () => {
  const d = disk(); const net = createNet(B, async () => res({ ok: true, data: 1 }), d);
  for (const p of ['/staff/desk?path=/staff', '/investor/home', '/sign?token=abc', '/shop/order?t=abc', '/shop/payouts', '/profile']) await net.fetch(`${B}${p}`, get('Bearer s'));
  await tick(); assert.equal(d.m.size, 0);
  await net.fetch(`${B}/screen?path=/`, get()); await tick(); assert.equal(d.m.size, 2);
  await net.clear(); assert.equal(d.m.size, 0);
});
test('a refusal is passed on as it is and never kept', async () => {
  const d = disk(); const net = createNet(B, async () => res({ ok: false, code: 'auth', error: 'Sign in' }, 401), d);
  assert.equal((await net.fetch(`${B}/orders`, get('Bearer a'))).status, 401); await tick(); assert.equal(d.m.size, 0);
});
test('a slow read stops at the limit', async () => {
  const net = createNet(B, () => new Promise(() => {}), undefined, { readMs: 10, pauseMs: 0 });
  await assert.rejects(net.fetch(`${B}/orders`, get()), /offline/);
});
test('the short name of a token does not hold the token', () => { assert.ok(!who('Bearer secret-token').includes('secret')); assert.notEqual(who('Bearer a'), who('Bearer b')); });
