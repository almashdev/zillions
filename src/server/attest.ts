import 'server-only';
import { checkRequest, makeChallenge, register, type Config, type KeyStore } from '@almash/kit/attest';
import { call } from './db';
import { env } from './env';
import { setting } from './settings';
import { readAttestSettings, readProof, type AttestSettings } from '@/features/mobile/attest-contract';

// Device attestation (App Attest on iOS, Play Integrity on Android) for the app's signed-out forms. The checks are the
// kit's (@almash/kit/attest); this file keeps the keys and used challenges in the database (migration 0080), reads the
// `attest` setting and decides what a verdict means in each mode. Only ids and counts are logged.

/** The kit's KeyStore on the database functions of migration 0080. */
export const keyStore: KeyStore = {
  async get(keyId) {
    const r = await call<{ public_key_pem: string; counter: number } | null>('attest_key_get', keyId);
    return r ? { publicKeyPem: r.public_key_pem, counter: Number(r.counter) } : null;
  },
  async put(keyId, v) { await call('attest_key_put', keyId, v.publicKeyPem, v.counter); },
  async setCounter(keyId, counter) { await call('attest_key_counter', keyId, counter); },
  firstUse: (id) => call<boolean>('attest_first_use', id)
};

/** The setting; an unreadable one is `log`, which never blocks. */
async function attestSettings(): Promise<AttestSettings> {
  try { return readAttestSettings(await setting('attest')); } catch { return readAttestSettings(null); }
}

function playAccount(): Config['serviceAccount'] {
  try {
    const sa = env.playIntegritySa ? (JSON.parse(env.playIntegritySa) as { client_email?: unknown; private_key?: unknown }) : null;
    return sa && typeof sa.client_email === 'string' && typeof sa.private_key === 'string' ? { client_email: sa.client_email, private_key: sa.private_key } : undefined;
  } catch { return undefined; }
}

/** The kit's config, or null while the challenge secret is not set. Android is not set up while the service account is missing (the kit answers not_set_up). */
export function attestConfig(s: AttestSettings): Config | null {
  if (!env.attestSecret || env.attestSecret.length < 32) return null;
  return { secret: env.attestSecret, iosAppId: s.ios_app_id, appleRootPem: env.appleAppAttestRootPem, allowDevelopment: s.allow_development,
    androidPackage: s.android_package, androidCerts: s.android_certs, serviceAccount: playAccount(), store: keyStore };
}

/** GET /attest/challenge: null while the secret is not set. */
export async function attestChallenge(purpose: 'register' | 'form'): Promise<string | null> {
  const cfg = attestConfig(await attestSettings());
  return cfg ? makeChallenge(cfg.secret, purpose) : null;
}

/** POST /attest/register: iOS, once per install. */
export async function attestRegister(p: { keyId: string; attestation: string; challenge: string }): Promise<{ ok: boolean; code?: string }> {
  const cfg = attestConfig(await attestSettings());
  if (!cfg) return { ok: false, code: 'not_set_up' };
  const r = await register(cfg, p);
  console.log(`[attest] register outcome=${r.ok ? 'ok' : r.code}`);
  return r;
}

const word = (s: string) => s.replace(/[^a-z_]/g, '_').slice(0, 40) || 'unknown';

/** The verdict for one form post. `raw` is the exact body string the app signed. In `log` mode it only records; in `enforce`
 *  a request without a valid proof is blocked. The count (platform and outcome per day) and the log line carry no personal data. */
export async function attestGate(req: Request, raw: string, form: string): Promise<{ allow: boolean; outcome: string }> {
  const s = await attestSettings();
  if (s.mode === 'off') return { allow: true, outcome: 'off' };
  const proof = readProof(req.headers.get('x-attest'));
  const cfg = attestConfig(s);
  let outcome: string;
  if (!proof) outcome = 'missing';
  else if (!cfg) outcome = 'not_set_up';
  else {
    try { const r = await checkRequest(cfg, proof, raw); outcome = r.ok ? 'ok' : word(r.code); }
    catch { outcome = 'error'; }
  }
  const platform = proof?.platform ?? 'none';
  await call('attest_count', platform, outcome).catch(() => undefined);
  console.log(`[attest] ${form} mode=${s.mode} platform=${platform} outcome=${outcome}`);
  return { allow: outcome === 'ok' || s.mode === 'log', outcome };
}
