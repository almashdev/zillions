import 'server-only';
import { longDay, longMonth } from '@/lib/clock';
import { isoDay } from '@almash/kit/time';
import { call } from './db';
import { sha256 } from './session';
import { textPdf } from '@/lib/pdf';
import type { ActualMonth, InvestorOnFile } from '@/features/investors/model';

// Investors (db 0046): the investor's own page and statements by the private key in their email (only its hash is kept).
/** When a return is paid, in words; a return with no date yet says so. */
export const dueOn = (date: string | null, word = 'due') => (date ? `${word} ${longDay(date)}` : 'no date set yet');
export interface ReturnRow { month: string; opening_cents: number; days: number; days_in_month: number; return_cents: number; mode: 'pay' | 'reinvest'; payment_date: string | null; paid_at: string | null }
export interface Investment { id: string; number: string; amount_cents: number; yearly_bps: number; lockup_months: number; payment_day: number; reinvest_months: number | null; status: string;
  signed_at: string | null; invested_on: string | null; lockup_end: string | null; ended_on: string | null; invested_now_cents: number; earned_cents: number; paid_cents: number; owing_cents: number; returns: ReturnRow[] }
export interface InvestorSettings { enabled: boolean; yearly_bps: number; lockup_months: number; payment_day: number; min_cents: number }
export interface ModelData { inputs: unknown; actuals: ActualMonth[]; investors: InvestorOnFile[]; search: Array<{ month: string; clicks: number; impressions: number; pages: number }> }
export interface InvestorPortal { id: string; name: string; email: string; status: string; investments: Investment[]; settings: InvestorSettings; model: ModelData; years: number[] }
export interface YearStatement { name: string; year: number; investments: Array<{ number: string; invested_on: string; yearly_bps: number; opening_cents: number; earned_cents: number; reinvested_cents: number;
  paid_cents: number; owing_cents: number; closing_cents: number; months: Array<{ month: string; return_cents: number; mode: string; paid: boolean }> }> }

const KEY = /^[A-Za-z0-9_-]{20,100}$/;
export async function investorPortal(token: string): Promise<InvestorPortal | null> {
  return KEY.test(token) ? call<InvestorPortal | null>('investor_portal', sha256(token)) : null;
}
export async function investorStatement(token: string, year: number): Promise<YearStatement | null> {
  return KEY.test(token) && year >= 2020 && year <= 2100 ? call<YearStatement | null>('investor_statement', sha256(token), year) : null;
}
export const STATUS: Record<string, string> = { draft: 'Draft', sent: 'Waiting for the signature', signed: 'Signed, waiting for the money', active: 'Active', ended: 'Ended', void: 'Void' };

const money = (c: number) => `$${(c / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
/** An investor's statement for a year, as a PDF, by the private key of their page (the site's route and the app's both). */
export async function investorStatementPdf(token: string, year: string): Promise<Response> {
  const s = /^\d{4}$/.test(year) ? await investorStatement(token, Number(year)) : null;
  if (!s) return new Response('Not found', { status: 404 });
  const body = [`Statement for ${s.year}: ${s.name}`, '', ...s.investments.flatMap((i) => [
    `${i.number}, invested ${longDay(i.invested_on)} at ${i.yearly_bps / 100}% a year`,
    `  Invested Amount on January 1: ${money(i.opening_cents)}`, `  Returns earned: ${money(i.earned_cents)}`, `  Reinvested: ${money(i.reinvested_cents)}`,
    `  Paid to you: ${money(i.paid_cents)}`, `  Earned, to be paid: ${money(i.owing_cents)}`, `  Invested Amount on December 31: ${money(i.closing_cents)}`,
    ...i.months.map((m) => `    ${longMonth(m.month)}  ${money(m.return_cents)}  ${m.mode === 'reinvest' ? 'reinvested' : m.paid ? 'paid' : 'to be paid'}`), '']),
    s.investments.length === 0 ? 'No investment earned in this year.' : 'Keep this statement with your tax papers. Returns are interest income.'].join('\n');
  const pdf = textPdf(`Zillions investor statement ${s.year}`, body, ['Zillions, custom merch (zillions.ink)', `Printed ${isoDay()}`]);
  return new Response(new Uint8Array(pdf), { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="zillions-statement-${s.year}.pdf"`, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
