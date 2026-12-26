import 'server-only';
import { storeOnce, uploadKey, type Rpc } from '@almash/kit/uploads/server';
import type { AppFunction } from '@/lib/db/types';
import { callNamed, type Arg } from './db';
import { allowed, currentCustomer } from './session';
import { roomForFiles, saveDesign } from './storage';

const BIG = 5 * 1024 * 1024;
const rpc: Rpc = <T,>(fn: string, args: Record<string, unknown>) => callNamed<T>(fn as AppFunction, args as Record<string, Arg>);
class Refusal extends Error { constructor(readonly answer: { ok: false; message: string; status: number }) { super('refused'); } }

/** Runs a save once for the key the device sent with it (kit uploads): a retry after a lost answer gets the first answer back.
 *  A refusal stores nothing, so the same key may try again. `owner` is the signed-in account, never something the request says. */
export async function once<T extends { ok: true }>(owner: string, place: string, key: string | null, store: () => Promise<T | { ok: false; message: string; status: number }>): Promise<T | { ok: false; message: string; status: number }> {
  try {
    const r = await storeOnce(rpc, { owner, place, key }, async () => { const a = await store(); if (!a.ok) throw new Refusal(a as { ok: false; message: string; status: number }); return a as T & Record<string, unknown>; });
    return r.ok ? r.answer : { ok: false, message: 'This is still being saved. Try again in a moment.', status: 503 };
  } catch (e) { if (e instanceof Refusal) return e.answer; throw e; }
}

export type UploadAnswer = { status: number; body: Record<string, unknown> };
/** Artwork or a proof render from a multipart request: the type is read from the bytes, the key is built by the server,
 *  the size is capped. The site's /api/upload and the app's /shop/upload both call this. */
export async function saveUpload(req: Request): Promise<UploadAnswer> {
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > 52 * 1024 * 1024) return { status: 413, body: { ok: false, message: 'The file is larger than 50 MB.' } };
  // one visitor cannot fill the disk: 600 files a day, 40 of them large, and nothing is taken when the server runs low on space
  if (!(await allowed('upload_day', 600, '1 day')) || (len > BIG && !(await allowed('upload_big', 40, '1 day')))) return { status: 429, body: { ok: false, message: 'That is a lot of files for one day. Email the rest to us and we add them to your order.' } };
  if (!(await roomForFiles())) return { status: 503, body: { ok: false, message: 'We cannot take files right now. Your design is still here: try again in an hour.' } };
  let form: FormData;
  try { form = await req.formData(); } catch { return { status: 400, body: { ok: false, message: 'The file could not be read.' } }; }
  const file = form.get('file');
  if (!(file instanceof File)) return { status: 400, body: { ok: false, message: 'Choose a file to upload.' } };
  const kind = form.get('kind') === 'render' ? 'renders' : 'designs';
  // a visitor has no account: the key itself, made at random on their device, is what a retry proves
  const owner = (await currentCustomer().catch(() => null))?.id ?? 'visitor';
  // the editors send a design without a key, while it goes in the cart; a file for an order that exists carries one
  const key = uploadKey(req.headers);
  const r = await once(owner, kind, key, async () => {
    const s = await saveDesign(new Uint8Array(await file.arrayBuffer()), kind, key === null);
    return s.ok ? { ok: true as const, key: s.key, url: `/files/${s.key}`, previewable: s.kind.ext === 'png' || s.kind.ext === 'jpg' } : { ok: false as const, message: s.message, status: 400 };
  });
  return r.ok ? { status: 200, body: r } : { status: r.status, body: { ok: false, message: r.message } };
}
