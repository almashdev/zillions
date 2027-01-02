import { longDay } from '@/lib/clock';
import type { InvoiceRow } from '@/features/money/written-invoice';

// One customer as app.customer_page answers it (0094), shared by the site and the app.
export interface CustomerPage { id: string; name: string | null; email: string; phone: string | null; notes: string | null; person_only: boolean; mail_back: boolean; created_at: string;
  /** other addresses that open this account (0241) */ emails: Array<{ email: string; proven: boolean }>; /** links that wait to be pressed */ joins: Array<{ email: string; until: string }>; /** accounts with the same phone, which proves nothing */ twins: Array<{ id: string; name: string | null; email: string; proven: boolean; orders: number }>;
  /** they asked to delete their account: since when, and what has to end first */ removal: { asked_at: string; waits: string[] } | null;
  orders: Array<{ id: string; number: string; held?: boolean; status: string; total_cents: number; paid_cents: number; refunded_cents: number; created_at: string; items: string | null }>;
  invoices: InvoiceRow[];
  quotes: Array<{ id: string; number: string; status: string; total_cents: number; created_at: string }>;
  leads: Array<{ id: string; kind: string; status: string; message: string | null; created_at: string }>;
  claims: Array<{ id: string; number: string; status: string; kind: string; created_at: string }>;
  reviews: Array<{ rating: number; comment: string | null; created_at: string }> }
export const MAIL_BACK = 'Our emails to this address do not arrive. Call or text, and ask for another address.';
/** An Admin reads the account exactly as the person does (0242). */
export const VIEW_AS = { title: 'View as this person', what: 'Opens their account for 30 minutes, exactly as they see it. Nothing can be changed there and they get no message. The reason is kept in the record of changes.', reason: 'Why you open it', button: 'View as' };
export const MERGE = { title: 'Same person, two accounts', what: 'Join another account of this person to this one. Look first. Then we send a link to the other address, and the accounts are joined when the person presses it there. This account stays.', email: 'Email of the other account', sure: 'I checked that both are the same person', button: 'Go on',
  ways: [['look', 'Show me what moves first'], ['merge', 'Send the link that joins them']] as const, drop: 'Take it away', dropAsk: 'Stop this address from opening the account? Everybody in the account is signed out.', stop: 'Stop the link' };
export const waitsFor = (j: { email: string; until: string }): string => `A link waits at ${j.email} until ${longDay(j.until)}. Nothing moved yet`;
export const alsoOpens = (e: { email: string; proven: boolean }): string => `${e.email} ${e.proven ? 'opens this account too' : 'can open this account too, once a sign-in link sent there is used'}`;
export const twinWords = (t: { name: string | null; email: string; proven: boolean; orders: number }): string => `${t.name ? `${t.name}, ` : ''}${t.email}: the same phone number, ${t.orders} ${t.orders === 1 ? 'order' : 'orders'}. ${t.proven ? 'Somebody signed in with it' : 'Nobody signed in with it yet'}. A phone number is no proof`;
export const REMOVAL = { title: 'They asked us to delete their account', what: 'This removes their name, contact details, requests, chats and points, and files that no paid order uses. Paid orders stay in the books. They get an email that says it is done.',
  ask: 'Remove this account? It cannot be brought back.', done: 'Account removed. They get an email that says so.' };
/** What the desk says about it: within 30 days of the ask, and what has to end first. */
export const removalWords = (r: { asked_at: string; waits: string[] }): string =>
  `Asked ${longDay(r.asked_at)}. Do it by ${longDay(new Date(Date.parse(r.asked_at) + 30 * 86_400_000).toISOString())}. ${r.waits.length ? `Finish this first: ${r.waits.join('. ')}.` : REMOVAL.what}`;
export const customerTotals = (c: Pick<CustomerPage, 'orders' | 'claims'>) => ({ paidOrders: c.orders.filter((o) => o.paid_cents > 0).length, paidCents: c.orders.reduce((n, o) => n + o.paid_cents - o.refunded_cents, 0),
  openClaims: c.claims.filter((k) => !['resolved', 'declined'].includes(k.status)).length });
