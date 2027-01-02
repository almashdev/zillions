import 'server-only';
import { count } from '@/lib/count';
import { customersFromCsv, skusFromCsv } from '@/lib/csv';
import { door, type Staff } from './session';

// The two CSV imports of the Admin, one code path for the site's forms and the app: the file is read here and written
// through the door, which checks the Admin again. A wrong file throws plain words.
const read = (bytes: Uint8Array | null | undefined, rows: string | undefined, max: number, missing: string): string => {
  if (bytes && bytes.length > max) throw new Error(`The file is larger than ${max / 1_000_000} MB. Split it and import the parts.`);
  const text = bytes?.length ? new TextDecoder().decode(bytes) : (rows ?? '');
  if (!text.trim()) throw new Error(missing);
  return text;
};

/** Customers from a CSV file or pasted rows. An imported person is a customer record only; no marketing consent is written. */
export async function customersImport(staff: Staff, f: { bytes?: Uint8Array | null; rows?: string }): Promise<string> {
  const parsed = customersFromCsv(read(f.bytes, f.rows, 1_000_000, 'Choose a CSV file or paste the rows first.'));
  if (parsed.problem) throw new Error(parsed.problem);
  const r = await door<{ created: number; updated: number; skipped_count: number; skipped: Array<{ row: number; reason: string }> }>(staff, 'admin_do', 'customers_import', { rows: parsed.rows });
  const skipped = r.skipped_count ? ` ${r.skipped_count} skipped (no valid email): row ${r.skipped.map((s) => s.row + 1).join(', ')}${r.skipped_count > r.skipped.length ? ' and more' : ''}.` : '';
  return `${r.created} new, ${r.updated} already known.${skipped} Nobody was added to marketing.`;
}

/** A provider's catalogue file: style, color, size, cost, stock, sku and lead days. `replace` turns off items not in the file. */
export async function catalogueImport(staff: Staff, f: { provider_id: string; replace: boolean; bytes?: Uint8Array | null; rows?: string }): Promise<string> {
  const parsed = skusFromCsv(read(f.bytes, f.rows, 5_000_000, "Choose the provider's CSV file or paste the rows first."));
  if (parsed.problem) throw new Error(parsed.problem);
  const r = await door<{ saved: number; skipped_count: number; skipped_rows: number[]; turned_off: number }>(staff, 'admin_do', 'skus_import', { provider_id: f.provider_id, rows: parsed.rows, replace: f.replace });
  const skipped = r.skipped_count ? ` ${r.skipped_count} skipped (rows ${r.skipped_rows.map((n) => n + 1).join(', ')}${r.skipped_count > r.skipped_rows.length ? ' and more' : ''}).` : '';
  return `${count(r.saved, 'item')} saved.${skipped}${r.turned_off ? ` ${r.turned_off} not in the file ${r.turned_off === 1 ? 'is' : 'are'} now off.` : ''}`;
}

/** The picked file of a site form as bytes (null when none was picked). */
export async function formFile(form: FormData): Promise<Uint8Array | null> {
  const f = form.get('file');
  return f instanceof File && f.size > 0 ? new Uint8Array(await f.arrayBuffer()) : null;
}
/** The words for a failed import: ours as they are, the database's through dbMessage. */
export const importProblem = (e: unknown, dbWords: (e: unknown) => string): string => (e instanceof Error && !(e as { code?: string }).code ? e.message : dbWords(e));
