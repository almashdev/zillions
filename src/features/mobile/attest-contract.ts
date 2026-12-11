// Device attestation for the app's signed-out forms, as a pure module (no server or database import). The server
// (src/server/attest.ts) and the app share these words and shapes. The checks themselves are the kit's
// (@almash/kit/attest): this file only reads settings and requests.
import type { Proof } from '@almash/kit/attest';

/** off: no check. log: record the verdict, never block. enforce: refuse a request that is not proven. */
export const ATTEST_MODES = ['off', 'log', 'enforce'] as const;
export type AttestMode = (typeof ATTEST_MODES)[number];

export interface AttestSettings { mode: AttestMode; ios_app_id: string; android_package: string; android_certs: string[]; allow_development: boolean }

/** The `attest` setting. A missing or odd mode becomes `log`: a bad value never turns the check into a block. */
export function readAttestSettings(v: unknown): AttestSettings {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const str = (x: unknown) => (typeof x === 'string' ? x.trim().slice(0, 200) : '');
  return {
    mode: ATTEST_MODES.find((m) => m === o.mode) ?? 'log',
    ios_app_id: str(o.ios_app_id),
    android_package: str(o.android_package),
    android_certs: Array.isArray(o.android_certs) ? o.android_certs.filter((c): c is string => typeof c === 'string' && /^[A-Za-z0-9_-]{20,100}$/.test(c)) : [],
    allow_development: o.allow_development === true
  };
}

export const ATTEST_REFUSED = 'We could not confirm that this request came from the Zillions app on your phone. Update the app and try again.';
export const ATTEST_FAILED_REGISTER = 'This phone could not be checked. Update the app and try again.';
export const ATTEST_NOT_READY = 'The app check is not ready yet. Try again in a minute.';

export const readPurpose = (s: string | null): 'register' | 'form' | null => (s === 'register' || s === 'form' ? s : null);

const tok = (x: unknown, max: number): x is string => typeof x === 'string' && x.length >= 1 && x.length <= max;

/** The x-attest header: a JSON Proof. Anything else is no proof. */
export function readProof(header: string | null): Proof | null {
  if (!header || header.length > 12000) return null;
  let o: Record<string, unknown>;
  try { o = JSON.parse(header) as Record<string, unknown>; } catch { return null; }
  if (!o || typeof o !== 'object' || !tok(o.challenge, 400)) return null;
  if (o.platform === 'ios' && tok(o.keyId, 200) && tok(o.assertion, 8000)) return { platform: 'ios', keyId: o.keyId, assertion: o.assertion, challenge: o.challenge };
  if (o.platform === 'android' && tok(o.token, 10000)) return { platform: 'android', token: o.token, challenge: o.challenge };
  return null;
}

export function readRegister(b: unknown): { ok: true; v: { keyId: string; attestation: string; challenge: string } } | { ok: false } {
  const o = (b && typeof b === 'object' ? b : {}) as Record<string, unknown>;
  return tok(o.keyId, 200) && tok(o.attestation, 12000) && tok(o.challenge, 400) ? { ok: true, v: { keyId: o.keyId, attestation: o.attestation, challenge: o.challenge } } : { ok: false };
}
