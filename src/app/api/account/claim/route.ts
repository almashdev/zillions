import { call } from '@/server/db';
import { dbRefusal, json, refuse, tooMany } from '@/server/http';
import { allowed, currentCustomer } from '@/server/session';
import { MAX_PHOTO_BYTES, savePhoto } from '@/server/storage';

// A customer reports a problem with an order that has shipped, with up to 6 photos (JPEG or PNG) checked and stored by
// the server. The database checks the order is theirs, the time limit, one open report, and a photo when the kind needs one.
export async function POST(req: Request) {
  const me = await currentCustomer();
  if (!me) return refuse('Sign in again to send the report.', 401);
  if (!(await allowed('claim_submit', 5))) return tooMany();
  if (Number(req.headers.get('content-length') ?? 0) > 6 * MAX_PHOTO_BYTES + 200_000) return refuse('The photos are too large together. Send up to 6 photos of 15 MB each.', 413);
  let form: FormData;
  try { form = await req.formData(); } catch { return refuse('The report could not be read.'); }
  const number = String(form.get('order') ?? '');
  if (!/^[A-Z]{1,4}-\d{1,12}$/.test(number)) return refuse('That order is not in your account.');
  const files = form.getAll('photos').filter((f): f is File => f instanceof File && f.size > 0);
  if (files.length > 6) return refuse('Add up to 6 photos.');
  const photos: Array<{ key: string; content_type: string }> = [];
  for (const f of files) {
    const saved = await savePhoto(new Uint8Array(await f.arrayBuffer()), 'claims');
    if (!saved.ok) return refuse(`${f.name.slice(0, 60)}: ${saved.message}`);
    photos.push({ key: saved.key, content_type: saved.contentType });
  }
  const sizes: Record<string, string> = {};
  for (const [k, v] of form.entries()) if (/^size_[A-Za-z0-9]{1,8}$/.test(k) && typeof v === 'string' && v.trim()) sizes[k.slice(5)] = v.trim().slice(0, 5);
  try {
    const r = await call<{ number: string }>('customer_claim_submit', me.id, number, { kind: String(form.get('kind') ?? ''), note: String(form.get('note') ?? '').slice(0, 2000), sizes, photos });
    return json({ ok: true, message: `Thanks. Report ${r.number} is with our team and we reply within one business day.` });
  } catch (e) { return dbRefusal(e); }
}
