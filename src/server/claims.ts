import 'server-only';
import { call, dbMessage } from './db';
import { allowed } from './session';
import { MAX_PHOTO_BYTES, savePhoto } from './storage';

/** A customer reports a problem with an order that has shipped, with up to 6 photos (JPEG or PNG) checked and stored by
 *  the server (the site's /api/account/claim and the app's API both). The database checks the order is theirs, the time
 *  limit, one open report, and a photo when the kind needs one. `status` is the HTTP status the site route answers with. */
export async function submitClaim(me: string, req: Request, order?: string): Promise<{ ok: boolean; message: string; status: number }> {
  if (!(await allowed('claim_submit', 5))) return { ok: false, message: 'Too many tries. Wait a minute and try again.', status: 429 };
  if (Number(req.headers.get('content-length') ?? 0) > 6 * MAX_PHOTO_BYTES + 200_000) return { ok: false, message: 'The photos are too large together. Send up to 6 photos of 15 MB each.', status: 413 };
  let form: FormData;
  try { form = await req.formData(); } catch { return { ok: false, message: 'The report could not be read.', status: 400 }; }
  const number = order ?? String(form.get('order') ?? '');
  if (!/^[A-Z]{1,4}-\d{1,12}$/.test(number)) return { ok: false, message: 'That order is not in your account.', status: 400 };
  const files = form.getAll('photos').filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > 6) return { ok: false, message: 'Add up to 6 photos.', status: 400 };
  const photos: Array<{ key: string; content_type: string }> = [];
  for (const f of files) {
    const saved = await savePhoto(new Uint8Array(await f.arrayBuffer()), 'claims');
    if (!saved.ok) return { ok: false, message: `${f.name.slice(0, 60)}: ${saved.message}`, status: 400 };
    photos.push({ key: saved.key, content_type: saved.contentType });
  }
  const sizes: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (/^size_[A-Za-z0-9 /-]{1,8}$/.test(k) && typeof v === 'string' && v.trim()) sizes[k.slice(5)] = v.trim().slice(0, 5);
  try {
    const r = await call<{ number: string }>('customer_claim_submit', me, number, { kind: String(form.get('kind') ?? ''), note: String(form.get('note') ?? '').slice(0, 2000), sizes, photos });
    return { ok: true, message: `Thanks. Report ${r.number} is with our team and we reply within one business day.`, status: 200 };
  } catch (e) { return { ok: false, message: dbMessage(e), status: (e as { code?: string })?.code === '42501' ? 403 : 400 }; }
}
