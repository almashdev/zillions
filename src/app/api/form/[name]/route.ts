import { FILE_FORMS, type FileFormName } from '@/features/uploads/file-forms';
import { fileFormFor } from '@/server/file-forms';
import { json, refuse } from '@/server/http';

// The forms that carry a file (src/features/uploads/file-forms.ts). The cross-site guard is in src/proxy.ts; the sign-in, the role and the size
// are checked before the body is read.
export async function POST(req: Request, { params }: { params: Promise<{ name: string }> }) {
  const { name } = await params;
  if (!Object.hasOwn(FILE_FORMS, name)) return refuse('That form does not exist.', 404);
  const form = name as FileFormName, who = await fileFormFor(form);
  if ('status' in who) return refuse(who.message, who.status);
  if (Number(req.headers.get('content-length') ?? 0) > FILE_FORMS[form].bytes + 200_000) return refuse(FILE_FORMS[form].large, 413);
  let data: FormData;
  try { data = await req.formData(); } catch { return refuse('The file could not be read.'); }
  if ([...data.values()].some((v) => v instanceof File && v.size > FILE_FORMS[form].bytes)) return refuse(FILE_FORMS[form].large, 413);
  const r = await who.run(data);
  return json(r, r.ok ? 200 : 400);
}
