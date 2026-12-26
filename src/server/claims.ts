import 'server-only';
import { uploadKey } from '@almash/kit/uploads/server';
import { myOrders } from './my-orders';
import { call, dbMessage } from './db';
import { allowed } from './session';
import { files, MAX_PHOTO_BYTES, roomForFiles, savePhoto } from './storage';
import { once } from './uploads';

type Said = { ok: boolean; message: string; status: number };
type Photo = { key: string; content_type: string };
const ORDER = /^[A-Z]{1,4}-\d{1,12}$/;
const PLACE = 'claim-photo';
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

/** One photo of a report, sent while the customer still writes it (JPEG or PNG, read from the bytes). It is kept under the key the
 *  device made and answers with that key alone: the report names it, and only the same account can use it. */
export async function claimPhoto(me: string, req: Request, order?: string): Promise<Said & { id?: string }> {
  if (!(await allowed('claim_photo', 60))) return { ok: false, message: 'Too many tries. Wait a minute and try again.', status: 429 };
  if (Number(req.headers.get('content-length') ?? 0) > MAX_PHOTO_BYTES + 100_000) return { ok: false, message: 'The photo is larger than 15 MB.', status: 413 };
  // six photos a report: a day of 100 is far more than anybody needs, and nothing is taken when the server runs low on space
  if (!(await allowed('claim_photo_day', 100, '1 day'))) return { ok: false, message: 'That is a lot of photos for one day. Email the rest to us.', status: 429 };
  if (!(await roomForFiles())) return { ok: false, message: 'We cannot take photos right now. Try again in an hour.', status: 503 };
  const key = uploadKey(req.headers);
  if (!key) return { ok: false, message: 'The photo could not be read. Add it again.', status: 400 };
  let form: FormData;
  try { form = await req.formData(); } catch { return { ok: false, message: 'The photo could not be read.', status: 400 }; }
  const file = form.get('file'), number = order ?? String(form.get('order') ?? '');
  const mine = ORDER.test(number) ? (await myOrders<{ status: string }>(me, number))[0] : undefined;
  if (!mine || !['shipped', 'delivered'].includes(mine.status)) return { ok: false, message: 'A problem can be reported on your own order once it has shipped.', status: 403 };
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: 'Choose the photo first.', status: 400 };
  const r = await once(me, PLACE, key, async () => {
    const saved = await savePhoto(new Uint8Array(await file.arrayBuffer()), 'claims');
    return saved.ok ? { ok: true as const, key: saved.key, content_type: saved.contentType } : { ok: false as const, message: saved.message, status: 400 };
  });
  return r.ok ? { ok: true, message: 'Photo added.', status: 200, id: key } : r;
}

/** Every night: photos sent for a report that was never sent (a device keeps them 7 days, this waits 8) leave the storage. */
export async function dropUnusedClaimPhotos(): Promise<void> {
  const gone: string[] = [];
  for (const p of await call<Array<{ id: string; key: string }>>('claim_photos_unused')) {
    try { await files().delete(p.key); gone.push(p.id); } catch { /* the next night tries again */ }
  }
  if (gone.length) await call('claim_photos_dropped', gone);
}

/** A customer reports a problem with an order that has shipped, with up to 6 photos (JPEG or PNG): sent before it (claimPhoto) or, from an older app, with it. They are checked and stored by
 *  the server (the site's /api/account/claim and the app's API both). The database checks the order is theirs, the time
 *  limit, one open report, and a photo when the kind needs one. `status` is the HTTP status the site route answers with. */
export async function submitClaim(me: string, req: Request, order?: string): Promise<Said> {
  if (!(await allowed('claim_submit', 5))) return { ok: false, message: 'Too many tries. Wait a minute and try again.', status: 429 };
  if (Number(req.headers.get('content-length') ?? 0) > 6 * MAX_PHOTO_BYTES + 200_000) return { ok: false, message: 'The photos are too large together. Send up to 6 photos of 15 MB each.', status: 413 };
  let form: FormData;
  try { form = await req.formData(); } catch { return { ok: false, message: 'The report could not be read.', status: 400 }; }
  const number = order ?? String(form.get('order') ?? '');
  if (!ORDER.test(number)) return { ok: false, message: 'That order is not in your account.', status: 400 };
  const files = form.getAll('photos').filter((f): f is File => f instanceof File && f.size > 0);
  const ids = [...new Set(form.getAll('photo_id').filter((v): v is string => typeof v === 'string' && ID.test(v)))];
  if (files.length + ids.length > 6) return { ok: false, message: 'Add up to 6 photos.', status: 400 };
  const photos: Photo[] = ids.length ? (await call<Photo[]>('upload_answers', me, PLACE, ids)).map((p) => ({ key: p.key, content_type: p.content_type })) : [];
  if (photos.length !== ids.length) return { ok: false, message: 'A photo is no longer here. Add the photos again.', status: 400 };
  for (const f of files) {
    const saved = await savePhoto(new Uint8Array(await f.arrayBuffer()), 'claims');
    if (!saved.ok) return { ok: false, message: `${f.name.slice(0, 60)}: ${saved.message}`, status: 400 };
    photos.push({ key: saved.key, content_type: saved.contentType });
  }
  const sizes: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (/^size_[A-Za-z0-9 /-]{1,8}$/.test(k) && typeof v === 'string' && v.trim()) sizes[k.slice(5)] = v.trim().slice(0, 5);
  return once(me, 'claim', uploadKey(req.headers), async () => {
    try {
      const r = await call<{ number: string }>('customer_claim_submit', me, number, { kind: String(form.get('kind') ?? ''), note: String(form.get('note') ?? '').slice(0, 2000), sizes, photos });
      return { ok: true as const, message: `Thanks. Report ${r.number} is with our team and we reply within one business day.`, status: 200 };
    } catch (e) { return { ok: false as const, message: dbMessage(e), status: (e as { code?: string })?.code === '42501' ? 403 : 400 }; }
  });
}
