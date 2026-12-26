import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createNet, who, type Init, type Res } from './net.ts';

const B = 'https://zillions.ink/api/m/v1';
const get = (auth?: string): Init => ({ method: 'GET', headers: auth ? { authorization: auth } : {} });
const res = (body: unknown, status = 200): Res => ({ status, json: async () => body });

test('a read that fails once is asked again, a write is sent once only', async () => {
  let n = 0;
  const net = createNet(B, async () => { n++; if (n === 1) throw new Error('x'); return res({ ok: true, data: 1 }); }, { pauseMs: 0 });
  assert.equal((await net.fetch(`${B}/orders`, get())).status, 200); assert.equal(n, 2);
  let w = 0;
  const bad = createNet(B, async () => { w++; throw new Error('x'); }, { pauseMs: 0 });
  await assert.rejects(bad.fetch(`${B}/checkout`, { method: 'POST', headers: {} })); assert.equal(w, 1); assert.equal(bad.get().online, false);
});
test('with no signal the last answer comes back, says when it is from, and the screens hear when the signal is back', async () => {
  let up = true, back = 0;
  const send = async () => { if (!up) throw new Error('x'); return res({ ok: true, data: 'orders' }); };
  const net = createNet(B, send, { pauseMs: 0, now: () => 1000 });
  net.onBack(() => back++);
  await net.fetch(`${B}/orders`, get('Bearer a'));
  up = false;
  assert.deepEqual(await (await net.fetch(`${B}/orders`, get('Bearer a'))).json(), { ok: true, data: 'orders' });
  assert.deepEqual(net.get(), { online: false, from: 1000 });
  await assert.rejects(net.fetch(`${B}/orders`, get('Bearer b')));   // another person never sees it
  up = true; assert.equal(await net.ping(), true); assert.equal(back, 1); assert.deepEqual(net.get(), { online: true, from: null });
});
test('a copy from the phone is said to be one, and is never taken for a fresh answer', async () => {
  let copy = true; const seen: number[] = [];
  const net = createNet(B, async () => res(copy ? { ok: true, data: 'old', savedAt: 5 } : { ok: true, data: 'new' }), { pauseMs: 0 });
  net.subscribe(() => seen.push(net.get().from ?? 0));
  await net.fetch(`${B}/orders`, get('Bearer a')); assert.deepEqual(net.get(), { online: false, from: 5 });
  copy = false; await net.fetch(`${B}/orders`, get('Bearer a')); assert.equal(net.get().online, true); assert.deepEqual(seen, [5, 0]);
});
test('while the site starts again the last answer stays; after a sign-out nothing does', async () => {
  let status = 200; const net = createNet(B, async () => (status === 200 ? res({ ok: true, data: 1 }) : res(null, status)), { pauseMs: 0 });
  await net.fetch(`${B}/staff/me`, get('Bearer s'));
  status = 502; assert.equal((await net.fetch(`${B}/staff/me`, get('Bearer s'))).status, 200); assert.equal(net.get().online, false);
  net.clear(); assert.equal((await net.fetch(`${B}/staff/me`, get('Bearer s'))).status, 502);
});
test('an answer that was on its way when the person signed out is not kept', async () => {
  let go = () => {}, up = true;
  const net = createNet(B, () => (up ? new Promise((ok) => { go = () => ok(res({ ok: true, data: 1 })); }) : Promise.reject(new Error('x'))), { pauseMs: 0 });
  const late = net.fetch(`${B}/orders`, get('Bearer a')); net.clear(); go(); await late;
  up = false; await assert.rejects(net.fetch(`${B}/orders`, get('Bearer a')));
});
test('a refusal is passed on as it is and never kept', async () => {
  let up = true; const net = createNet(B, async () => { if (!up) throw new Error('x'); return res({ ok: false, code: 'auth', error: 'Sign in' }, 401); }, { pauseMs: 0 });
  assert.equal((await net.fetch(`${B}/orders`, get('Bearer a'))).status, 401); up = false; await assert.rejects(net.fetch(`${B}/orders`, get('Bearer a')));
});
test('a slow read stops at the limit', async () => {
  const net = createNet(B, () => new Promise(() => {}), { readMs: 10, pauseMs: 0 });
  await assert.rejects(net.fetch(`${B}/orders`, get()), /offline/);
});
test('the short name of a token does not hold the token', () => { assert.ok(!who('Bearer secret-token').includes('secret')); assert.notEqual(who('Bearer a'), who('Bearer b')); });
