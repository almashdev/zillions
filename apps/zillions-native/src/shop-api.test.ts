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

test('checkout says who is signed in, so a member gets the discount, and every chat request does too, because a chat of a customer answers only to them; no other shop call', async () => {
  const seen: Seen[] = [];
  const api = createShopApi('https://x.test', 1, fake({ ok: true, data: {} }, seen) as never, undefined, async () => 'tok');
  await api.totals([], 'ON', '');
  await api.checkout([], {} as never);
  await api.chat({ action: 'open' });
  await api.chat({ action: 'send', text: 'Hello' });
  await api.catalog({});
  assert.deepEqual(seen.map((s) => s.headers.authorization), ['Bearer tok', 'Bearer tok', 'Bearer tok', 'Bearer tok', undefined]);
  const out: Seen[] = [];
  await createShopApi('https://x.test', 1, fake({ ok: true, data: {} }, out) as never, undefined, async () => null).totals([], 'ON', '');
  assert.equal(out[0]!.headers.authorization, undefined);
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

test('the Careers form sends a proof of the exact body it sends, and still sends when the phone cannot prove', async () => {
  const seen: Seen[] = [];
  const body = { role: 'r', name: 'Sam', email: 'sam@example.test', phone: '', country: 'CA', experience: 'e', about: '' };
  const api = createShopApi('https://x.test', 1, fake({ ok: true, data: { applied: true } }, seen) as never, async (b) => `proof-of:${b}`);
  assert.equal((await api.careersApply(body)).ok, true);
  assert.equal(seen[0]!.body, JSON.stringify(body));
  assert.equal(seen[0]!.headers['x-attest'], `proof-of:${JSON.stringify(body)}`);
  const none = createShopApi('https://x.test', 1, fake({ ok: true, data: { applied: true } }, seen) as never, async () => { throw new Error('this device cannot attest'); });
  assert.equal((await none.careersApply(body)).ok, true);
  assert.equal(seen[1]!.headers['x-attest'], undefined);
  assert.equal(seen[1]!.body, JSON.stringify(body));
});

test('only the Careers form is signed; the challenge calls are plain public calls', async () => {
  const seen: Seen[] = [];
  const api = createShopApi('https://x.test', 1, fake({ ok: true, data: {} }, seen) as never, async () => 'p');
  await api.attestChallenge('form');
  await api.attestRegister({ keyId: 'k', attestation: 'a', challenge: 'c' });
  await api.lead({ kind: 'contact', name: 'a', email: 'a@example.test', phone: '', message: 'm' });
  assert.equal(seen[0]!.url, 'https://x.test/attest/challenge?purpose=form');
  for (const s of seen) assert.equal(s.headers['x-attest'], undefined);
});
