import 'server-only';
import { allowed } from './session';
import { roomForFiles, saveDesign } from './storage';

const BIG = 5 * 1024 * 1024;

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
  const r = await saveDesign(new Uint8Array(await file.arrayBuffer()), form.get('kind') === 'render' ? 'renders' : 'designs');
  if (!r.ok) return { status: 400, body: { ok: false, message: r.message } };
  return { status: 200, body: { ok: true, key: r.key, url: `/files/${r.key}`, previewable: r.kind.ext === 'png' || r.kind.ext === 'jpg' } };
}
