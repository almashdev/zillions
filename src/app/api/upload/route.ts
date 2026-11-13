import { allowed } from '@/server/session';
import { json, refuse, tooMany } from '@/server/http';
import { saveDesign } from '@/server/storage';

// Artwork and canvas renders. The file type is read from the bytes, the storage key is built by the server, the size is
// capped, uploads are rate limited, and files are private (served through /files, never inline for SVG).
export async function POST(req: Request) {
  if (!(await allowed('upload', 20, '10 minutes'))) return tooMany();
  const len = Number(req.headers.get('content-length') ?? 0);
  if (len > 52 * 1024 * 1024) return refuse('The file is larger than 50 MB.', 413);
  let form: FormData;
  try { form = await req.formData(); } catch { return refuse('The file could not be read.'); }
  const file = form.get('file');
  if (!(file instanceof File)) return refuse('Choose a file to upload.');
  const r = await saveDesign(new Uint8Array(await file.arrayBuffer()), form.get('kind') === 'render' ? 'renders' : 'designs');
  if (!r.ok) return refuse(r.message);
  return json({ ok: true, key: r.key, url: `/files/${r.key}`, previewable: r.kind.ext === 'png' || r.kind.ext === 'jpg' });
}
