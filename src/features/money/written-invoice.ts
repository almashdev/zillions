import { textPdf } from '@/lib/pdf';
import { cad } from '@/features/orders/OrderSummary';
import { longDay } from '@/lib/clock';
import { isoDay } from '@almash/kit/time';

// An invoice to any person or company, without an order (0250): its shape as the database answers it, its words, and the PDF.
// One copy for the customer's page, the staff pages, the app's desks and the file. Pure: no server import.
export type InvoiceState = 'draft' | 'open' | 'part_paid' | 'late' | 'paid' | 'credited' | 'give_back' | 'void';
export interface WrittenInvoice {
  number: string | null; token: string; state: InvoiceState; name: string; company: string | null; email: string; address: string | null; po: string | null; note: string | null;
  lines: Array<{ what: string; qty: number; unit_cents: number; cents: number }>; subtotal_cents: number; tax_cents: number; pst_cents: number; total_cents: number; tax_label: string | null; no_tax_why: string | null;
  paid_cents: number; refunded_cents: number; credited_cents: number; /** below zero: money that goes back */ balance_cents: number; due_on: string; date: string | null; void_reason: string | null;
  seller: string; seller_address: string | null; tax_number: string | null; contact: string | null; etransfer_email: string | null; answer: string | null;
  payments: Array<{ kind: 'payment' | 'refund' | 'credit'; amount_cents: number; on: string; why: string | null }>;
}
export interface StaffInvoice extends WrittenInvoice {
  id: string; status: 'draft' | 'sent' | 'void'; customer_id: string | null; province: string; created_at: string; sent_at: string | null; reminded_at: string | null; voided_at: string | null; by: string | null; bounced: boolean;
  events: Array<{ id: string; kind: 'payment' | 'refund' | 'credit' | 'mistake'; amount_cents: number; at: string; note: string | null; undone: boolean; by: string | null; ref: string | null; bank: boolean }>;
}
export interface InvoiceRow { id: string; number: string | null; token: string | null; state: InvoiceState; total_cents: number; balance_cents: number; due_on: string; at: string }
export interface InvoiceStart { new_id: string; due_on: string; today: string; name: string | null; company: string | null; email: string | null; province: string; provinces: Array<{ code: string; name: string; tax_bps: number; pst_bps: number }> }
export interface Owing { on: string; total_cents: number; not_due_cents: number; d30_cents: number; d60_cents: number; older_cents: number;
  people: Array<{ name: string; email: string; customer_id: string | null; owed_cents: number; oldest: string; not_due_cents: number; d30_cents: number; d60_cents: number; older_cents: number; items: Array<{ kind: 'order' | 'invoice'; number: string; url: string; owed_cents: number; due: string; days: number }> }> }

export const INVOICE_STATE: Record<InvoiceState, string> = { draft: 'Draft', open: 'Open', part_paid: 'Part paid', late: 'Late', paid: 'Paid', credited: 'Credited', give_back: 'Money to give back', void: 'Void' };
/** The word and the badge colour of a row in the list: an order keeps its own words. */
export const INVOICE_TONE: Record<InvoiceState, string> = { draft: 'draft', open: 'new', part_paid: 'new', late: 'late', paid: 'paid', credited: 'refunded', give_back: 'late', void: 'refunded' };
export const WHO_OWES = [['not_due_cents', 'Not due yet'], ['d30_cents', '1 to 30 days'], ['d60_cents', '31 to 60 days'], ['older_cents', 'Over 60 days']] as const;
export const HOW_PAID = [['etransfer', 'e-Transfer'], ['bank', 'Bank transfer'], ['cheque', 'Cheque']] as const;
export const EVENT_WORDS: Record<StaffInvoice['events'][number]['kind'], string> = { payment: 'Payment', refund: 'Given back', credit: 'Credit', mistake: 'Payment taken off' };

const signed = (c: number) => (c < 0 ? `-${cad(-c)}` : cad(c));
/** "3 x $100.00" */
export const lineWords = (l: { qty: number; unit_cents: number }) => `${l.qty} x ${signed(l.unit_cents)}`;
export { signed as signedCad };
/** The totals under the lines, in order. */
export function totalRows(i: WrittenInvoice): Array<[string, string]> {
  return [['Subtotal', cad(i.subtotal_cents)], i.no_tax_why ? ['Tax', `none (${i.no_tax_why})`] : [i.tax_label ?? 'Sales tax', cad(i.tax_cents + i.pst_cents)], ['Total (CAD)', cad(i.total_cents)],
    ...(i.credited_cents ? [['Credit', `-${cad(i.credited_cents)}`] as [string, string]] : []), ...(i.paid_cents ? [['Paid', cad(i.paid_cents)] as [string, string]] : []), ...(i.refunded_cents ? [['Given back', cad(i.refunded_cents)] as [string, string]] : [])];
}
/** Where it stands, in one sentence for the customer. */
export function standWords(i: WrittenInvoice): string {
  if (i.state === 'draft') return 'This is a draft. It was not sent.';
  if (i.state === 'void') return `This invoice is void. You owe nothing on it.${i.void_reason ? ` ${i.void_reason.replace(/[.!?]?$/, '.')}` : ''}`;
  if (i.balance_cents < 0) return `${cad(-i.balance_cents)} comes back to you.`;
  if (i.balance_cents === 0) return i.state === 'paid' ? 'Paid in full. Thank you.' : 'You owe nothing on this invoice.';
  return `${cad(i.balance_cents)} is still to pay, by ${longDay(i.due_on)}.`;
}
/** The same in a list: what is to pay and by when, else its state. */
export const invoiceRowWords = (v: Pick<InvoiceRow, 'balance_cents' | 'due_on' | 'state'>): string =>
  v.balance_cents > 0 ? `${cad(v.balance_cents)} to pay by ${longDay(v.due_on)}` : v.balance_cents < 0 ? `${cad(-v.balance_cents)} comes back to you` : INVOICE_STATE[v.state];
/** What the app's screen shows, worded here: the app only draws it. */
export const invoiceView = (i: WrittenInvoice) => ({
  number: i.number, token: i.token, stands: standWords(i), settled: i.balance_cents === 0, seller: i.seller, contact: i.contact, note: i.note,
  facts: [...(i.date ? [['Date', longDay(i.date)]] : []), ['Pay by', longDay(i.due_on)], ...(i.po ? [['Your reference', i.po]] : []), ['Billed to', [i.name, i.company].filter(Boolean).join(', ')], ...(i.tax_number ? [['GST/HST number', i.tax_number]] : [])] as Array<[string, string]>,
  lines: i.lines.map((l) => ({ what: l.what, detail: lineWords(l), cents: signed(l.cents) })), totals: totalRows(i),
  payments: i.payments.map((p) => `${longDay(p.on)}: ${p.kind === 'payment' ? 'paid' : p.kind === 'refund' ? 'given back' : 'credit'} ${signed(p.amount_cents)}${p.why ? `, ${p.why}` : ''}`),
  pay: i.balance_cents > 0 && i.number ? { amount: cad(i.balance_cents), send: (i.balance_cents / 100).toFixed(2), due: longDay(i.due_on), to: i.etransfer_email, answer: i.answer } : null
});
export type InvoiceView = ReturnType<typeof invoiceView>;

export function writtenInvoiceBody(i: WrittenInvoice): string {
  const lines = [
    i.seller, ...(i.seller_address ? [i.seller_address] : []), ...(i.tax_number ? [`GST/HST number: ${i.tax_number}`] : []), ...(i.contact ? [i.contact] : []), '',
    i.number ? `Invoice ${i.number}` : 'Draft invoice: not sent', ...(i.date ? [`Date: ${longDay(i.date)}`] : []), `Due: ${longDay(i.due_on)}`, ...(i.po ? [`Your reference: ${i.po}`] : []), '',
    'Billed to:', i.name, ...(i.company ? [i.company] : []), i.email, ...(i.address ? i.address.split('\n') : []), '',
    ...i.lines.map((l) => `${l.what}: ${lineWords(l)} = ${signed(l.cents)}`), '',
    ...totalRows(i).map(([k, v]) => `${k}: ${v}`), '', standWords(i),
    ...(i.balance_cents > 0 && i.etransfer_email && i.number ? [`Send an Interac e-Transfer to ${i.etransfer_email} with ${i.number} in the message.${i.answer ? ` If your bank asks for a security question, the answer is ${i.answer}.` : ''}`] : []),
    ...(i.note ? ['', i.note] : [])
  ];
  return lines.filter((l, n) => l !== '' || lines[n - 1] !== '').join('\n');
}
export function writtenInvoiceResponse(i: WrittenInvoice): Response {
  const name = i.number ?? 'draft';
  return new Response(new Uint8Array(textPdf(`${i.seller}: invoice ${name}`, writtenInvoiceBody(i), [i.seller, `Printed ${isoDay()}`])), { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="invoice-${name}.pdf"`, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
