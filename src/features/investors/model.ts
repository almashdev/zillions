// The company model of Zillions (Money > Model for Finance and Admin, the live sheets on an investor's page): Actuals,
// Forecast and Pro forma, run from the database. Actual months come from app.finance_model_actuals (the ledger-account
// totals of the company statement, db/migrations/0046_investors_model.sql); the forecast runs from the latest complete
// actual month plus the assumptions an Admin saves (setting finance_model.inputs). From the reference platform's model
// engine, with an order business in place of a fleet.
//
// One forecast month k (1, 2, ... after the base month B):
//   orders      = orders(B) x (1 + order growth) ^ k
//   order value = value(B) x (1 + value growth) ^ floor((k - 1) / 12)
//   sales       = orders x order value; refunds = sales x refund %
//   production  = sales x production % (blanks and print shop payouts); shipping = sales x shipping %
//   commissions = sales x commission %; processing = sales x processing %
//   gross profit = sales - refunds - production - shipping - commissions - processing
//   operating   = (staff + hires started) x growth + (software + marketing + rent + other) x growth
//   EBITDA      = gross profit - operating; investor returns = investors on file + planned raises past their lockup
//   tax         = max(0, EBITDA - investor returns) x tax rate; cash flow = EBITDA - investor returns - tax + raises - one-time
// An actual month uses its actuals; an operating line with no expense recorded that month uses the assumption, marked estimated.
import { daysInMonth, monthlyReturnCents } from './returns';
import { longMonth } from "@/lib/clock";

export interface ActualMonth { month: string; complete: boolean; orders: number; gl: Record<string, number>; investor_capital_cents: number; investor_returns_cents: number }
export interface Hire { role: string; monthly: number; start: string }
export interface Raise { month: string; amount: number }
export interface OneTime { label: string; month: string; amount: number }
export interface Inputs {
  launchMonth: string;
  ordersStart: number | null; ordersGrowth: number;
  orderValue: number | null; valueGrowth: number;
  refundPct: number | null; productionPct: number | null; shippingPct: number | null; commissionPct: number | null; processingPct: number;
  costGrowth: number; staff: number; software: number; marketing: number; rent: number; other: number;
  hires: Hire[]; raises: Raise[]; investorRate: number; lockupMonths: number; taxRate: number; openingCash: number; oneTime: OneTime[];
}
export interface InvestorOnFile { invested_cents: number; yearly_bps: number; lockup_end_date: string; status: string }

// your defaults, confirm (estimates, never facts): each one is an assumption on Money > Model
export const DEFAULT_INPUTS: Inputs = {
  launchMonth: '2026-11', ordersStart: null, ordersGrowth: 0.05, orderValue: null, valueGrowth: 0.03,
  refundPct: null, productionPct: null, shippingPct: null, commissionPct: null, processingPct: 0.029,
  costGrowth: 0.03, staff: 3000, software: 300, marketing: 1500, rent: 0, other: 300,
  hires: [], raises: [], investorRate: 0.15, lockupMonths: 6, taxRate: 0.122, openingCash: 10000, oneTime: []
};
// when there is no complete actual month yet
export const FALLBACK = { orders: 40, orderValue: 250, refundPct: 0.02, productionPct: 0.5, shippingPct: 0.08, commissionPct: 0.01 };
export const OPEX_LINES = [
  { key: 'staff', label: 'Staff and contractors', gl: ['6100'] },
  { key: 'software', label: 'Software and services', gl: ['6200'] },
  { key: 'marketing', label: 'Advertising and marketing', gl: ['6000'] },
  { key: 'rent', label: 'Rent and office', gl: ['6300'] },
  { key: 'other', label: 'Samples, bank and other', gl: ['6400', '6500', '6900'] }
] as const;
export type OpexKey = (typeof OPEX_LINES)[number]['key'];

export interface ModelMonth {
  month: string; n: number; year: number; kind: 'A' | 'F'; k: number;
  orders: number; orderValue: number; sales: number; refunds: number; production: number; shipping: number; commissions: number; processing: number; grossProfit: number;
  opex: Record<OpexKey, number>; opexEstimated: OpexKey[]; opexTotal: number;
  ebitda: number; investorReturns: number; tax: number; netIncome: number; raises: number; oneTime: number; cashFlow: number; openingCash: number; closingCash: number;
}
export interface Base { month: string | null; orders: number; orderValue: number; refundPct: number; productionPct: number; shippingPct: number; commissionPct: number; source: Record<string, 'actual' | 'input' | 'fallback'> }
export interface ProFormaYear { year: number; from: string; to: string; actualMonths: number; orders: number; sales: number; grossProfit: number; opex: number; ebitda: number; investorReturns: number;
  tax: number; netIncome: number; raises: number; cashFlow: number; closingCash: number; grossMargin: number }
export interface Model { base: Base; months: ModelMonth[]; years: ProFormaYear[]; breakEven: string | null; cashLow: { month: string; cash: number } | null; latestActual: string | null; warnings: string[] }

export const ym = (s: string) => s.slice(0, 7);
export function addYm(key: string, n: number): string { const i = Number(key.slice(0, 4)) * 12 + Number(key.slice(5, 7)) - 1 + n; return `${Math.floor(i / 12)}-${String((i % 12) + 1).padStart(2, '0')}`; }
export function ymDiff(a: string, b: string): number { return (Number(b.slice(0, 4)) - Number(a.slice(0, 4))) * 12 + Number(b.slice(5, 7)) - Number(a.slice(5, 7)); }
const d = (c: number | undefined) => (c ?? 0) / 100;
const sumGl = (a: ActualMonth, codes: readonly string[]) => codes.reduce((s, c) => s + d(a.gl[c]), 0);
// 4030 comes as what was earned on invoices: the database takes money above an invoice and money given back off it
const salesOf = (a: ActualMonth) => sumGl(a, ['4000', '4010', '4030']) - d(a.gl['2200']);

/** The base month: the latest complete actual month, each figure from it unless an assumption is typed in. */
export function baseFrom(actuals: ActualMonth[], inp: Inputs): Base {
  const done = actuals.filter((a) => a.complete).sort((a, b) => a.month.localeCompare(b.month));
  const b = done[done.length - 1] ?? null;
  const source: Base['source'] = {};
  const pick = (k: string, input: number | null, actual: number | null, fb: number) => {
    if (input !== null && Number.isFinite(input)) { source[k] = 'input'; return input; }
    if (actual !== null && Number.isFinite(actual) && actual > 0) { source[k] = 'actual'; return actual; }
    source[k] = 'fallback'; return fb;
  };
  const sales = b ? salesOf(b) : 0;
  const share = (codes: string[]) => (b && sales > 0 ? sumGl(b, codes) / sales : null);
  return {
    month: b ? b.month : null,
    orders: pick('orders', inp.ordersStart, b ? b.orders : null, FALLBACK.orders),
    orderValue: pick('orderValue', inp.orderValue, b && b.orders > 0 ? sales / b.orders : null, FALLBACK.orderValue),
    refundPct: pick('refundPct', inp.refundPct, share(['4900']), FALLBACK.refundPct),
    productionPct: pick('productionPct', inp.productionPct, share(['5000', '5100']), FALLBACK.productionPct),
    shippingPct: pick('shippingPct', inp.shippingPct, share(['5200']), FALLBACK.shippingPct),
    commissionPct: pick('commissionPct', inp.commissionPct, share(['6010']), FALLBACK.commissionPct),
    source
  };
}

/** The investors on file: their Return for a month (the agreement's formula), in dollars. */
export function investorsOnFile(list: InvestorOnFile[], key: string): number {
  const y = Number(key.slice(0, 4)), m = Number(key.slice(5, 7)), dim = daysInMonth(y, m);
  let c = 0;
  for (const x of list) {
    if (x.status !== 'active' || !x.lockup_end_date || `${key}-${String(dim).padStart(2, '0')}` < x.lockup_end_date) continue;
    const from = x.lockup_end_date > `${key}-01` ? Number(x.lockup_end_date.slice(8, 10)) : 1;
    c += monthlyReturnCents(x.invested_cents, x.yearly_bps, dim - from + 1, dim);
  }
  return c / 100;
}

export function runModel(actuals: ActualMonth[], inp: Inputs, investors: InvestorOnFile[] = [], horizon = 60): Model {
  const byMonth = new Map(actuals.map((a) => [ym(a.month), a]));
  const base = baseFrom(actuals, inp);
  const baseKey = base.month ? ym(base.month) : null;
  const months: ModelMonth[] = [];
  const warnings: string[] = [];
  let cash = inp.openingCash;
  for (let n = 0; n < horizon; n++) {
    const key = addYm(inp.launchMonth, n), year = Math.floor(n / 12) + 1;
    const a = byMonth.get(key);
    const isA = !!a && a.complete && (!baseKey || key <= baseKey);
    const k = baseKey ? Math.max(0, ymDiff(baseKey, key)) : n + 1;
    const g = (r: number) => (1 + r) ** Math.floor(Math.max(0, k - 1) / 12);
    const hires = inp.hires.filter((h) => h.start && h.start <= key).reduce((s, h) => s + (Number(h.monthly) || 0), 0);
    const assumed: Record<OpexKey, number> = { staff: (inp.staff + hires) * g(inp.costGrowth), software: inp.software * g(inp.costGrowth), marketing: inp.marketing * g(inp.costGrowth),
      rent: inp.rent * g(inp.costGrowth), other: inp.other * g(inp.costGrowth) };
    const raises = inp.raises.filter((r) => r.month === key).reduce((s, r) => s + r.amount, 0);
    const planned = inp.raises.filter((r) => ymDiff(r.month, key) >= inp.lockupMonths + 1).reduce((s, r) => s + r.amount, 0) * inp.investorRate / 12;
    const oneTime = inp.oneTime.filter((o) => o.month === key).reduce((s, o) => s + o.amount, 0);
    let m: Omit<ModelMonth, 'opexTotal' | 'ebitda' | 'tax' | 'netIncome' | 'cashFlow' | 'openingCash' | 'closingCash'>;
    if (isA && a) {
      const sales = salesOf(a), opex = {} as Record<OpexKey, number>, est: OpexKey[] = [];
      for (const l of OPEX_LINES) { const v = sumGl(a, l.gl); if (v > 0) opex[l.key] = v; else { opex[l.key] = assumed[l.key]; if (assumed[l.key] > 0) est.push(l.key); } }
      const refunds = d(a.gl['4900']), production = sumGl(a, ['5000', '5100']), shipping = d(a.gl['5200']), commissions = d(a.gl['6010']);
      m = { month: `${key}-01`, n, year, kind: 'A', k: 0, orders: a.orders, orderValue: a.orders ? sales / a.orders : 0, sales, refunds, production, shipping, commissions, processing: 0,
        grossProfit: sales - refunds - production - shipping - commissions, opex, opexEstimated: est, investorReturns: d(a.investor_returns_cents), raises: d(a.investor_capital_cents), oneTime };
    } else {
      const orders = base.orders * (1 + inp.ordersGrowth) ** k, orderValue = base.orderValue * g(inp.valueGrowth), sales = orders * orderValue;
      const refunds = sales * base.refundPct, production = sales * base.productionPct, shipping = sales * base.shippingPct, commissions = sales * base.commissionPct, processing = sales * inp.processingPct;
      m = { month: `${key}-01`, n, year, kind: 'F', k, orders, orderValue, sales, refunds, production, shipping, commissions, processing,
        grossProfit: sales - refunds - production - shipping - commissions - processing, opex: assumed, opexEstimated: [], investorReturns: investorsOnFile(investors, key) + planned, raises, oneTime };
    }
    const opexTotal = Object.values(m.opex).reduce((s, v) => s + v, 0);
    const ebitda = m.grossProfit - opexTotal;
    const tax = Math.max(0, ebitda - m.investorReturns) * inp.taxRate;
    const netIncome = ebitda - m.investorReturns - tax;
    const cashFlow = netIncome + m.raises - m.oneTime;
    const opening = cash;
    cash += cashFlow;
    months.push({ ...m, opexTotal, ebitda, tax, netIncome, cashFlow, openingCash: opening, closingCash: cash });
  }
  let breakEven: string | null = null;
  for (let i = months.length - 1; i >= 0; i--) { if (months[i]!.ebitda >= 0) breakEven = months[i]!.month; else break; }
  const low = months.reduce<{ month: string; cash: number } | null>((lo, x) => (!lo || x.closingCash < lo.cash ? { month: x.month, cash: x.closingCash } : lo), null);
  if (low && low.cash < 0) warnings.push(`Cash goes below zero (lowest ${Math.round(low.cash).toLocaleString('en-CA')} dollars in ${longMonth(low.month)}): plan a raise or cut costs before then.`);
  if (!base.month) warnings.push('No complete month of actuals yet: the forecast starts from the fallback figures until the first month ends.');
  const years: ProFormaYear[] = [];
  for (let y = 1; y <= Math.ceil(horizon / 12); y++) {
    const ms = months.filter((x) => x.year === y);
    if (!ms.length) continue;
    const s = (f: (x: ModelMonth) => number) => ms.reduce((t, x) => t + f(x), 0);
    const sales = s((x) => x.sales), gp = s((x) => x.grossProfit);
    years.push({ year: y, from: ms[0]!.month, to: ms[ms.length - 1]!.month, actualMonths: ms.filter((x) => x.kind === 'A').length, orders: s((x) => x.orders), sales, grossProfit: gp,
      opex: s((x) => x.opexTotal), ebitda: s((x) => x.ebitda), investorReturns: s((x) => x.investorReturns), tax: s((x) => x.tax), netIncome: s((x) => x.netIncome), raises: s((x) => x.raises),
      cashFlow: s((x) => x.cashFlow), closingCash: ms[ms.length - 1]!.closingCash, grossMargin: sales ? gp / sales : 0 });
  }
  return { base, months, years, breakEven, cashLow: low, latestActual: months.filter((x) => x.kind === 'A').pop()?.month ?? null, warnings };
}

/** Saved assumptions over the defaults, each field checked; anything unreadable keeps its default. */
export function readInputs(saved: unknown): Inputs {
  const s = (saved && typeof saved === 'object' ? saved : {}) as Record<string, unknown>;
  const out: Inputs = { ...DEFAULT_INPUTS, hires: [], raises: [], oneTime: [] };
  const o = out as unknown as Record<string, unknown>;
  const num = (k: keyof Inputs, nullable = false) => {
    if (!(k in s)) return;
    const v = s[k];
    if (v === null || v === '') { if (nullable) o[k] = null; return; }
    const n = Number(v);
    if (Number.isFinite(n)) o[k] = n;
  };
  for (const k of ['ordersGrowth', 'valueGrowth', 'processingPct', 'costGrowth', 'staff', 'software', 'marketing', 'rent', 'other', 'investorRate', 'lockupMonths', 'taxRate', 'openingCash'] as const) num(k);
  for (const k of ['ordersStart', 'orderValue', 'refundPct', 'productionPct', 'shippingPct', 'commissionPct'] as const) num(k, true);
  if (typeof s.launchMonth === 'string' && /^\d{4}-\d{2}$/.test(s.launchMonth)) out.launchMonth = s.launchMonth;
  const mon = (v: unknown) => (typeof v === 'string' && /^\d{4}-\d{2}/.test(v) ? v.slice(0, 7) : null);
  const list = <T,>(k: string, f: (x: Record<string, unknown>) => T | null): T[] => Array.isArray(s[k]) ? (s[k] as unknown[]).map((x) => (x && typeof x === 'object' ? f(x as Record<string, unknown>) : null)).filter((x): x is T => x !== null) : [];
  out.hires = list<Hire>('hires', (x) => { const m = mon(x.start), a = Number(x.monthly); return m && Number.isFinite(a) ? { role: String(x.role ?? 'Hire').slice(0, 80), monthly: a, start: m } : null; });
  out.raises = list<Raise>('raises', (x) => { const m = mon(x.month), a = Number(x.amount); return m && Number.isFinite(a) && a > 0 ? { month: m, amount: a } : null; });
  out.oneTime = list<OneTime>('oneTime', (x) => { const m = mon(x.month), a = Number(x.amount); return m && Number.isFinite(a) && a > 0 ? { label: String(x.label ?? 'One-time cost').slice(0, 80), month: m, amount: a } : null; });
  return out;
}

/** The form's fields to saved assumptions (blank keeps the actual month or the default). */
export const INPUT_FIELDS: Array<{ key: keyof Inputs; label: string; hint: string; nullable?: boolean }> = [
  { key: 'launchMonth', label: 'First month of the model (YYYY-MM)', hint: 'Month 1 of the sheets' },
  { key: 'ordersStart', label: 'Orders a month to start from', hint: 'Blank: the last complete month', nullable: true },
  { key: 'ordersGrowth', label: 'Order growth a month (0.05 = 5%)', hint: '' },
  { key: 'orderValue', label: 'Order value before tax (CA$)', hint: 'Blank: the last complete month', nullable: true },
  { key: 'valueGrowth', label: 'Order value growth a year', hint: '' },
  { key: 'refundPct', label: 'Refunds (share of sales)', hint: 'Blank: the last complete month', nullable: true },
  { key: 'productionPct', label: 'Blanks and print shops (share of sales)', hint: 'Blank: the last complete month', nullable: true },
  { key: 'shippingPct', label: 'Shipping (share of sales)', hint: 'Blank: the last complete month', nullable: true },
  { key: 'commissionPct', label: 'Partner commissions (share of sales)', hint: 'Blank: the last complete month', nullable: true },
  { key: 'processingPct', label: 'Card processing (share of sales)', hint: '' },
  { key: 'costGrowth', label: 'Cost growth a year', hint: '' },
  { key: 'staff', label: 'Staff a month (CA$)', hint: '' },
  { key: 'software', label: 'Software a month (CA$)', hint: '' },
  { key: 'marketing', label: 'Marketing a month (CA$)', hint: '' },
  { key: 'rent', label: 'Rent a month (CA$)', hint: '' },
  { key: 'other', label: 'Other a month (CA$)', hint: '' },
  { key: 'investorRate', label: 'Return on planned raises a year', hint: '' },
  { key: 'lockupMonths', label: 'Lockup months of planned raises', hint: '' },
  { key: 'taxRate', label: 'Income tax rate', hint: '' },
  { key: 'openingCash', label: 'Cash at the start (CA$)', hint: '' }
];
