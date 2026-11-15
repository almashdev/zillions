import { call } from '@/server/db';
import { dbRefusal, json, refuse, tooMany } from '@/server/http';
import { allowed, currentCustomer } from '@/server/session';
import { MAX_PHOTO_BYTES, savePhoto } from '@/server/storage';

// A print shop adds one quality check photo to a job: the bytes are checked and stored by the server under a key it
// builds; the database checks the job is the shop's, is open, and the photo is on the list (app.shop_qc_add).
export async function POST(req: Request) {
  const me = await currentCustomer();
  if (!me) return refuse('Sign in again to continue.', 401);
  if (!(await allowed('shop_qc', 30))) return tooMany();
  if (Number(req.headers.get('content-length') ?? 0) > MAX_PHOTO_BYTES + 100_000) return refuse('The photo is larger than 15 MB.', 413);
  let form: FormData;
  try { form = await req.formData(); } catch { return refuse('The photo could not be read.'); }
  const file = form.get('photo'), id = String(form.get('id') ?? ''), shot = String(form.get('shot') ?? '');
  if (!/^[0-9a-f-]{36}$/.test(id)) return refuse('That job is not in your list.');
  if (!(file instanceof File) || file.size === 0) return refuse('Choose the photo first.');
  const saved = await savePhoto(new Uint8Array(await file.arrayBuffer()), 'qc');
  if (!saved.ok) return refuse(saved.message);
  try { await call('shop_qc_add', me.id, id, shot.slice(0, 40), saved.key, saved.contentType); }
  catch (e) { return dbRefusal(e); }
  return json({ ok: true, message: 'Photo added.' });
}
