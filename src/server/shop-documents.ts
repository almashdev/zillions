import 'server-only';
import { createHash } from 'node:crypto';
import { storageKey } from '@almash/kit/security';
import type { ShopDocument } from '@/features/shop/documents';
import { call, dbMessage } from './db';
import { allowed } from './session';
import type { CoreResult } from './shop-core';
import { files, roomForFiles, serveStored, sniffDesign } from './storage';

// The documents of a print shop (0235), once for the site and the app: the size and what the file is are read from its bytes, the key is
// made here, and the database decides who may send and see one. A file is served only after that check, each time; it has no address of its own.
export const MAX_SHOP_DOCUMENT_BYTES = 20 * 1024 * 1024;
export interface ShopDocuments { name: string; owner: boolean; items: ShopDocument[] }
export const shopDocuments = (me: string) => call<ShopDocuments | null>('shop_documents_mine', me);

export async function shopDocumentAdd(me: string, p: { kind: string; title: string; expires_on: string }, filename: string, bytes: Uint8Array): Promise<CoreResult> {
  if (!(await allowed('shop_document', 15))) return { ok: false, message: 'Too many tries. Wait a minute and try again.' };
  if (bytes.length === 0) return { ok: false, message: 'Choose a PDF, PNG or JPEG file first.' };
  if (bytes.length > MAX_SHOP_DOCUMENT_BYTES) return { ok: false, message: 'The file is larger than 20 MB.' };
  const kind = sniffDesign(bytes);
  if (!kind || !['pdf', 'png', 'jpg'].includes(kind.ext)) return { ok: false, message: 'Send a PDF, PNG or JPEG file.' };
  const key = storageKey('shop-documents', kind.ext);
  try {
    await call('shop_document_may', me, p);   // refused before anything is stored
    if (!(await roomForFiles())) return { ok: false, message: 'We cannot take files right now. Email it to us instead.' };
    await files().put(key, bytes, kind.contentType);
    await call('shop_document_add', me, { ...p, key, content_type: kind.contentType, bytes: bytes.length, sha256: createHash('sha256').update(bytes).digest('hex'), filename: filename.replace(/[^\w.() -]+/g, '-').slice(-120) || `document.${kind.ext}` });
  } catch (e) { await files().delete(key).catch(() => {}); return { ok: false, message: dbMessage(e) }; }
  return { ok: true, message: 'Sent. We check it and email you.' };
}
export async function shopDocumentFile(me: string, id: string): Promise<Response> {
  if (!/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  return serveStored(await call<{ storage_key: string; content_type: string; filename: string | null } | null>('shop_document_file', me, id));
}
