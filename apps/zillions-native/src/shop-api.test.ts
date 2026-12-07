import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createShopApi, NO_CONNECTION } from './shop-api.ts';

type Seen = { url: string; method: string; headers: Record<string, string>; body?: string };
const fake = (payload: unknown, seen: Seen[]) => async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => { seen.push({ url, ...init }); return { status: 200, json: async () => payload }; };

test('shop calls are public: no bearer token, no cookie, and carry the build', async () => {
  const seen: Seen[] = [];
  const api = createShopApi('https://x.test/api/m/v1', 7, fake({ ok: true, data: {} }, seen) as never);
  await api.catalog({ type: 'tshirts', q: 'red shirt' });
  assert.equal(seen[0]!.url, 'https://x.test/api/m/v1/shop/products?type=tshirts&q=red+shirt');
  assert.equal(seen[0]!.headers['x-zillions-build'], '7');
  assert.equal(seen[0]!.headers.authorization, undefined);
  assert.equal(seen[0]!.headers.cookie, undefined);
});

test('a link token goes in the query, encoded, never in the path', async () => {
  const seen: Seen[] = [];
  const api = createShopApi('https://x.test', 1, fake({ ok: true, data: {} }, seen) as never);
  await api.review('a_b-c/../d');
  await api.partner('abc_DEF-123');
  assert.equal(seen[0]!.url, 'https://x.test/review?t=a_b-c%2F..%2Fd');
  assert.equal(seen[1]!.url, 'https://x.test/partner-page?t=abc_DEF-123');
});

test('a review is sent as JSON with the token in the body', async () => {
  const seen: Seen[] = [];
  const api = createShopApi('https://x.test', 1, fake({ ok: true, data: { message: 'ok' } }, seen) as never);
  await api.reviewSend('t'.repeat(48), 5, 'Great');
  assert.equal(seen[0]!.method, 'POST');
  assert.equal(seen[0]!.headers['content-type'], 'application/json');
  assert.deepEqual(JSON.parse(seen[0]!.body!), { t: 't'.repeat(48), rating: 5, comment: 'Great' });
});

test('a lost connection is an answer in words, not a throw', async () => {
  const api = createShopApi('https://x.test', 1, (async () => { throw new Error('net'); }) as never);
  const r = await api.review('t'.repeat(48));
  assert.deepEqual(r, { ok: false, code: 'offline', error: NO_CONNECTION });
});

test('a reply that is not an answer becomes a plain refusal', async () => {
  const api = createShopApi('https://x.test', 1, (async () => ({ status: 502, json: async () => { throw new Error('html'); } })) as never);
  const r = await api.review('t'.repeat(48));
  assert.equal(r.ok, false);
  assert.equal(r.ok === false && r.code, 'refused');
});
