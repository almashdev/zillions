import 'server-only';
import { call } from './db';
import { sha256 } from './session';
import type { ActualMonth, InvestorOnFile } from '@/features/investors/model';

// Investors (db 0046): the investor's own page and statements by the private key in their email (only its hash is kept).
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
