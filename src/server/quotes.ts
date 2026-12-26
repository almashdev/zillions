import 'server-only';
import { call } from './db';
import { str } from './http';
import { payForOrder } from './checkout';
import type { Order } from '@/types/database';

// Staff quotes (db/migrations/0017_quotes.sql). The customer's side: read the quote by its link, see the totals for a
// province, approve with a shipping address (the database makes the order at the quoted prices) and go to the payment page.
export interface QuoteLine { description: string; print_method: string; quantity: number; unit_cents: number; setup_cents: number; line_total_cents: number }
export interface PublicQuote { number: string; token: string; customer_name: string; lines: QuoteLine[]; subtotal_cents: number; discount_cents: number; speed_tier: string; note: string | null;
  status: 'sent' | 'approved' | 'declined' | 'expired' | 'withdrawn'; expires_at: string | null; sent_at: string | null; decided_at: string | null; valid_days: number; order_token: string | null; order_paid: boolean | null;
  /** which version this is (an approval names it), the state of its order, and whether the customer asked for it again */
  version: number; order_status: string | null; order_due_cents: number | null; asked_again: boolean }
export interface StaffQuote extends Omit<PublicQuote, 'status'> { status: PublicQuote['status'] | 'draft'; id: string; lead_id: string | null; email: string; phone: string | null; viewed_at: string | null; reminded_at: string | null;
  decline_reason: string | null; order_id: string | null; order_number: string | null; created_at: string; updated_at: string; created_by: string | null; created_by_name: string | null; untold: boolean; order_open: boolean }
export const TOKEN = /^[0-9a-f]{48}$/;

export const quoteByToken = (token: string): Promise<PublicQuote | null> => (TOKEN.test(token) ? call<PublicQuote | null>('quote_by_token', token) : Promise.resolve(null));

export interface Approver { name?: string; phone?: string; version?: string; address: { line1: string; line2?: string; city: string; province: string; postal_code: string } }
/** Approve (or reopen the payment of an approved, unpaid quote) and return where to send the browser. */
export async function approveQuote(token: string, a: Approver, origin: string): Promise<{ payUrl: string; number: string; orderToken: string | null }> {
  const order = await call<Order & { customer_email: string }>('quote_approve', token, { name: a.name ?? null, phone: a.phone ?? null, version: a.version ?? null, shipping_address: { ...a.address, country: 'CA' } });
  const payUrl = await payForOrder(order, origin);
  return { payUrl, number: order.number, orderToken: order.token };
}

/** The approver from an approve request, and what is missing in plain words (an open quote needs the address; a paid-up reopen does not). */
export function readApprover(b: Record<string, unknown>, q: Pick<PublicQuote, 'status' | 'customer_name'>): { approver: Approver; missing: string[] } {
  const a = (b.address && typeof b.address === 'object' ? b.address : {}) as Record<string, unknown>;
  const address = { line1: str(a.line1, 200) ?? '', line2: str(a.line2, 200), city: str(a.city, 100) ?? '', province: (str(a.province, 2) ?? '').toUpperCase(), postal_code: str(a.postal_code, 10) ?? '' };
  const missing: string[] = [];
  if (q.status === 'sent') {
    if (!(str(b.name, 120) ?? q.customer_name)) missing.push('your name');
    if (!address.line1) missing.push('the street address');
    if (!address.city) missing.push('the city');
    if (!address.province) missing.push('the province');
    if (!/^[A-Za-z]\d[A-Za-z]\s?\d[A-Za-z]\d$/.test(address.postal_code)) missing.push('a Canadian postal code');
  }
  return { approver: { name: str(b.name, 120), phone: str(b.phone, 40), version: /^\d{1,6}$/.test(String(b.version ?? '')) ? String(b.version) : undefined, address }, missing };
}

/** A closed quote, asked for again in one tap: one To do for the person who made it. The site's button and the app's. */
export async function askQuoteAgain(token: string): Promise<{ ok: boolean; message: string }> {
  const r = await call<{ ok: boolean; message?: string }>('quote_ask_again', token);
  return { ok: r.ok, message: r.message ?? 'Thank you. We look at your quote and email it to you again, on this same link.' };
}
/** The page of a quote that is closed: what happened, in words the site and the app share. Null while it can be answered or paid. */
export function quoteClosed(q: PublicQuote, day: (iso: string | null) => string): string | null {
  if (q.status === 'expired') return `This quote expired on ${day(q.expires_at)}. Prices may have changed since.`;
  if (q.status === 'declined') return 'You declined this quote. You can still change your mind.';
  if (q.status === 'withdrawn') return 'We withdrew this quote.';
  if (q.status === 'approved' && q.order_status === 'cancelled') return 'The order you made from this quote was cancelled.';
  return null;
}
