import 'server-only';
import { dbMessage } from './db';
import { companyDocumentAdd } from './company-documents';
import { catalogueImport, customersImport, formFile, importProblem } from './csv-imports';
import { attachReceipt, readReceipt } from './receipts';
import { currentCustomer, currentStaff, door, type Staff } from './session';
import { shopStoreSave } from './shop-core';
import { shopDocumentAdd } from './shop-documents';
import { payoutImportCore } from './staff-cores';
import { safeFields } from '@/lib/client-ip';
import { typedMoney } from '@/lib/typed-money';
import type { FileFormName } from '@/features/uploads/file-forms';

// What each form with a file does, behind /api/form/[name]. The role is checked before the file is read, and the database checks it again.
export type Said = { ok: boolean; message: string };
const text = (f: FormData, k: string) => { const v = f.get(k); return typeof v === 'string' ? v : ''; };
const imported = async (run: () => Promise<string>): Promise<Said> => { try { return { ok: true, message: await run() }; } catch (e) { return { ok: false, message: importProblem(e, dbMessage) }; } };

/** An expense with its receipt in one step: the file is checked first, so a file that is not taken leaves no half expense. */
async function expense(staff: Staff, form: FormData): Promise<Said> {
  const r = await readReceipt(form.get('file'));
  if (!r.ok) return r;
  const p = safeFields(form, 10_000) as Record<string, unknown>;
  for (const k of ['amount', 'tax']) p[k] = typedMoney(p[k]);
  try {
    const e = await door<{ id: string }>(staff, 'staff_do', 'expense_add', p);
    if (!r.bytes) return { ok: true, message: 'Added.' };
    const a = await attachReceipt(staff, e.id, r.bytes);
    return a.ok ? { ok: true, message: 'Added with its receipt.' } : { ok: false, message: `The expense is added, but not its receipt. ${a.message}` };
  } catch (e) { return { ok: false, message: dbMessage(e) }; }
}
async function receipt(staff: Staff, form: FormData): Promise<Said> {
  const r = await readReceipt(form.get('file'));
  if (!r.ok) return r;
  return r.bytes ? attachReceipt(staff, text(form, 'id'), r.bytes) : { ok: false, message: 'Choose the receipt first: a PDF, PNG or JPEG file.' };
}
/** The card provider's itemized payout report (CSV). */
async function payoutFile(staff: Staff, form: FormData): Promise<Said> {
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: 'Choose the payout report file (CSV) first.' };
  const r = await payoutImportCore(staff, file.name, await file.text());
  return { ok: r.ok, message: r.message };
}

/** A document of a print shop, sent by its owner. */
async function shopDocument(customer: string, form: FormData): Promise<Said> {
  const file = form.get('file'), part = (k: string) => text(form, k).slice(0, 200);
  if (!(file instanceof File) || file.size === 0) return { ok: false, message: 'Choose a PDF, PNG or JPEG file first.' };
  return shopDocumentAdd(customer, { kind: part('kind'), title: part('title'), expires_on: part('expires_on') }, file.name, new Uint8Array(await file.arrayBuffer()));
}

// What a print shop sends itself: the signed-in customer, not one of the staff.
const SHOP = { 'shop-store': shopStoreSave, 'shop-document': shopDocument } as const;
interface StaffForm { roles: readonly string[]; no: string; run: (staff: Staff, form: FormData) => Promise<Said> }
const MONEY = { roles: ['admin', 'finance'], no: 'This is for Finance and Admin.' }, ADMIN = { roles: ['admin'], no: 'This is for Admin.' };
const STAFF: Record<Exclude<FileFormName, keyof typeof SHOP>, StaffForm> = {
  expense: { ...MONEY, run: expense }, receipt: { ...MONEY, run: receipt }, 'payout-file': { ...MONEY, run: payoutFile },
  'company-document': { ...ADMIN, run: async (s, f) => companyDocumentAdd(s, text(f, 'document'), text(f, 'note'), await formFile(f)) },
  customers: { ...ADMIN, run: (s, f) => imported(async () => customersImport(s, { bytes: await formFile(f), rows: text(f, 'rows') })) },
  catalogue: { ...ADMIN, run: (s, f) => imported(async () => catalogueImport(s, { provider_id: text(f, 'provider_id'), replace: f.get('replace') === 'on', bytes: await formFile(f), rows: text(f, 'rows') })) }
};
/** Who sends it: what runs for them, or why it does not. */
export async function fileFormFor(name: FileFormName): Promise<{ run: (form: FormData) => Promise<Said> } | { status: 401 | 403; message: string }> {
  if (name === 'shop-store' || name === 'shop-document') { const me = await currentCustomer(); return me ? { run: (f) => SHOP[name](me.id, f) } : { status: 401, message: 'Sign in again to continue.' }; }
  const staff = await currentStaff();
  if (!staff) return { status: 401, message: 'Sign in again to continue.' };
  const s = STAFF[name];
  return s.roles.includes(staff.role) ? { run: (f) => s.run(staff, f) } : { status: 403, message: s.no };
}
