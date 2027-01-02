// What the Money page and the app's Money desk say about expenses (0252). Pure words and shapes, no server import.
import { longDay } from '@/lib/clock';

export interface Expense { id: string; spent_on: string; category: string; gl: string; amount_cents: number; tax_cents: number; vendor: string; note: string | null; receipt: boolean; no_receipt: boolean; /** it should have one and has none */ receipt_due: boolean; paid_by: string | null; repaid_on: string | null }
export interface Repeat { id: string; vendor: string; category: string; amount_cents: number; every: 'month' | 'year'; next_on: string; due: boolean; active: boolean; note: string | null }
export interface ExpenseExtras {
  missing: { repeats: number; receipts: number }; today: string; repeats: Repeat[]; people: Array<{ id: string; name: string }>;
  owed_people: Array<{ id: string; name: string; cents: number; count: number; since: string }>; repays: Array<{ id: string; name: string; cents: number; on: string; ref: string }>;
}
export const receiptWord = (e: Pick<Expense, 'receipt' | 'no_receipt' | 'receipt_due'>): string => (e.receipt ? 'yes' : e.receipt_due ? 'missing' : 'not needed');
/** Who paid, and where that stands. */
export const paidByWords = (e: Pick<Expense, 'paid_by' | 'repaid_on'>): string | null => (!e.paid_by ? null : e.repaid_on ? `Paid by ${e.paid_by}, paid back ${longDay(e.repaid_on)}` : `Paid by ${e.paid_by}, to pay back`);
export const missingWords = (m: ExpenseExtras['missing']): string => [m.repeats && `${m.repeats} ${m.repeats === 1 ? 'bill' : 'bills'} to add`, m.receipts && `${m.receipts} ${m.receipts === 1 ? 'receipt is' : 'receipts are'} missing`].filter(Boolean).join(', ');
