import 'server-only';
import type { OwedRow } from '@almash/kit/payments/owed';
import { call } from './db';
import { checkoutProvider } from './checkout';

interface Owed { number: string; token: string; status: string; cents: number; paid_cents: number; charges: string[] | null; sent: boolean; etransfer_email: string | null; contact: string | null }
const cad = (cents: number) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(cents / 100);

/** Everything a customer still owes in one store (app.customer_owed), for the account page and the app. The order's page works the
 *  amount out again and takes the payment. Cards off, or the money on its way: the row says so in place of a button. */
export async function owedRows(customer: string, tenant: string | undefined): Promise<OwedRow[]> {
  if (!tenant) return [];
  const off = checkoutProvider() === 'off';
  return (await call<Owed[]>('customer_owed', customer, tenant)).map((o) => ({
    key: o.number, title: `Order ${o.number}`, cents: o.cents, href: `/order/${o.token}`,
    note: o.status !== 'new' ? (o.charges?.length ? `Added to your order: ${o.charges.join(', ')}.` : 'The price changed after you paid.') : o.paid_cents > 0 ? `We have ${cad(o.paid_cents)}. Your order starts when the rest is in.` : 'Your order starts when it is paid.',
    how: o.sent ? 'You told us the e-Transfer was sent. We email your receipt when it arrives.'
      : !off ? null
      : o.etransfer_email ? `Send ${cad(o.cents)} by Interac e-Transfer to ${o.etransfer_email}, with ${o.number} in the message. The order's page has the security answer.`
      : `Write to ${o.contact ?? 'us'} with order ${o.number} and we will send you a way to pay.`
  }));
}
