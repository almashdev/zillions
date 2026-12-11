import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createHash, generateKeyPairSync, sign } from 'node:crypto';
import { clientDataFor, makeChallenge } from '@almash/kit/attest';
import { readAttestSettings, readProof } from '@/features/mobile/attest-contract';

// Device attestation of the Careers apply form in its three modes, with the kit's own checks (no copy of them here) and a
// fake iPhone: a P-256 key whose assertions are made the way App Attest makes them. The database is an in-memory copy of
// the functions of migration 0080 (db/tests/46_attest.sql tests the real ones).
const SECRET = 's'.repeat(40);
const APP = 'TEAM123456.ink.zillions.app';
let setting: Record<string, unknown> = {};
const keys = new Map<string, { public_key_pem: string; counter: number }>();
const seen = new Set<string>();
const counts = new Map<string, number>();
vi.mock('@/server/db', () => ({
  call: vi.fn(async (fn: string, ...a: unknown[]) => {
    if (fn === 'attest_key_get') return keys.get(a[0] as string) ?? null;
    if (fn === 'attest_key_put') { if (!keys.has(a[0] as string)) keys.set(a[0] as string, { public_key_pem: a[1] as string, counter: Number(a[2]) }); return null; }
    if (fn === 'attest_key_counter') { const k = keys.get(a[0] as string); if (!k || k.counter >= Number(a[1])) throw new Error('The device counter did not rise.'); k.counter = Number(a[1]); return null; }
    if (fn === 'attest_first_use') { if (seen.has(a[0] as string)) return false; seen.add(a[0] as string); return true; }
    if (fn === 'attest_count') { const k = `${a[0]}/${a[1]}`; counts.set(k, (counts.get(k) ?? 0) + 1); return null; }
    throw new Error(`unexpected ${fn}`);
  })
}));
vi.mock('@/server/settings', () => ({ setting: vi.fn(async () => setting) }));
vi.mock('@/server/env', () => ({ env: { attestSecret: SECRET, appleAppAttestRootPem: '', playIntegritySa: undefined } }));
const hub = vi.fn();
vi.mock('@/server/session', () => ({ allowed: vi.fn(async () => true), hubCall: (...a: unknown[]) => hub(...a) }));
vi.mock('@/server/email', () => ({ queueEmail: vi.fn(async () => undefined) }));
vi.mock('@/server/careers', () => ({ openRoles: vi.fn(async () => ({ roles: [{ id: 'press-crew', title: 'Press Crew', applicantCountries: [] }], allRolesUrl: 'x', reachable: true })) }));

const sha = (b: Uint8Array | string) => createHash('sha256').update(b).digest();
const enc = (major: number, n: number): Buffer => (n < 24 ? Buffer.from([(major << 5) | n]) : n < 256 ? Buffer.from([(major << 5) | 24, n]) : Buffer.from([(major << 5) | 25, n >> 8, n & 255]));
const bytes = (b: Uint8Array) => Buffer.concat([enc(2, b.length), b]);
const text = (s: string) => Buffer.concat([enc(3, Buffer.byteLength(s)), Buffer.from(s)]);
const map = (...kv: [string, Buffer][]) => Buffer.concat([enc(5, kv.length), ...kv.flatMap(([k, v]) => [text(k), v])]);
function phone() {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'prime256v1' });
  const point = (publicKey.export({ type: 'spki', format: 'der' }) as Buffer).subarray(-65);
  const keyId = sha(point).toString('base64');
  keys.set(keyId, { public_key_pem: publicKey.export({ type: 'spki', format: 'pem' }) as string, counter: 0 });
  let counter = 0;
  return {
    keyId,
    /** The x-attest header for `body`, with a fresh challenge. */
    proof: (body: string, o: { signed?: string; challenge?: string } = {}) => {
      const challenge = o.challenge ?? makeChallenge(SECRET, 'form');
      counter += 1;
      const auth = Buffer.concat([sha(APP), Buffer.from([0x40]), Buffer.from([counter >>> 24, counter >>> 16, counter >>> 8, counter].map((x) => x & 255))]);
      const sig = sign('sha256', sha(Buffer.concat([auth, sha(clientDataFor(challenge, o.signed ?? body))])), privateKey);
      return JSON.stringify({ platform: 'ios', keyId, challenge, assertion: map(['signature', bytes(sig)], ['authenticatorData', bytes(auth)]).toString('base64') });
    }
  };
}

const good = { role: 'press-crew', name: 'Sam Doe', email: 'sam@example.test', phone: '', country: 'CA', experience: 'Two years on a print crew.', about: '' };
const post = (body: string, attest?: string) => new Request('https://zillions.test/api/m/v1/careers/apply', { method: 'POST', body, headers: attest ? { 'x-attest': attest } : {} });
const run = async (body: string, attest?: string) => { const { careersApply } = await import('@/server/mobile/careers'); const r = await careersApply(post(body, attest)); return { status: r.status, j: (await r.json()) as { ok: boolean; error?: string } }; };
const withMode = (mode: string) => { setting = { mode, ios_app_id: APP, android_package: 'ink.zillions.app', android_certs: [], allow_development: false }; };
beforeEach(() => { keys.clear(); seen.clear(); counts.clear(); hub.mockReset(); hub.mockResolvedValue({ status: 200, message: null, body: { data: { duplicate: false } } }); vi.spyOn(console, 'log').mockImplementation(() => undefined); });
const BODY = JSON.stringify(good);

describe('attest settings and header', () => {
  test('an odd or missing mode is log, never a block', () => {
    expect(readAttestSettings(null).mode).toBe('log');
    expect(readAttestSettings({ mode: 'ENFORCE' }).mode).toBe('log');
    expect(readAttestSettings({ mode: 'enforce', android_certs: ['x', 'A'.repeat(43), 5] }).android_certs).toEqual(['A'.repeat(43)]);
  });
  test('the header must be a whole proof', () => {
    expect(readProof(null)).toBeNull();
    expect(readProof('not json')).toBeNull();
    expect(readProof(JSON.stringify({ platform: 'ios', keyId: 'k', challenge: 'c' }))).toBeNull();
    expect(readProof(JSON.stringify({ platform: 'android', token: 't', challenge: 'c' }))).toEqual({ platform: 'android', token: 't', challenge: 'c' });
  });
});

describe('careers apply: off', () => {
  test('no check, no count', async () => {
    withMode('off');
    expect((await run(BODY)).status).toBe(200);
    expect(counts.size).toBe(0);
  });
});

describe('careers apply: log (the default)', () => {
  beforeEach(() => withMode('log'));
  test('a request with no proof goes through and is counted as missing', async () => {
    expect((await run(BODY)).status).toBe(200);
    expect(hub).toHaveBeenCalledTimes(1);
    expect(counts.get('none/missing')).toBe(1);
  });
  test('a good proof goes through and is counted ok', async () => {
    const p = phone();
    expect((await run(BODY, p.proof(BODY))).status).toBe(200);
    expect(counts.get('ios/ok')).toBe(1);
  });
  test('a bad proof goes through and its reason is counted', async () => {
    const p = phone();
    expect((await run(BODY, p.proof(BODY, { signed: '{"other":1}' }))).status).toBe(200);
    expect(counts.get('ios/signature')).toBe(1);
    expect(hub).toHaveBeenCalledTimes(1);
  });
  test('the log line has ids only: no name, email or body', async () => {
    const p = phone();
    await run(BODY, p.proof(BODY));
    const lines = (console.log as unknown as { mock: { calls: string[][] } }).mock.calls.map((c) => c.join(' ')).join('\n');
    expect(lines).toContain('[attest] careers_apply mode=log platform=ios outcome=ok');
    expect(lines).not.toMatch(/Sam|example\.test|press-crew/);
  });
});

describe('careers apply: enforce', () => {
  beforeEach(() => withMode('enforce'));
  test('no proof is refused in plain words and nothing reaches the hub', async () => {
    const r = await run(BODY);
    expect(r.status).toBe(403);
    expect(r.j.error).toContain('came from the Zillions app');
    expect(hub).not.toHaveBeenCalled();
    expect(counts.get('none/missing')).toBe(1);
  });
  test('a good proof goes through', async () => {
    const p = phone();
    expect((await run(BODY, p.proof(BODY))).status).toBe(200);
    expect(hub).toHaveBeenCalledTimes(1);
  });
  test('the same proof cannot be used twice, and a proof for another body fails', async () => {
    const p = phone();
    const h = p.proof(BODY);
    expect((await run(BODY, h)).status).toBe(200);
    expect((await run(BODY, h)).status).toBe(403);
    expect((await run(BODY, p.proof(BODY, { signed: '{"x":1}' }))).status).toBe(403);
    expect(counts.get('ios/challenge')).toBe(1);
    expect(counts.get('ios/signature')).toBe(1);
    expect(hub).toHaveBeenCalledTimes(1);
  });
  test('a key that was never registered, and an Android proof with no Play account set up, are refused', async () => {
    const p = phone();
    keys.clear();
    expect((await run(BODY, p.proof(BODY))).status).toBe(403);
    expect(counts.get('ios/unknown_key')).toBe(1);
    const android = JSON.stringify({ platform: 'android', token: 'tok', challenge: makeChallenge(SECRET, 'form') });
    expect((await run(BODY, android)).status).toBe(403);
    expect(counts.get('android/not_set_up')).toBe(1);
  });
});

describe('challenge and register', () => {
  test('a challenge is for one purpose and one use', async () => {
    withMode('log');
    const { attestChallenge, attestRegister } = await import('@/server/attest');
    const c = await attestChallenge('register');
    expect(c).toMatch(/\.register\./);
    expect(await attestRegister({ keyId: 'k'.repeat(44), attestation: 'AAAA', challenge: c! })).toEqual({ ok: false, code: 'cbor' });
    expect(await attestRegister({ keyId: 'k'.repeat(44), attestation: 'AAAA', challenge: c! })).toEqual({ ok: false, code: 'challenge' });
    expect(await attestRegister({ keyId: 'k'.repeat(44), attestation: 'AAAA', challenge: (await attestChallenge('form'))! })).toEqual({ ok: false, code: 'challenge' });
  });
});
