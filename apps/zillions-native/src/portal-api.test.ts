import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createPortalApi, dollars, investorLinkToken, profileFields, toCents } from './portal-api.ts';

type Seen = { url: string; method: string; headers: Record<string, string>; body?: unknown };
const fake = (payload: unknown, seen: Seen[]) => async (url: string, init: { method: string; headers: Record<string, string>; body?: unknown }) => { seen.push({ url, ...init }); return { status: 200, json: async () => payload }; };
const tokens = { customer: async () => 'C'.repeat(43), investor: async () => 'I'.repeat(43) };

test('customer, investor and link calls carry the right token', async () => {
  const seen: Seen[] = [];
  const api = createPortalApi('https://x.test/api/m/v1', 2, tokens, fake({ ok: true, data: {} }, seen));
  await api.shopHome(); await api.investorHome(); await api.signFacts('a/b');
  assert.equal(seen[0]!.headers.authorization, `Bearer ${'C'.repeat(43)}`);
  assert.equal(seen[1]!.headers.authorization, `Bearer ${'I'.repeat(43)}`);
  assert.equal(seen[2]!.headers.authorization, undefined);
  assert.equal(seen[2]!.url, 'https://x.test/api/m/v1/sign?token=a%2Fb');
});

test('uploads are multipart and never set a JSON content type', async () => {
  const seen: Seen[] = [];
  const api = createPortalApi('https://x.test', 1, tokens, fake({ ok: true, data: {} }, seen));
  await api.shopQc('job-1', 'before_print', { uri: 'file:///p.jpg', name: 'p.jpg', type: 'image/jpeg' });
  assert.ok(seen[0]!.body instanceof FormData);
  assert.equal(seen[0]!.headers['content-type'], undefined);
});

test('an offline phone answers in plain words', async () => {
  const api = createPortalApi('https://x.test', 1, tokens, async () => { throw new Error('down'); });
  const r = await api.profile();
  assert.deepEqual(r.ok, false);
});

test('investor links, money and the shop profile fields read as the site does', () => {
  const t = 'a'.repeat(43);
  assert.equal(investorLinkToken(`https://zillions.ink/investor/in/${t}`), t);
  assert.equal(investorLinkToken(`/investor/in/${t}`), t);
  assert.equal(investorLinkToken('https://evil.test/investor/in/' + t), null);
  assert.equal(toCents('$12.50'), 1250); assert.equal(toCents('12.505'), null); assert.equal(dollars(1250), '12.50');
  const f = profileFields({ contact_name: 'A', phone: '', line1: '1 Main', line2: '', city: 'X', province: 'ON', postal_code: 'M1M1M1', capacity_per_day: '100', turnaround_days: '', service_provinces: '',
    methods: { dtf: { on: true, rate: '2.00', extra: '', setup: '' }, dtg: { on: false, rate: '', extra: '', setup: '' } } });
  assert.equal(f.cap_dtf, true); assert.equal(f.cap_dtg, undefined); assert.equal(f.rate_dtf, '2.00');
});
