import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApi, createStaffApi, hhmm, linkToken, money, statusWords } from './api.ts';

type Seen = { url: string; method: string; headers: Record<string, string>; body?: string };
const fake = (status: number, payload: unknown, seen: Seen[]) => async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => { seen.push({ url, ...init }); return { status, json: async () => payload }; };

test('a signed-in call carries the bearer token and the build, never a cookie', async () => {
  const seen: Seen[] = [];
  const api = createApi('https://zillions.ink/api/m/v1', 3, async () => 'T'.repeat(43), fake(200, { ok: true, data: { unread: 2 } }, seen));
  assert.deepEqual(await api.me(), { ok: true, data: { unread: 2 } });
  assert.equal(seen[0]!.url, 'https://zillions.ink/api/m/v1/me');
  assert.equal(seen[0]!.headers.authorization, `Bearer ${'T'.repeat(43)}`);
  assert.equal(seen[0]!.headers['x-zillions-build'], '3');
  assert.equal(seen[0]!.headers.cookie, undefined);
});

test('order numbers are encoded, and signed-out calls carry no token', async () => {
  const seen: Seen[] = [];
  const api = createApi('https://x.test', 1, async () => null, fake(200, { ok: true, data: {} }, seen));
  await api.order('../me');
  await api.askLink('sam@example.test');
  assert.equal(seen[0]!.url, 'https://x.test/orders/..%2Fme');
  assert.equal(seen[1]!.headers.authorization, undefined);
  assert.equal(seen[1]!.body, '{"email":"sam@example.test"}');
});

test('only a Zillions sign-in link gives a token', () => {
  const t = 'a'.repeat(43);
  assert.equal(linkToken(`https://zillions.ink/account/verify?t=${t}`), t);
  assert.equal(linkToken(`https://www.zillions.ink/account/verify?x=1&t=${t}#top`), t);
  for (const bad of [`https://zillions.ink.evil.test/account/verify?t=${t}`, `http://zillions.ink/account/verify?t=${t}`, `https://zillions.ink/account/verify?t=short`, `https://zillions.ink/other?t=${t}`, null]) assert.equal(linkToken(bad), null);
});

test('offline and odd answers become plain words', async () => {
  const api = createApi('https://x.test', 1, async () => null, async () => { throw new Error('net'); });
  assert.deepEqual(await api.meta(), { ok: false, code: 'offline', error: 'No connection. Check your signal and try again.' });
  const api2 = createApi('https://x.test', 1, async () => null, fake(502, '<html>', []));
  assert.equal((await api2.meta()).ok, false);
});

test('money, quiet hours and statuses read like the site', () => {
  assert.equal(money(123456), '$1,234.56');
  assert.equal(hhmm(1260), '21:00');
  assert.equal(statusWords('in_production'), 'In production');
  assert.equal(statusWords('on_hold'), 'on hold');
});

test('a staff action with a picked file goes as multipart, without a JSON content type', async () => {
  const seen: Array<{ url: string; method: string; headers: Record<string, string>; body?: unknown }> = [];
  const f = async (url: string, init: { method: string; headers: Record<string, string>; body?: unknown }) => { seen.push({ url, ...init }); return { status: 200, json: async () => ({ ok: true, data: { message: 'Sent.' } }) }; };
  const api = createStaffApi('https://x.test/api/m/v1', 1, async () => 'tok', f as never);
  await api.act('/staff/orders/o1', 'proof_upload', { order_id: 'o1' }, { uri: 'file:///p.pdf', name: 'p.pdf', type: 'application/pdf' });
  assert.ok(seen[0]!.body instanceof FormData);
  assert.equal(seen[0]!.headers['content-type'], undefined);
  assert.equal((seen[0]!.body as FormData).get('action'), 'proof_upload');
  assert.equal((seen[0]!.body as FormData).get('order_id'), 'o1');
  await api.act('/staff', 'alert_read', { id: '1' });
  assert.equal(seen[1]!.headers['content-type'], 'application/json');
});
