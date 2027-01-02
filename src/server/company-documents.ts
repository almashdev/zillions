import 'server-only';
import { createHash } from 'node:crypto';
import { storageKey } from '@almash/kit/security';
import { dbMessage } from './db';
import { door, type Staff } from './session';
import { files } from './storage';
import { FILE_FORMS } from '@/features/uploads/file-forms';

// Admin > Company documents: a file is checked here (size, and what it is read from its bytes), stored under a key the
// server makes, then the database records it as the document's next version. The site's form (file-forms.ts) and the native app's
// upload (src/server/mobile/admin-custom.ts) both call this one function.
export const MAX_COMPANY_DOCUMENT_BYTES = FILE_FORMS['company-document'].bytes;
/** A PDF, PNG or JPEG, read from its first bytes. */
export function sniffPaper(b: Uint8Array): { ext: 'pdf' | 'png' | 'jpg'; type: string } | null {
  if (Buffer.from(b.subarray(0, 5)).toString('latin1') === '%PDF-') return { ext: 'pdf', type: 'application/pdf' };
  if (b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return { ext: 'png', type: 'image/png' };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { ext: 'jpg', type: 'image/jpeg' };
  return null;
}

export async function companyDocumentAdd(staff: Staff, document: string, note: string, bytes: Uint8Array | null): Promise<{ ok: boolean; message: string }> {
  if (!bytes || bytes.length === 0) return { ok: false, message: 'Choose a PDF, PNG or JPEG file first.' };
  if (bytes.length > MAX_COMPANY_DOCUMENT_BYTES) return { ok: false, message: 'The file is larger than 20 MB.' };
  const kind = sniffPaper(bytes);
  if (!kind) return { ok: false, message: 'Upload a PDF, PNG or JPEG file.' };
  const key = storageKey('company-documents', kind.ext);
  try {
    // the database refuses a non-Admin before anything is stored
    await door(staff, 'admin_read', 'company_documents', {});
    await files().put(key, bytes, kind.type);
    await door(staff, 'admin_do', 'company_document_file_add', { document, key, content_type: kind.type, size: bytes.length,
      sha256: createHash('sha256').update(bytes).digest('hex'), note: note.slice(0, 500) });
  } catch (e) { return { ok: false, message: dbMessage(e) }; }
  return { ok: true, message: 'Saved as the new version.' };
}
