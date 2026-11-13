import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

// The break-glass admin password (hub spec 6.6): scrypt with a random salt, stored as scrypt$<salt>$<hash>. Used by the
// sign-in route and by scripts/break-glass.mjs, which is the only way to set it (as the database owner, on the server).
const N = 32768, R = 8, P = 1, LEN = 64, MAXMEM = 96 * 1024 * 1024;
export const MIN_PASSWORD = 16;

export function hashPassword(password: string, salt: Buffer = randomBytes(16)): string {
  if (password.length < MIN_PASSWORD) throw new Error(`The password needs at least ${MIN_PASSWORD} characters.`);
  return `scrypt$${salt.toString('base64url')}$${scryptSync(password, salt, LEN, { N, r: R, p: P, maxmem: MAXMEM }).toString('base64url')}`;
}

export function verifyPassword(password: string, stored: string | null | undefined): boolean {
  const m = /^scrypt\$([A-Za-z0-9_-]{16,})\$([A-Za-z0-9_-]{40,})$/.exec(stored ?? '');
  // an unknown hash still costs one scrypt, so a wrong format answers as slowly as a wrong password
  const salt = m ? Buffer.from(m[1]!, 'base64url') : Buffer.alloc(16);
  const want = m ? Buffer.from(m[2]!, 'base64url') : Buffer.alloc(LEN);
  const got = scryptSync(password.slice(0, 1024), salt, want.length || LEN, { N, r: R, p: P, maxmem: MAXMEM });
  return !!m && got.length === want.length && timingSafeEqual(got, want);
}
