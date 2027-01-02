import 'server-only';
import { storageKey } from '@almash/kit/security';
import { dbMessage } from './db';
import { door, type Staff } from './session';
import { files, roomForFiles } from './storage';
import { sniffPaper } from './company-documents';
import { FILE_FORMS } from '@/features/uploads/file-forms';

// The receipt of an expense (0237): the size is capped, what it is comes from its bytes, and the server makes its key. The site's form and the
// app both end here. Finance and Admin only: the database refuses the rest before a file is stored.
export const MAX_RECEIPT_BYTES = FILE_FORMS.receipt.bytes;
export async function readReceipt(file: FormDataEntryValue | null): Promise<{ ok: true; message: string; bytes: Uint8Array | null } | { ok: false; message: string }> {
  if (!(file instanceof File) || file.size === 0) return { ok: true, message: '', bytes: null };
  if (file.size > MAX_RECEIPT_BYTES) return { ok: false, message: 'The receipt is larger than 15 MB. Take a smaller photo.' };
  const bytes = new Uint8Array(await file.arrayBuffer());
  return sniffPaper(bytes) ? { ok: true, message: '', bytes } : { ok: false, message: 'The receipt must be a PDF, PNG or JPEG file.' };
}
export async function attachReceipt(staff: Staff, id: string, bytes: Uint8Array): Promise<{ ok: boolean; message: string }> {
  const kind = sniffPaper(bytes);
  if (!kind) return { ok: false, message: 'The receipt must be a PDF, PNG or JPEG file.' };
  if (bytes.length > MAX_RECEIPT_BYTES) return { ok: false, message: 'The receipt is larger than 15 MB. Take a smaller photo.' };
  if (!['admin', 'finance'].includes(staff.role)) return { ok: false, message: 'This is for Finance and Admin.' };
  if (!(await roomForFiles())) return { ok: false, message: 'The server has no room for files now. Try again later.' };
  const key = storageKey('receipts', kind.ext);
  try {
    await files().put(key, bytes, kind.type);
    const r = await door<{ old: string | null }>(staff, 'staff_do', 'expense_receipt_set', { id, key, content_type: kind.type });
    if (r.old) await files().delete(r.old).catch(() => {});
  } catch (e) { await files().delete(key).catch(() => {}); return { ok: false, message: dbMessage(e) }; }
  return { ok: true, message: 'The receipt is saved.' };
}
