import { allowed } from '@/server/session';
import { json, tooMany } from '@/server/http';
import { saveUpload } from '@/server/uploads';

// Artwork and canvas renders. The file type is read from the bytes, the storage key is built by the server, the size is
// capped, uploads are rate limited, and files are private (served through /files, never inline for SVG).
export async function POST(req: Request) {
  if (!(await allowed('upload', 20, '10 minutes'))) return tooMany();
  const r = await saveUpload(req);
  return json(r.body, r.status);
}
