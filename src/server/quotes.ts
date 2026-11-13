import 'server-only';
import { call } from './db';
import { payForOrder } from './checkout';
import type { Order } from '@/types/database';

// Staff quotes (db/migrations/0017_quotes.sql). The customer's side: read the quote by its link, see the totals for a
// province, approve with a shipping address (the database makes the order at the quoted prices) and go to the payment page.
export interface QuoteLine { description: string; print_method: string; quantity: number; unit_cents: number; setup_cents: number; line_total_cents: number }
export interface PublicQuote { number: string; token: string; customer_name: string; lines: QuoteLine[]; subtotal_cents: number; discount_cents: number; speed_tier: string; note: string | null;
  status: 'sent' | 'approved' | 'declined' | 'expired' | 'withdrawn'; expires_at: string | null; sent_at: string | null; decided_at: string | null; valid_days: number; order_token: string | null; order_paid: boolean | null }
export interface StaffQuote extends Omit<PublicQuote, 'status'> { status: PublicQuote['status'] | 'draft'; id: string; lead_id: string | null; email: string; phone: string | null; viewed_at: string | null; reminded_at: string | null;
  decline_reason: string | null; order_id: string | null; order_number: string | null; created_at: string; updated_at: string; created_by: string | null; created_by_name: string | null }
export const TOKEN = /^[0-9a-f]{48}$/;

export const quoteByToken = (token: string): Promise<PublicQuote | null> => (TOKEN.test(token) ? call<PublicQuote | null>('quote_by_token', token) : Promise.resolve(null));

export interface Approver { name?: string; phone?: string; address: { line1: string; line2?: string; city: string; province: string; postal_code: string } }
/** Approve (or reopen the payment of an approved, unpaid quote) and return where to send the browser. */
export async function approveQuote(token: string, a: Approver, origin: string): Promise<{ payUrl: string; number: string }> {
  const order = await call<Order & { customer_email: string }>('quote_approve', token, { name: a.name ?? null, phone: a.phone ?? null, shipping_address: { ...a.address, country: 'CA' } });
  const payUrl = await payForOrder(order, order.customer_email, origin, `${origin}/q/${token}`);
  return { payUrl, number: order.number };
}
