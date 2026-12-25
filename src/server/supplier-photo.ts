import 'server-only';
import { call } from './db';
import { files } from './storage';

// A supplier's product photo on our own address (/media/<product>/<md5>): only an address stored for one of our products is
// ever fetched (app.product_photo), from the hosts below, with no redirect. The bytes say what it is, and the copy is kept in
// our file storage, so the supplier is asked once.
const HOSTS = new Set(['media.sanmarcanada.com', 'cdn.shopify.com']);
export const MAX_SUPPLIER_PHOTO = 6 * 1024 * 1024;
const RETRY_MS = 10 * 60_000;

export function photoType(b: Uint8Array): string | null {
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'image/png';
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'image/jpeg';
  if (Buffer.from(b.subarray(0, 4)).toString('latin1') === 'RIFF' && Buffer.from(b.subarray(8, 12)).toString('latin1') === 'WEBP') return 'image/webp';
  return null;
}

/** The photo's bytes, or null when the host, the size or the bytes are not right. Reading stops at the size limit. */
export async function fetchPhoto(address: string, f: typeof fetch = fetch): Promise<{ body: Uint8Array; contentType: string } | null> {
  const u = URL.canParse(address) ? new URL(address) : null;
  if (!u || u.protocol !== 'https:' || !HOSTS.has(u.hostname) || u.port || u.username) return null;
  const r = await f(u, { redirect: 'error', signal: AbortSignal.timeout(10_000), headers: { accept: 'image/jpeg,image/png,image/webp' } }).catch(() => null);
  if (!r?.ok || !r.body || Number(r.headers.get('content-length') ?? 0) > MAX_SUPPLIER_PHOTO) { await r?.body?.cancel().catch(() => {}); return null; }
  const parts: Uint8Array[] = []; let size = 0;
  try {
    for await (const p of r.body as unknown as AsyncIterable<Uint8Array>) { size += p.length; if (size > MAX_SUPPLIER_PHOTO) return null; parts.push(p); }
  } catch { return null; }
  const body = new Uint8Array(Buffer.concat(parts)), contentType = photoType(body);
  return contentType ? { body, contentType } : null;
}

const running = new Map<string, Promise<{ body: Uint8Array; contentType: string } | null>>();
const failed = new Map<string, number>();

export async function supplierPhoto(slug: string, hash: string): Promise<{ body: Uint8Array; contentType: string } | null> {
  if (!/^[a-z0-9][a-z0-9-]{0,119}$/.test(slug) || !/^[0-9a-f]{32}$/.test(hash)) return null;
  const address = await call<string | null>('product_photo', slug, hash);
  if (!address) return null;
  const key = `supplier/${hash.slice(0, 2)}/${hash}`;
  const kept = await files().get(key);
  if (kept) return kept;
  if ((failed.get(hash) ?? 0) > Date.now()) return null;
  const now = running.get(hash) ?? fetchPhoto(address).then(async (p) => {
    if (p) await files().put(key, p.body, p.contentType).catch(() => {}); // the photo still shows when the copy cannot be kept
    else { if (failed.size > 5000) failed.clear(); failed.set(hash, Date.now() + RETRY_MS); }
    return p;
  }).finally(() => running.delete(hash));
  running.set(hash, now);
  return now;
}
