import 'server-only';
import { door, type Staff } from './session';
import { call } from './db';
import type { InvoiceRow, WrittenInvoice } from '@/features/money/written-invoice';

/** The customer's page of an invoice, by its own long token only. */
export const invoiceByToken = async (token: string): Promise<WrittenInvoice | null> => (/^[0-9a-f]{48}$/.test(token) ? await call<WrittenInvoice | null>('invoice_public', token) : null);
export const myInvoices = (customer: string): Promise<InvoiceRow[]> => call<InvoiceRow[]>('account_invoices', customer);

/** Saves a draft. The lines arrive as rows (the site's form and the app's) and go to the database as what_1, qty_1, price_1 and so on; it checks each one.
 *  The app's price keys have no minus: its lines say in words that they are a discount (less). */
export async function saveInvoice(staff: Staff, f: Record<string, string>): Promise<{ id: string; message: string }> {
  const { lines, ...rest } = f;
  let rows: Array<Record<string, unknown>> = [];
  try { const x: unknown = JSON.parse(lines || '[]'); if (Array.isArray(x)) rows = x.slice(0, 41) as typeof rows; } catch { throw new Error('The lines could not be read. Try again.'); }
  const p: Record<string, string> = Object.fromEntries(Object.entries(rest).filter(([k]) => !/^(what|qty|price)_/.test(k)));
  rows.forEach((l, n) => { for (const k of ['what', 'qty', 'price']) p[`${k}_${n + 1}`] = String(l?.[k] ?? '').slice(0, 300); if (l?.less === 'on') p[`price_${n + 1}`] = `-${p[`price_${n + 1}`]!.replace(/^-/, '')}`; });
  return door<{ id: string; message: string }>(staff, 'staff_do', 'invoice_save', p);
}
