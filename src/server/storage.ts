import 'server-only';
import { constants } from 'node:fs';
import { access, mkdir, readdir, readFile, rm, statfs, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { s3Store, safeKey, type Store } from '@almash/kit/storage';
import { storageKey } from '@almash/kit/security';
import { call } from './db';
import { env } from './env';

// Private file storage for customer artwork and canvas renders. S3-compatible storage (kit storage) when STORAGE_*
// is set, else the folder LOCAL_FILES_DIR (on the server a folder outside the container, backed up every night). With
// neither, production refuses: a folder inside the container is lost with the next release. Files are never public: they are served through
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
  async delete(key: string) { const p = join(this.root, safeKey(key)); await rm(p, { force: true }); await rm(p + '.type', { force: true }); }
  /** The artwork and previews in the folder. */
  async *artwork(): AsyncGenerator<string> {
    for (const prefix of ['designs', 'renders']) for (const f of await readdir(join(this.root, prefix), { recursive: true }).catch(() => [] as string[])) {
      const key = `${prefix}/${f}`;
      if (isOwnKey(key)) yield key;
    }
  }
}

let store: Store | null = null;
export function files(): Store {
  if (store) return store;
  const s = env.storage;
  if (s.endpoint && s.bucket && s.accessKeyId && s.secretAccessKey) store = s3Store({ endpoint: s.endpoint, bucket: s.bucket, accessKeyId: s.accessKeyId, secretAccessKey: s.secretAccessKey, region: s.region });
  else if (process.env.LOCAL_FILES_DIR) store = new DiskStore(process.env.LOCAL_FILES_DIR);
  else if (env.isProduction) throw new Error('storage is not configured');
  else store = new DiskStore(join(process.cwd(), '.data', 'files'));
  return store;
}

/** Whether a customer's file can be kept now: /api/health says no, so a release without its folder never goes live. */
export async function filesReady(): Promise<boolean> {
  try {
    files();
    const dir = process.env.LOCAL_FILES_DIR;
    if (dir && store instanceof DiskStore) { await mkdir(dir, { recursive: true }); await access(dir, constants.W_OK); }
    return true;
  } catch { return false; }
}

/** False when the server's folder has less than 5 GB left: the shop itself needs the rest. */
export async function roomForFiles(): Promise<boolean> {
  if (!env.isProduction || !(files() instanceof DiskStore)) return true;
  const d = await statfs(process.env.LOCAL_FILES_DIR!).catch(() => null);
  return !d || d.bavail * d.bsize > 5 * 1024 ** 3;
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

/** `inCart`: it was sent while a design went in a cart. */
export async function saveDesign(bytes: Uint8Array, prefix: 'designs' | 'renders', inCart: boolean): Promise<{ ok: true; key: string; kind: DesignKind } | { ok: false; message: string }> {
  if (bytes.length === 0) return { ok: false, message: 'The file is empty.' };
  if (bytes.length > MAX_DESIGN_BYTES) return { ok: false, message: 'The file is larger than 50 MB.' };
  const kind = sniffDesign(bytes);
  if (!kind || (prefix === 'renders' && kind.ext !== 'png')) return { ok: false, message: 'Upload a PNG, JPEG, PDF, AI, EPS, PSD or SVG file.' };
  // the same file sent again keeps its key: one design is then known as one, also in its price (0205)
  const sha = createHash('sha256').update(bytes).digest('hex'), same = await call<string | null>('file_same', sha, prefix, inCart);
  if (same) return { ok: true, key: same, kind };
  const key = storageKey(prefix, kind.ext);
  await files().put(key, bytes, kind.contentType);
  await call('file_kept', key, inCart, null);
  await call('file_sha', key, sha);
  return { ok: true, key, kind };
}

/** Every night: artwork and previews that nothing uses leave the storage, 8 days after they came or 60 days after a cart with them was last seen (0158).
 *  The folder is walked first, so files from before the list (a cart may hold them: 60 days from now) and ones whose deletion failed are on it. Answers how many left. */
export async function dropUnusedFiles(): Promise<number> {
  const s = files();
  if (s instanceof DiskStore) for await (const key of s.artwork()) await call('file_kept', key, true, null);
  let gone = 0;
  for (const key of await call<string[]>('files_unused')) if (await call<boolean>('file_drop', key)) { await s.delete(key).then(() => { gone++; }, () => {}); }
  return gone;
}

/** A proof file: PNG, JPEG or PDF only (what a customer can look at in a browser), read from the bytes. */
export async function saveProof(bytes: Uint8Array): Promise<{ ok: true; key: string; kind: DesignKind; sha256: string } | { ok: false; message: string }> {
  if (bytes.length === 0) return { ok: false, message: 'The file is empty.' };
  if (bytes.length > MAX_PROOF_BYTES) return { ok: false, message: 'The proof is larger than 25 MB.' };
  const kind = sniffDesign(bytes);
  if (!kind || !['png', 'jpg', 'pdf'].includes(kind.ext)) return { ok: false, message: 'Upload the proof as a PNG, JPEG or PDF file.' };
  const key = storageKey('proofs', kind.ext);
  await files().put(key, bytes, kind.contentType);
  return { ok: true, key, kind, sha256: createHash('sha256').update(bytes).digest('hex') };
}
export const MAX_PROOF_BYTES = 25 * 1024 * 1024;

/** A photo (quality check or a customer's problem report): PNG or JPEG only, 15 MB at most, read from the bytes. */
export const MAX_PHOTO_BYTES = 15 * 1024 * 1024;
export async function savePhoto(bytes: Uint8Array, prefix: 'qc' | 'claims'): Promise<{ ok: true; key: string; contentType: string } | { ok: false; message: string }> {
  if (bytes.length === 0) return { ok: false, message: 'The photo is empty.' };
  if (bytes.length > MAX_PHOTO_BYTES) return { ok: false, message: 'The photo is larger than 15 MB.' };
  const kind = sniffDesign(bytes);
  if (!kind || !['png', 'jpg'].includes(kind.ext)) return { ok: false, message: 'Add the photo as a JPEG or PNG.' };
  const key = storageKey(prefix, kind.ext);
  await files().put(key, bytes, kind.contentType);
  return { ok: true, key, contentType: kind.contentType };
}

/** A stored document as a response: images inline, PDF inline in a sandbox, nothing ever runs in the site's origin. */
export async function serveStored(f: { storage_key: string; content_type: string; filename: string | null } | null, download = false): Promise<Response> {
  if (!f) return new Response('Not found', { status: 404 });
  const got = await files().get(f.storage_key);
  if (!got) return new Response('Not found', { status: 404 });
  const safe = ['image/png', 'image/jpeg', 'application/pdf'].includes(f.content_type) ? f.content_type : 'application/octet-stream';
  const name = (f.filename ?? 'document').replace(/[^A-Za-z0-9._-]+/g, '-').slice(0, 80) || 'document';
  return new Response(Buffer.from(got.body), { headers: {
    'content-type': safe, 'content-disposition': `${download || safe === 'application/octet-stream' ? 'attachment' : 'inline'}; filename="${name}"`,
    'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox", 'x-robots-tag': 'noindex' } });
}

export const isOwnKey = (k: unknown): k is string => typeof k === 'string' && /^(designs|renders)\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.(png|jpg|pdf|eps|psd|svg)$/.test(k);

/** A customer's artwork file or mock-up by its own key. Raster previews show inline on the site; everything else is a download under a sandboxing policy. */
export async function ownFile(key: string): Promise<Response> {
  if (!isOwnKey(key)) return new Response('Not found', { status: 404 });
  const f = await files().get(key);
  if (!f) return new Response('Not found', { status: 404 });
  const inline = (f.contentType === 'image/png' || f.contentType === 'image/jpeg');
  return new Response(Buffer.from(f.body), { headers: {
    'content-type': inline ? f.contentType : 'application/octet-stream', 'content-disposition': inline ? 'inline' : `attachment; filename="artwork.${key.split('.').pop()}"`,
    'cache-control': 'private, max-age=3600', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" } });
}
