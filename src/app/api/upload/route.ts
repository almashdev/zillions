import { allowed } from '@/server/session';
import { json, refuse } from '@/server/http';
import { saveUpload } from '@/server/uploads';

// Artwork and canvas renders. The file type is read from the bytes, the storage key is built by the server, the size is
// capped, uploads are rate limited (a product printed on four sides sends about ten files), and files are private (served through /files, never inline for SVG).
export async function POST(req: Request) {
  if (!(await allowed('upload', 120, '10 minutes'))) return refuse('That is a lot of files. Wait 10 minutes and try again. Your design is still here.', 429);
  const r = await saveUpload(req);
  return json(r.body, r.status);
}
