import { textPdf } from './pdf';
import { METHOD } from '@/features/shop/labels';
import { isoDay } from '@almash/kit/time';

// The customer invoice as the database gives it (app.order_invoice), and the PDF made from it: the seller, the
// customer, the lines and totals, then the payment block (how it was paid, or how to pay what is still owed).
export type Invoice = {
  number: string; token: string; status: string; date: string; customer_name: string; email: string | null;
  address: { line1?: string; line2?: string; city?: string; province?: string; postal_code?: string } | null;
  seller: string; store: boolean; seller_address: string | null; tax_number: string | null; contact: string | null; origin: string;
  items: Array<{ name: string; /** added to the price later: a name and an amount */ charge?: boolean; color: string | null; quantity: number; method: string | null; unit_cents: number; setup_cents: number; size_extra_cents?: number; total_cents: number }>;
  subtotal_cents: number; setup_cents: number; discount_cents: number; shipping_cents: number; tax_cents: number; tax_label: string | null;
  less?: Array<{ name: string; cents: number }>; credit_cents?: number; total_cents: number; paid_cents: number; refunded_cents: number; balance_cents: number; etransfer_email: string | null; etransfer_answer?: string | null; note: string | null;
};
const money = (c: number) => `$${(c / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export function invoiceBody(i: Invoice): string {
  const a = i.address ?? {}, less = i.less ?? [], discount = i.discount_cents - less.reduce((n, x) => n + x.cents, 0);
  const lines = [
    i.seller, ...(i.seller_address ? [i.seller_address] : []), ...(i.tax_number ? [`GST/HST number: ${i.tax_number}`] : []), ...(i.contact ? [i.contact] : []), '',
    `Invoice for order ${i.number}`, `Date: ${isoDay(i.date)}`, '',
    'Billed to:', i.customer_name, ...(i.email ? [i.email] : []), [a.line1, a.line2].filter(Boolean).join(', '), [a.city, a.province, a.postal_code].filter(Boolean).join(' '), '',
    ...i.items.map((x) => (x.charge ? `${x.name}: ${money(x.total_cents)}` : `${x.quantity} x ${x.name}${x.color ? `, ${x.color}` : ''}${x.method ? `, ${METHOD[x.method] ?? x.method}` : ''} at ${money(x.unit_cents)} each${x.setup_cents > (x.size_extra_cents ?? 0) ? ` plus ${money(x.setup_cents - (x.size_extra_cents ?? 0))} setup` : ''}${x.size_extra_cents ? ` plus ${money(x.size_extra_cents)} for 2XL and larger` : ''}: ${money(x.total_cents)}`)), '',
    `Subtotal: ${money(i.subtotal_cents)}`, ...(discount ? [`Discount: -${money(discount)}`] : []), ...less.map((x) => `${x.name}: -${money(x.cents)}`), `Shipping: ${money(i.shipping_cents)}`,
    `${i.tax_label ?? 'Sales tax'}: ${money(i.tax_cents)}`, `Total (CAD): ${money(i.total_cents)}`, '',
    'Payment', ...payment(i), ...(i.note ? ['', i.note] : [])
  ];
  return lines.filter((l, n) => l !== '' || lines[n - 1] !== '').join('\n');
}

function payment(i: Invoice): string[] {
  if (i.status === 'cancelled') return [`This order was cancelled. Paid ${money(i.paid_cents)}, refunded ${money(i.refunded_cents)}.`];
  const out = [`Paid: ${money(i.paid_cents)}`];
  if (i.refunded_cents) out.push(`Refunded: ${money(i.refunded_cents)}`);
  if (i.credit_cents) out.push(`Comes back to you: ${money(i.credit_cents)}`);
  if (i.balance_cents <= 0) return [...out, 'Paid in full. Thank you.'];
  out.push(`Balance owing: ${money(i.balance_cents)}`, `See how to pay on your order page: ${i.origin}/order/${i.token}`);
  if (i.etransfer_email) out.push(`You can send an Interac e-Transfer to ${i.etransfer_email} with ${i.number} in the message. If your bank asks for a security question, the answer to use is on your order page.`);
  return out;
}

export function invoicePdf(i: Invoice): Uint8Array {
  return textPdf(`${i.seller}: invoice ${i.number}`, invoiceBody(i), [`${i.seller}${i.store ? '' : ', custom merch'}`, `Printed ${isoDay()}`]);
}

export function invoiceResponse(i: Invoice): Response {
  return new Response(new Uint8Array(invoicePdf(i)), { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="invoice-${i.number}.pdf"`, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
