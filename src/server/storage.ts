import 'server-only';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { s3Store, safeKey, type Store } from '@almash/kit/storage';
import { storageKey } from '@almash/kit/security';
import { env } from './env';

// Private file storage for customer artwork and canvas renders. Production: the server's S3-compatible storage (kit
// storage). Without STORAGE_* set (local and tests): a folder on disk. Files are never public: they are served through
// /files after a permission check.
class DiskStore implements Store {
  constructor(private readonly root: string) {}
  async put(key: string, body: Uint8Array, contentType: string) {
    const p = join(this.root, safeKey(key));
    await mkdir(dirname(p), { recursive: true });
    await writeFile(p, body); await writeFile(p + '.type', contentType);
  }
  async get(key: string) {
    try { const p = join(this.root, safeKey(key)); return { body: new Uint8Array(await readFile(p)), contentType: (await readFile(p + '.type', 'utf8')).trim() }; } catch { return null; }
  }
  async delete() { /* local files are throwaway */ }
}

let store: Store | null = null;
export function files(): Store {
  if (store) return store;
  const s = env.storage;
  if (s.endpoint && s.bucket && s.accessKeyId && s.secretAccessKey) store = s3Store({ endpoint: s.endpoint, bucket: s.bucket, accessKeyId: s.accessKeyId, secretAccessKey: s.secretAccessKey, region: s.region });
  else if (env.isProduction) throw new Error('storage is not configured');
  else store = new DiskStore(process.env.LOCAL_FILES_DIR ?? join(process.cwd(), '.data', 'files'));
  return store;
}

export const MAX_DESIGN_BYTES = 50 * 1024 * 1024;
export type DesignKind = { ext: string; contentType: string };

/** What the bytes are, read from the bytes (never from the file name). Artwork formats the shop accepts:
 *  PNG, JPEG, PDF (and Illustrator files, which are PDF inside), EPS, PSD, SVG. */
export function sniffDesign(b: Uint8Array): DesignKind | null {
  const head = Buffer.from(b.subarray(0, 512)).toString('latin1');
  if (b[0] === 0x89 && head.startsWith('\x89PNG')) return { ext: 'png', contentType: 'image/png' };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', contentType: 'image/jpeg' };
  if (head.startsWith('%PDF-')) return { ext: 'pdf', contentType: 'application/pdf' };
  if (head.startsWith('%!PS') || (b[0] === 0xc5 && b[1] === 0xd0 && b[2] === 0xd3 && b[3] === 0xc6)) return { ext: 'eps', contentType: 'application/postscript' };
  if (head.startsWith('8BPS')) return { ext: 'psd', contentType: 'image/vnd.adobe.photoshop' };
  if (/^\s*(<\?xml[^>]*>\s*)?(<!--[\s\S]*?-->\s*)?(<!DOCTYPE svg[^>]*>\s*)?<svg[\s>]/i.test(head)) return { ext: 'svg', contentType: 'image/svg+xml' };
  return null;
}

export async function saveDesign(bytes: Uint8Array, prefix: 'designs' | 'renders'): Promise<{ ok: true; key: string; kind: DesignKind } | { ok: false; message: string }> {
  if (bytes.length === 0) return { ok: false, message: 'The file is empty.' };
  if (bytes.length > MAX_DESIGN_BYTES) return { ok: false, message: 'The file is larger than 50 MB.' };
  const kind = sniffDesign(bytes);
  if (!kind || (prefix === 'renders' && kind.ext !== 'png')) return { ok: false, message: 'Upload a PNG, JPEG, PDF, AI, EPS, PSD or SVG file.' };
  const key = storageKey(prefix, kind.ext);
  await files().put(key, bytes, kind.contentType);
  return { ok: true, key, kind };
}

export const isOwnKey = (k: unknown): k is string => typeof k === 'string' && /^(designs|renders)\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.(png|jpg|pdf|eps|psd|svg)$/.test(k);
