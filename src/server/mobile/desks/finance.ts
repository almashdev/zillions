import 'server-only';
import { GIFT_ACTS, GIFT_OFF, GIFT_PURPOSE, GIFT_RESEND, GIFT_SHOW, GIFT_VOID, giftBadge, giftDoes, giftLine, giftMore, giftNone, giftOwed, type GiftDesk } from '@/lib/gift-cards';
import { CHARGES, CHARGE_STATUS, chargeWords, type ShopCharge } from '@/features/shop/charges';
import { actionWords, fillScript, progressWords, waitsOn, type Track } from '@almash/kit/steps';
import type { BankReceiptData } from '@almash/kit/payments/BankReceipts';
import { INPUT_FIELDS, OPEX_LINES, readInputs, runModel } from '@/features/investors/model';
import { VIEWS, ledgerQuery, ledgerTables } from '@/features/money/ledger';
import { JOB_STATUS, METHOD, PAYOUT_STATUS, PROVINCES, REWARD_STATUS, SHOP_STATUS, type Referrals } from '@/features/shop/labels';
import { missingWords, paidByWords, receiptWord, type Expense, type ExpenseExtras } from '@/features/money/expenses';
import type { Statement } from '@/features/shop/StatementView';
import { dueOn, STATUS, type Investment, type InvestorSettings, type ModelData } from '@/server/investors';
import { setting } from '../../settings';
import type { DBlock, DField } from '@/features/mobile/desk';
import type { Builder } from './kit';
import { act, cad, closed, count, input, join, read, row, text, tone, when, words } from './kit';
import { dataCheckCard, type Issue } from './queues';
import { meetingBlocks, shopPapers, shopTerms } from './terms';
import type { ShopAgreement, ShopFees } from '@/server/fulfilment';
import type { ShopDocument } from '@/features/shop/documents';
import { longDay, longMonth } from '@/lib/clock';
import { isoDay } from '@almash/kit/time';

// Money, accounting, investors, partners and print shops. Each follows its site page (src/app/staff/<name>/page.tsx).
const UUID = /^[0-9a-f-]{36}$/;
const monthOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-01`;
const dollars = (c: number | undefined | null) => (c === undefined || c === null ? '' : (c / 100).toFixed(2));
const usd = (n: number) => (n < 0 ? `(${Math.round(-n).toLocaleString('en-CA')})` : Math.round(n).toLocaleString('en-CA'));

// ---- money
interface Line { gl: string; label: string; side: 'in' | 'out' | 'tax'; cents: number; count: number }
interface MoneyView extends ExpenseExtras {
  month: string; status: 'live' | 'draft' | 'final'; finalised_at: string | null;
  statement: { lines: Line[]; in_cents: number; out_cents: number; tax_cents: number };
  reconcile: { orders_checked: number; order_mismatches: Array<{ number: string; id: string }>; unlinked_payments: number; failed_payouts: number; payout_lines: number;
    payout_unmatched: Array<{ balance_txn: string; category: string; gross_cents: number; paid_out_on: string; intent_ref: string | null }>; payout_fee_cents: number; payout_files: Array<{ name: string; lines: number; at: string }> };
  fee_check: { orders_checked: number; problems: Array<{ kind: string; ref: string; detail: string }> };
  expenses: Expense[];
  categories: Array<{ slug: string; label: string; gl: string }>; accounts: Array<{ code: string; name: string }>; months: Array<{ month: string; status: string }>;
}
/** The bank's emails about e-Transfers (src/features/money/BankReceiptsCard.tsx): what waits for a person. Nothing is recorded by itself. */
const etransferCard = (e: BankReceiptData): DBlock[] => !e.waiting.length && !e.settled.length ? [] : [{ t: 'card', title: 'e-Transfers', tone: e.waiting.length ? 'next' : undefined, blocks: [
  text('Every e-Transfer waits for a person. Accept it at the bank first.', true),
  { t: 'list', empty: 'No e-Transfer waits.', rows: e.waiting.map((r) => row(r.id, `${cad(r.amount_cents)}${r.sender ? ` from ${r.sender}` : ''}`, { detail: join(when(r.at), r.memo ? `message: ${r.memo}` : 'no message', r.bank_reference, r.why, r.verified ? null : 'Check the bank account first'),
    path: r.url?.split('#')[0], acts: [
      ...(e.open.length ? [act('bank_receipt_settle', `Record ${cad(r.amount_cents)}`, { fields: { id: r.id, do: 'record' }, money: true, confirm: 'Did you accept it, and is the money in the bank account?', done: 'Recorded. The customer gets the receipt.', inputs: [input('item', 'What it pays', { kind: 'select', required: true, value: r.item ?? undefined, options: e.open.map((o) => ({ value: o.item, label: join(o.number, o.name, `${cad(o.owed_cents)} owed`) })) })] })] : []),
      act('bank_receipt_settle', 'Close without recording', { fields: { id: r.id, do: 'ignore' }, money: true, quiet: true, done: 'Closed.', inputs: [input('note', 'Why', { required: true, max: 500 })] })] })) }] }];
const RECEIPT: DField = { name: 'file', label: 'Receipt: a PDF or a photo', kind: 'file', hint: 'pdf, png, jpg' };
/** The expenses of the month as the site's ExpensesCard shows them: what is missing, a new one, each with its receipt, what is owed to staff, and the bills that come back. */
function expenseCards(d: MoneyView): DBlock[] {
  const open = d.status !== 'final', missing = missingWords(d.missing), cats = input('category', 'Category', { kind: 'select', value: d.categories[0]?.slug, options: d.categories.map((c) => ({ value: c.slug, label: `${c.label} (${c.gl})` })) });
  const sent: DField = input('sent', 'It left the bank account', { kind: 'check', required: true }), ref = input('reference', 'e-Transfer reference', { required: true, max: 60 });
  return [
    { t: 'card', title: 'Expenses', tone: missing ? 'next' : undefined, blocks: [
      ...(missing ? [text(`Missing: ${missing}.`, false, 'warn')] : []),
      ...(open ? [{ t: 'form' as const, act: act('expense_add', 'Add the expense', { money: true, done: 'Added.', inputs: [input('spent_on', 'Date paid', { kind: 'date', required: true }), cats,
        input('amount', 'Amount in dollars', { kind: 'number', required: true, hint: '49.95' }), input('tax', 'GST/HST inside (optional)', { kind: 'number', hint: '5.75' }), input('vendor', 'Paid to', { required: true, max: 120 }),
        input('paid_by', 'Who paid', { kind: 'select', value: '', options: [{ value: '', label: 'The company' }, ...d.people.map((p) => ({ value: p.id, label: p.name }))] }), input('note', 'Note (optional)', { max: 300 }), RECEIPT] }) }] : []),
      { t: 'list', empty: 'No expenses this month.', rows: d.expenses.map((e) => row(e.id, `${e.vendor}${e.note ? `: ${e.note}` : ''}`, { detail: join(`${longDay(e.spent_on)}, ${e.category} (${e.gl})`, paidByWords(e), `receipt: ${receiptWord(e)}`), trailing: cad(e.amount_cents), badge: e.receipt_due ? { text: 'No receipt', tone: 'warn' } : undefined,
        acts: [act('expense_receipt', e.receipt ? 'Replace the receipt' : 'Add the receipt', { fields: { id: e.id }, quiet: true, inputs: [{ ...RECEIPT, required: true }] }),
          ...(e.receipt ? [] : [act('expense_receipt_set', e.no_receipt ? 'It needs a receipt after all' : 'There is no receipt', { fields: { id: e.id, do: 'none' }, quiet: true, done: 'Saved.' })]),
          ...(open && !e.repaid_on ? [act('expense_remove', 'Remove', { fields: { id: e.id }, money: true, confirm: 'Remove this expense?', quiet: true, done: 'Removed.' })] : [])] })) },
      ...(d.expenses.some((e) => e.receipt) ? [{ t: 'links' as const, items: d.expenses.filter((e) => e.receipt).slice(0, 20).map((e) => ({ label: `Receipt ${longDay(e.spent_on)}, ${e.vendor}`, file: 'expense_receipt', query: { id: e.id } })) }] : [])] },
    ...(d.owed_people.length || d.repays.length ? [{ t: 'card' as const, title: 'Owed to staff', tone: d.owed_people.length ? 'next' as const : undefined, blocks: [text('What they paid out of their own pocket. Send it from the bank, then record it here. Nothing is sent from here.', true),
      { t: 'list' as const, empty: '', rows: [...d.owed_people.map((p) => row(p.id, p.name, { detail: `${count(p.count, 'expense')}, the oldest of ${longDay(p.since)}`, trailing: cad(p.cents), acts: [act('expense_repay', `Record ${cad(p.cents)} paid back`, { fields: { staff: p.id, amount: dollars(p.cents) }, money: true, inputs: [ref, sent] })] })),
        ...d.repays.map((r) => row(r.id, `Paid back to ${r.name}`, { detail: join(longDay(r.on), `reference ${r.ref}`), trailing: cad(r.cents), acts: [act('expense_repay', 'It was not sent: take it off', { fields: { do: 'undo', id: r.id }, money: true, quiet: true, confirm: 'Take this off? The amount is owed again.' })] }))] }] }] : []),
    { t: 'card', title: 'Bills that come back', blocks: [
      { t: 'list', empty: 'None yet. Add a bill you pay each month or year, and one press adds it to the expenses.', rows: d.repeats.map((r) => row(r.id, r.vendor, { detail: join(`each ${r.every}`, r.category, r.active && `next ${longDay(r.next_on)}`, r.note), trailing: cad(r.amount_cents), badge: !r.active ? { text: 'Stopped', tone: 'accent' } : r.due ? { text: 'Due', tone: 'warn' } : undefined,
        acts: [...(r.active && r.due ? [act('expense_repeat_act', 'Add it', { fields: { id: r.id, do: 'add', next_on: r.next_on }, money: true, inputs: [input('amount', 'Amount this time', { kind: 'number', value: dollars(r.amount_cents) })] }), act('expense_repeat_act', 'Skip this one', { fields: { id: r.id, do: 'skip', next_on: r.next_on }, money: true, quiet: true })] : []),
          act('expense_repeat_act', r.active ? 'Stop it' : 'Start it again', { fields: { id: r.id, do: r.active ? 'stop' : 'start' }, money: true, quiet: true })] })) },
      { t: 'buttons', acts: [act('expense_repeat_act', 'Add a bill that comes back', { fields: { do: 'new' }, money: true, quiet: true, inputs: [input('vendor', 'Paid to', { required: true, max: 120 }), cats, input('amount', 'Amount in dollars', { kind: 'number', required: true }), input('tax', 'GST/HST inside (optional)', { kind: 'number' }),
        input('every', 'How often', { kind: 'select', value: 'month', options: [{ value: 'month', label: 'Each month' }, { value: 'year', label: 'Each year' }] }), input('next_on', 'Next paid on', { kind: 'date', required: true, value: d.today }), input('note', 'Note (optional)', { max: 300 })] })] }] }
  ];
}
const STATE: Record<string, string> = { live: 'so far', draft: 'draft, waiting for Admin', final: 'final' };
export const money: Builder = async ({ staff, path, query }) => {
  if (!['admin', 'finance'].includes(staff.role)) return null;
  const month = /^\d{4}-\d{2}-01$/.test(query.get('month') ?? '') ? query.get('month')! : monthOf(new Date());
  const [d, e] = await Promise.all([read<MoneyView>(staff, 'staff_read', 'money', { month }), read<BankReceiptData>(staff, 'staff_read', 'bank_receipts')]);
  if (!d || !e) return closed(path, 'Money');
  const r = d.reconcile;
  const bad = r.order_mismatches.length || r.unlinked_payments || r.failed_payouts;
  const blocks: DBlock[] = [
    ...etransferCard(e),
    { t: 'card', title: `${longMonth(month)}: ${STATE[d.status]}`, blocks: [
      { t: 'table', head: ['Account', 'Line', 'Items', 'In', 'Out'], rows: d.statement.lines.map((l) => [l.gl, l.label, String(l.count), l.side === 'in' ? cad(l.cents) : l.side === 'tax' ? `(${cad(l.cents)})` : '', l.side === 'out' ? cad(l.cents) : '']) },
      text(`In ${cad(d.statement.in_cents)}, out ${cad(d.statement.out_cents)}, net ${cad(d.statement.in_cents - d.statement.out_cents)}. The money in includes ${cad(d.statement.tax_cents)} of sales tax owed to the tax offices. This is cash for the month, not profit.`, true),
      { t: 'links', items: [{ label: 'Statement CSV', file: 'money_export', query: { month } }, { label: 'Expenses CSV', file: 'money_export', query: { month, what: 'expenses' } }, { label: 'Statement PDF', file: 'money_pdf', query: { month } },
        { label: 'Company model', path: '/staff/money/model' }, { label: 'Accounting', path: '/staff/accounting' }] },
      ...(staff.role === 'admin' && d.status !== 'final' && month < monthOf(new Date()) ? [{ t: 'buttons' as const, acts: [act('statement_finalise', 'Finalise this month', { fields: { month }, money: true, confirm: 'Finalise this month? It takes no more expenses.', done: 'Final. The month takes no more expenses.' })] }] : [])] },
    { t: 'card', title: 'Checks', tone: bad ? 'next' : undefined, blocks: [
      text(`${count(r.orders_checked, 'order')} paid this month. ${r.order_mismatches.length === 0 ? 'All tie to their payments.' : `${r.order_mismatches.length} ${r.order_mismatches.length === 1 ? 'does' : 'do'} not tie.`}`, false, r.order_mismatches.length ? 'bad' : 'ok'),
      ...(r.order_mismatches.length ? [{ t: 'links' as const, items: r.order_mismatches.map((m) => ({ label: m.number, path: `/staff/orders/${m.id}` })) }] : []),
      text(r.unlinked_payments === 0 ? 'No payment from the provider is waiting for its order.' : `${count(r.unlinked_payments, 'payment')} from the provider ${r.unlinked_payments === 1 ? 'has' : 'have'} no order yet.`, true, r.unlinked_payments ? 'bad' : undefined),
      text(r.failed_payouts === 0 ? 'No print shop payout has failed.' : `${count(r.failed_payouts, 'print shop payout')} failed.`, true, r.failed_payouts ? 'bad' : undefined),
      ...(r.failed_payouts ? [{ t: 'links' as const, items: [{ label: 'Open Payouts', path: '/staff/payouts' }] }] : [])] },
    { t: 'card', title: 'Fee check', tone: d.fee_check.problems.length ? 'next' : undefined, blocks: [
      text(`${count(d.fee_check.orders_checked, 'order')} paid this month checked against the tax rates, the shipping rule, the print shop payouts, the partner commission rates and the expected card fee.`, true),
      d.fee_check.problems.length === 0 ? text('Every fee matches its rule.', false, 'ok') : { t: 'table', head: ['Kind', 'Ref', 'Detail'], rows: d.fee_check.problems.slice(0, 30).map((x) => [words(x.kind), x.ref, x.detail]) }] },
    { t: 'card', title: 'Payout files', tone: r.payout_unmatched.length ? 'next' : undefined, blocks: [
      text(r.payout_lines === 0 ? 'No payout file lines for this month yet.' : `${count(r.payout_lines, 'line')} this month, ${cad(r.payout_fee_cents)} in fees.`),
      ...(r.payout_lines > 0 ? [r.payout_unmatched.length === 0 ? text('Every charge and refund ties to a payment.', false, 'ok') : { t: 'table' as const, head: ['Paid out', 'Kind', 'Amount', 'Ref'], rows: r.payout_unmatched.slice(0, 20).map((u) => [u.paid_out_on, u.category, cad(u.gross_cents), u.intent_ref ?? u.balance_txn]) }] : []),
      ...(r.payout_files.length ? [text(`Last imported: ${r.payout_files.map((f) => `${f.name} (${count(f.lines, 'line')})`).join(', ')}`, true)] : []),
      { t: 'buttons', acts: [act('payout_file_import', 'Import a payout file', { quiet: true, money: true, inputs: [{ name: 'file', label: 'Itemized payout report (CSV)', kind: 'file', hint: 'csv', required: true }] })] }] },
    ...expenseCards(d),
    { t: 'card', title: 'Ledger accounts', blocks: [{ t: 'table', head: ['Code', 'Name'], rows: d.accounts.map((a) => [a.code, a.name]) }] }
  ];
  return { path, title: 'Money', kicker: 'Finance', purpose: 'One month of money in and out. A final month takes no more changes.', live: ['money', 'orders'], up: '/staff',
    chips: [{ label: 'Month before', path: `/staff/money?month=${monthOf(new Date(new Date(`${month}T12:00:00`).setMonth(new Date(`${month}T12:00:00`).getMonth() - 1)))}` }, { label: 'This month', path: '/staff/money' },
      ...d.months.slice(0, 12).map((m) => ({ label: `${longMonth(m.month)} (${m.status})`, path: `/staff/money?month=${m.month}`, on: m.month === month }))], blocks };
};

// ---- company model
export const model: Builder = async ({ staff, path }) => {
  if (!['admin', 'finance'].includes(staff.role)) return null;
  const d = await read<ModelData>(staff, 'staff_read', 'finance_model');
  if (!d) return closed(path, 'Company model');
  const inputs = readInputs(d.inputs);
  const m = runModel(d.actuals, inputs, d.investors);
  const val = (v: unknown) => (v === null || v === undefined ? '' : String(v));
  const years: Array<[string, (y: (typeof m.years)[number]) => string]> = [['Orders', (y) => usd(y.orders)], ['Sales', (y) => usd(y.sales)], ['Gross profit', (y) => usd(y.grossProfit)], ['Gross margin', (y) => `${(y.grossMargin * 100).toFixed(1)}%`],
    ['Operating costs', (y) => usd(y.opex)], ['EBITDA', (y) => usd(y.ebitda)], ['Investor returns', (y) => usd(y.investorReturns)], ['Net income', (y) => usd(y.netIncome)], ['Closing cash', (y) => usd(y.closingCash)]];
  const shown = m.months.slice(0, 24);
  const blocks: DBlock[] = [
    text(`Starting from ${m.base.month ? longMonth(m.base.month) : 'estimates (no complete month yet)'}: ${usd(m.base.orders)} orders a month, CA$${usd(m.base.orderValue)} an order, blanks and print shops ${(m.base.productionPct * 100).toFixed(1)}% of sales. Break-even month: ${m.breakEven ? longMonth(m.breakEven) : 'not within five years'}.`),
    ...m.warnings.map((w) => text(w, false, 'warn')),
    { t: 'links', items: [{ label: 'Download the model (Excel)', file: 'model_excel' }, { label: 'Money', path: '/staff/money' }] },
    { t: 'card', title: 'Pro forma by model year (CA$)', blocks: [{ t: 'table', head: ['Line', ...m.years.map((y) => `Year ${y.year}${y.actualMonths ? ` (${y.actualMonths} actual)` : ''}`)], rows: years.map(([l, f]) => [l, ...m.years.map(f)]) }] },
    { t: 'card', title: `Month by month, the first ${shown.length} months (CA$)`, blocks: [{ t: 'table', head: ['Month', 'Figures', 'Orders', 'Sales', 'Gross profit', ...OPEX_LINES.map((l) => l.label), 'EBITDA', 'Investor returns', 'Cash at the end'],
      rows: shown.map((x) => [longMonth(x.month), x.kind === 'F' ? 'Forecast' : 'Actual', usd(x.orders), usd(x.sales), usd(x.grossProfit), ...OPEX_LINES.map((l) => `${usd(x.opex[l.key])}${x.opexEstimated.includes(l.key) ? '*' : ''}`), usd(x.ebitda), usd(x.investorReturns), usd(x.closingCash)]) }, text('* No expense recorded that month: the assumption is shown.', true)] },
    staff.role === 'admin'
      ? { t: 'card', title: 'Assumptions', blocks: [{ t: 'form', act: act('model_form', 'Save the assumptions', { done: 'Saved. The sheets use the new assumptions.', inputs: [
        ...INPUT_FIELDS.map((f) => input(f.key, `${f.label}${f.hint ? ` (${f.hint})` : ''}`, { kind: /YYYY|growth|at the start \(/.test(f.label) ? 'text' : 'number', value: val(inputs[f.key as keyof typeof inputs]) })),   // the number keys have no dash and no minus
        ...(['hires', 'raises', 'oneTime'] as const).map((k) => input(k, k === 'hires' ? 'Hires, like [{"role":"Production","monthly":2500,"start":"2027-04"}]' : k === 'raises' ? 'Planned raises, like [{"month":"2027-03","amount":25000}]' : 'One-time costs, like [{"label":"Press","month":"2027-05","amount":8000}]',
          { kind: 'long', value: inputs[k].length ? JSON.stringify(inputs[k]) : '' }))] }) }] }
      : { t: 'card', title: 'Assumptions', blocks: [{ t: 'kv', rows: INPUT_FIELDS.map((f) => [f.label, val(inputs[f.key as keyof typeof inputs]) || 'from the actuals']) }] }
  ];
  return { path, title: 'Company model', kicker: 'Finance', purpose: 'Actual months, then a five-year forecast.', up: '/staff/money', blocks };
};

// ---- accounting
type R = Record<string, unknown>;
export const accounting: Builder = async ({ staff, path, query }) => {
  if (!['admin', 'finance'].includes(staff.role)) return null;
  const q = ledgerQuery({ view: query.get('view'), from: query.get('from'), to: query.get('to'), account: query.get('account') });
  const d = await read<R>(staff, 'staff_read', 'accounting', q);
  if (!d) return closed(path, 'Accounting');
  const view = q.view;
  const asOf = view === 'tb' || view === 'bs' || view === 'payouts';
  const accounts = Array.isArray(d.accounts) ? (d.accounts as Array<{ code: string; name: string }>) : [];
  const periods = Array.isArray(d.periods) ? (d.periods as Array<{ month: string; by: string | null }>) : [];
  const qs = (k: string) => new URLSearchParams({ view: k, from: String(d.from ?? ''), to: String(d.to ?? '') }).toString();
  const fq: Record<string, string> = { view, from: String(d.from ?? ''), to: String(d.to ?? ''), ...('account' in q && q.account ? { account: q.account } : {}) };
  const blocks: DBlock[] = [
    { t: 'card', title: 'Period', blocks: [text(asOf ? `As of ${longDay(String(d.to ?? ''))}` : `${longDay(String(d.from ?? ''))} to ${longDay(String(d.to ?? ''))}`), { t: 'form', act: act('go_search', 'Show', { go: true, fields: { path: '/staff/accounting', view }, inputs: [
      ...(asOf ? [] : [input('from', 'From', { kind: 'date', value: String(d.from ?? '') })]), input('to', asOf ? 'As of' : 'To', { kind: 'date', value: String(d.to ?? '') }),
      ...(view === 'gl' ? [input('account', 'Account (blank: all)', { value: query.get('account') ?? '', max: 4 })] : [])] }) },
    { t: 'links', items: [{ label: 'Download CSV', file: 'accounting_export', query: { ...fq, format: 'csv' } }, { label: 'Download PDF', file: 'accounting_export', query: { ...fq, format: 'pdf' } }] }] }
  ];
  if (Number(d.problems) > 0) blocks.unshift(text(`${Number(d.problems)} money events could not be posted. They are on the To-do list for Finance; fix them before closing the month.`, false, 'bad'));
  for (const x of ledgerTables(d)) blocks.push({ t: 'card', title: x.title, blocks: [x.rows.length ? { t: 'table', head: x.head, rows: x.rows } : text('Nothing in this period.', true)] });
  if (view === 'journal') {
    const lines = [1, 2, 3, 4];
    const opts = [{ value: '', label: 'None' }, ...accounts.map((a) => ({ value: a.code, label: `${a.code} ${a.name}` }))];
    blocks.push(
      { t: 'card', title: 'Write a manual entry', blocks: [text('For what Zillions does not post itself: a remittance to the CRA, a transfer between accounts, an opening balance, a bill paid outside the expenses. Debits must equal credits. Entries are never changed; reverse one instead.', true),
        { t: 'form', act: act('ledger_entry', 'Post the entry', { money: true, done: 'Posted.', inputs: [input('posted_on', 'Date', { kind: 'date' }), input('memo', 'What it is for', { required: true, max: 300 }), input('ref', 'Reference (optional)', { max: 80 }),
          ...lines.flatMap((i): DField[] => [input(`account_${i}`, `Account ${i}`, { kind: 'select', value: '', options: opts }), input(`debit_${i}`, `Debit ${i}`, { kind: 'number' }), input(`credit_${i}`, `Credit ${i}`, { kind: 'number' })])] }) }] },
      { t: 'card', title: 'Reverse a manual entry', blocks: [{ t: 'form', act: act('ledger_entry', 'Reverse it', { money: true, fields: { action: 'reverse' }, done: 'Reversed with a new entry.', inputs: [input('id', 'Entry number', { kind: 'number', required: true })] }) }] },
      { t: 'card', title: 'Close a month', blocks: [text('A closed month takes no manual entries; anything Zillions posts for it lands on the first open day after. Close a month once the bank and card provider statements match.', true),
        { t: 'form', act: act('ledger_period', 'Close the month', { money: true, done: 'Closed.', inputs: [input('month', 'Month (any day in it)', { kind: 'date', required: true })] }) },
        text(periods.length === 0 ? 'No month is closed yet.' : `Closed: ${periods.map((p) => `${longMonth(p.month)}${p.by ? ` by ${p.by}` : ''}`).join(', ')}.`, true),
        ...(staff.role === 'admin' && periods.length ? [{ t: 'form' as const, act: act('ledger_period', 'Reopen', { money: true, fields: { action: 'reopen' }, done: 'Reopened.', inputs: [input('month', 'Month', { kind: 'select', value: periods[0]!.month, options: periods.map((p) => ({ value: p.month, label: longMonth(p.month) })) })] }) }] : [])] });
  }
  return { path, title: 'Accounting', kicker: 'Finance', purpose: 'Every money event is posted by itself, within minutes. Amounts are in CAD.', live: ['money', 'orders'], up: '/staff',
    chips: [...Object.entries(VIEWS).map(([k, label]) => ({ label, path: `/staff/accounting?${qs(k)}`, on: k === view })), { label: 'Money', path: '/staff/money' }], blocks };
};

// ---- investors
interface InvRow { id: string; name: string; email: string; status: string; investments: Investment[] }
interface InvView { on: boolean; settings: InvestorSettings; investors: InvRow[]; due: Array<{ investment_id: string; number: string; investor: string; investor_id: string; month: string; return_cents: number; payment_date: string | null }> }
export const investors: Builder = async ({ staff, path }) => {
  if (!['admin', 'finance'].includes(staff.role)) return null;
  const d = await read<InvView>(staff, 'staff_read', 'investors');
  if (!d) return closed(path, 'Investors');
  const s = d.settings;
  const blocks: DBlock[] = [];
  if (!d.on) blocks.push({ t: 'card', title: 'Investors are off', tone: 'next', blocks: [text('Zillions takes no investors yet. An Admin turns this on in Settings, under Investors.')] });
  if (d.on && staff.role === 'admin') blocks.push({ t: 'card', title: 'Add an investor', blocks: [{ t: 'form', act: act('investor_form', 'Add the investor', { done: 'Added.', inputs: [input('name', 'Full name', { required: true, max: 120 }), input('email', 'Email', { kind: 'email', required: true }), input('phone', 'Phone (optional)', { max: 30 })] }) }] });
  if (d.due.length) blocks.push({ t: 'card', title: `Returns to pay (${d.due.length})`, tone: 'next', blocks: [{ t: 'list', empty: '', rows: d.due.map((r) => row(r.investment_id + r.month, `${r.investor}, ${r.number}`, { detail: `${longMonth(r.month)}, ${dueOn(r.payment_date)}`, trailing: cad(r.return_cents), path: `/staff/investors/${r.investor_id}`,
    acts: [act('investor_return_pay', 'Record the payment', { fields: { investment_id: r.investment_id, month: r.month }, money: true, done: 'Recorded. The investor is emailed.', inputs: [input('reference', 'Transfer reference', { required: true, max: 120 })] })] })) }] });
  blocks.push({ t: 'list', title: 'Register', search: true, empty: 'No investors yet.', rows: d.investors.map((v) => row(v.id, v.name, { path: `/staff/investors/${v.id}`, detail: v.investments.map((i) => `${i.number} ${STATUS[i.status] ?? i.status}`).join(', ') || 'No investments',
    trailing: `${cad(v.investments.filter((i) => i.status === 'active').reduce((t, i) => t + i.invested_now_cents, 0))}, owing ${cad(v.investments.reduce((t, i) => t + i.owing_cents, 0))}`, badge: v.status !== 'active' ? { text: 'closed', tone: 'warn' } : undefined })) });
  return { path, title: 'Investors', kicker: 'Finance', purpose: `${s.yearly_bps / 100}% a year after ${s.lockup_months} months, paid on day ${s.payment_day} of the next month.`, up: '/staff', blocks };
};

interface Investor { id: string; name: string; email: string; phone: string | null; status: string; created_at: string; investments: Investment[] }
const howPaid = (i: Investment) => (i.reinvest_months === null ? 'reinvested' : i.reinvest_months === 0 ? 'paid monthly' : `reinvested ${i.reinvest_months} months, then paid`);
export const investor: Builder = async ({ staff, path, segs }) => {
  if (!['admin', 'finance'].includes(staff.role)) return null;
  const id = segs[0]!;
  if (!UUID.test(id)) return null;
  const v = await read<Investor | null>(staff, 'staff_read', 'investor', { id });
  if (!v) return null;
  const admin = staff.role === 'admin';
  const blocks: DBlock[] = v.investments.length === 0 ? [{ t: 'card', title: 'Investments', blocks: [text('No investments yet.', true)] }] : v.investments.map((i): DBlock => ({ t: 'card', title: `${i.number}: ${cad(i.amount_cents)}, ${STATUS[i.status] ?? i.status}`, tone: i.status === 'signed' ? 'next' : undefined, blocks: [
    { t: 'kv', rows: [['Terms', `${i.yearly_bps / 100}% a year, ${i.lockup_months} months lockup, ${howPaid(i)}, paid on day ${i.payment_day}`], ['Investment Date', i.invested_on ?? 'When the money arrives'], ['Lockup ends', i.lockup_end ?? ''],
      ['Invested now', cad(i.invested_now_cents)], ['Returns earned', cad(i.earned_cents)], ['Paid', cad(i.paid_cents)], ['Owing', cad(i.owing_cents)]] },
    { t: 'buttons', acts: [
      ...(admin && (i.status === 'draft' || i.status === 'sent') ? [act('investment_send', i.status === 'draft' ? 'Send the agreement to sign' : 'Send a new sign link', { fields: { id: i.id }, done: 'The agreement is on its way to the investor to sign.' })] : []),
      ...(i.status === 'signed' ? [act('investment_received', 'Record the money received', { fields: { id: i.id }, money: true, done: 'Recorded. The lockup runs from that day.', inputs: [input('received_on', 'Day it arrived', { kind: 'date', required: true }), input('reference', 'Transfer reference', { required: true, max: 120 })] })] : []),
      ...(admin && (i.status === 'draft' || i.status === 'sent') ? [act('investment_close', 'Void', { fields: { id: i.id }, money: true, quiet: true, confirm: 'Void this investment?', done: 'Voided.' })] : []),
      ...(admin && i.status === 'active' ? [act('investment_close', 'End the investment', { fields: { id: i.id }, money: true, quiet: true, done: 'Ended. Returns stop after that day.', inputs: [input('ended_on', 'Last day', { kind: 'date', required: true })] })] : [])] },
    ...(i.returns.length ? [{ t: 'table' as const, head: ['Month', 'At start', 'Return', 'How'], rows: i.returns.map((r) => [`${longMonth(r.month)}${r.days < r.days_in_month ? ` (${count(r.days, 'day')})` : ''}`, cad(r.opening_cents), cad(r.return_cents), r.mode === 'reinvest' ? 'Reinvested' : r.paid_at ? 'Paid' : dueOn(r.payment_date, 'Due')]) }] : [])] }));
  blocks.push({ t: 'card', title: 'Details', blocks: [{ t: 'kv', rows: [['Email', v.email], ['Phone', v.phone ?? ''], ['Status', v.status], ['On the register since', longDay(v.created_at)]] },
    ...(admin ? [{ t: 'form' as const, act: act('investor_form', 'Save', { fields: { id: v.id }, done: 'Saved.', inputs: [input('phone', 'Phone', { value: v.phone ?? '', max: 30 }), input('status', 'Status', { kind: 'select', value: v.status, options: [{ value: 'active', label: 'Active' }, { value: 'closed', label: 'Closed' }] }), input('new_key', 'Send a new private page link', { kind: 'check' })] }) }] : [])] });
  if (admin && v.status === 'active') blocks.push({ t: 'card', title: 'Add an investment', blocks: [{ t: 'form', act: act('investment_add', 'Add the draft', { fields: { investor_id: v.id }, money: true, done: 'Added as a draft. Send the agreement next.', inputs: [
    input('amount', 'Amount in dollars', { kind: 'number', required: true, hint: '25000' }), input('returns', 'Returns', { kind: 'select', value: 'pay', options: [{ value: 'pay', label: 'Paid monthly' }, { value: 'reinvest', label: 'Reinvested' }, { value: 'switch', label: 'Reinvested 12 months, then paid' }] })] }) }] });
  return { path, title: v.name, kicker: 'Investor', live: ['money'], up: '/staff/investors', blocks };
};

// ---- partners
interface PApp { id: string; name: string; email: string; organisation: string | null; audience: string | null }
interface PRow { id: string; code: string; name: string; kind: string; status: string; commission_pct: number; clicks: number; orders: number; pending_cents: number; approved_cents: number; paid_cents: number }
const partnerInputs = (p?: { name: string; email: string; commission_pct: number; status: string }): DField[] => [
  input('name', 'Name', { value: p?.name, required: !p }), input('email', 'Email', { kind: 'email', value: p?.email, required: !p }),
  ...(p ? [] : [input('code', 'Link code (letters, numbers, dashes)', { required: true }), input('kind', 'Kind', { kind: 'select', value: 'creator', options: ['club', 'agency', 'creator', 'other'].map((k) => ({ value: k, label: k })) })]),
  input('commission_pct', 'Share of each order (percent)', { kind: 'number', value: p ? String(p.commission_pct) : '' }),
  ...(p ? [input('status', 'Status', { kind: 'select', value: p.status, options: ['active', 'paused', 'ended'].map((k) => ({ value: k, label: k })) }), input('new_key', 'Send a new private link', { kind: 'check' })] : [])];
export const partners: Builder = async ({ staff, path }) => {
  if (!['admin', 'finance', 'sales'].includes(staff.role)) return null;
  const [rows, apps, cfg] = await Promise.all([read<PRow[]>(staff, 'staff_read', 'partners', {}).then((r) => r ?? []), read<PApp[]>(staff, 'staff_read', 'partner_applications', {}).then((r) => r ?? []),
    setting<{ cookie_days?: number; approve_days_after_delivery?: number }>('partners').catch(() => ({} as { cookie_days?: number; approve_days_after_delivery?: number }))]);
  const may = staff.role === 'admin' || staff.role === 'finance';
  const blocks: DBlock[] = [];
  if (apps.length) blocks.push({ t: 'card', title: `Applications (${apps.length})`, tone: 'next', blocks: [{ t: 'list', empty: '', rows: apps.map((a) => row(a.id, a.organisation || a.name, { detail: join(a.email, a.audience), path: `/staff/leads/${a.id}` })) }, text('Add the ones you accept below with the same email; mark the lead won or lost on its page.', true)] });
  if (may) blocks.push({ t: 'card', title: 'Add a partner', tone: 'next', blocks: [{ t: 'form', act: act('partner_form', 'Add the partner', { go: true, done: 'Partner added.', inputs: partnerInputs() }) }] });
  blocks.push({ t: 'list', title: 'Partners', search: true, empty: 'No partners yet.', rows: rows.map((p) => row(p.id, p.name, { path: `/staff/partners/${p.id}`, detail: `/r/${p.code}, ${p.kind}, ${p.commission_pct}%, ${count(p.clicks, 'click')}, ${count(p.orders, 'order')}`,
    trailing: `${cad(p.approved_cents)}${p.pending_cents > 0 ? ` (+${cad(p.pending_cents)})` : ''}`, badge: { text: p.status, tone: tone(p.status) } })) });
  return { path, title: 'Partners', kicker: 'Referral partners', purpose: `Orders within ${cfg.cookie_days ?? 30} days of a click count. Approved ${cfg.approve_days_after_delivery ?? 30} days after delivery.`, up: '/staff', blocks };
};

interface Partner { id: string; code: string; name: string; email: string; kind: string; status: string; commission_pct: number; clicks: number; orders: number; pending_cents: number; approved_cents: number; paid_cents: number; created_at: string; feed_on: boolean;
  commissions: Array<{ id: string; order_number: string; order_id: string; order_status: string; base_cents: number; pct: number; amount_cents: number; status: string; created_at: string; paid_reference: string | null }> }
type ChannelKey = { id: string; label: string; hint: string; last_used_at: string | null; uses: number; revoked_at: string | null };
export const partner: Builder = async ({ staff, path, segs }) => {
  if (!['admin', 'finance', 'sales'].includes(staff.role)) return null;
  const id = segs[0]!;
  const p = UUID.test(id) ? await read<Partner>(staff, 'staff_read', 'partner', { id }) : null;
  if (!p) return null;
  const may = staff.role === 'admin' || staff.role === 'finance';
  const [keys, site] = await Promise.all([read<ChannelKey[]>(staff, 'staff_read', 'channel_keys', { partner_id: p.id }).then((r) => r ?? []), setting<{ origin?: string }>('site').catch(() => ({} as { origin?: string }))]);
  const origin = site.origin ?? 'https://zillions.ink';
  const blocks: DBlock[] = [
    { t: 'card', title: 'Totals', blocks: [{ t: 'kv', rows: [['Link', `/r/${p.code}`], ['Email', p.email], ['Share', `${p.commission_pct}%`], ['Clicks', String(p.clicks)], ['Waiting for delivery', cad(p.pending_cents)], ['Approved to pay', cad(p.approved_cents)], ['Paid', cad(p.paid_cents)]] }] },
    ...(may && p.approved_cents > 0 ? [{ t: 'card' as const, title: 'Pay what is approved', tone: 'next' as const, blocks: [text(`Send ${cad(p.approved_cents)} by bank transfer or e-transfer, then record it. The partner is emailed.`),
      { t: 'form' as const, act: act('partner_pay', 'Record payment', { fields: { id: p.id }, money: true, done: 'Recorded. The partner is emailed.', inputs: [input('reference', 'Payment reference', { required: true, max: 120 })] }) }] }] : []),
    { t: 'card', title: 'Orders and commission', blocks: [{ t: 'list', empty: 'No orders yet.', rows: p.commissions.map((c) => row(c.id, `${c.order_number} (${c.order_status})`, { path: `/staff/orders/${c.order_id}`, detail: `${cad(c.amount_cents)}, ${c.pct}% of ${cad(c.base_cents)}. ${when(c.created_at)}${c.paid_reference ? `, paid ${c.paid_reference}` : ''}`, badge: { text: c.status, tone: tone(c.status) } })) }] },
    { t: 'card', title: 'Reseller channel', blocks: [text(`The catalogue with links that credit this partner. ${p.status !== 'active' ? 'It opens once the partner is active.' : p.feed_on ? 'The feed and widget are on.' : 'The feed and widget are off.'}`),
      { t: 'kv', rows: [['Product feed (JSON)', `${origin}/partner-feed/${p.code}`], ['Widget page', `${origin}/partner-widget/${p.code}`]] },
      ...(may ? [{ t: 'buttons' as const, acts: [act('partner_feed_set', p.feed_on ? 'Turn the feed off' : 'Turn the feed on', { fields: { id: p.id, on: p.feed_on ? 'false' : 'true' }, quiet: true, done: 'Changed.' })] }] : []),
      text('Channel API keys: a key reads the catalogue and prices with the header Authorization: Bearer and the key. The partner is emailed when a key is made.', true),
      { t: 'list', empty: 'No keys yet.', rows: keys.map((k) => row(k.id, `${k.label} ending ${k.hint}`, { detail: k.revoked_at ? `Revoked ${when(k.revoked_at)}` : `${k.uses} reads${k.last_used_at ? `, last ${when(k.last_used_at)}` : ''}`,
        acts: may && !k.revoked_at ? [act('channel_key_revoke', 'Revoke', { fields: { id: k.id }, quiet: true, confirm: 'Revoke this key?', done: 'Revoked.' })] : undefined })) },
      ...(may && p.status === 'active' ? [{ t: 'form' as const, act: act('channel_key_form', 'Make a key', { fields: { partner_id: p.id }, inputs: [input('label', 'Label', { required: true, max: 60 })] }) }] : [])] },
    ...(may ? [{ t: 'card' as const, title: 'Change', blocks: [{ t: 'form' as const, act: act('partner_form', 'Save', { fields: { id: p.id }, done: 'Saved.', inputs: partnerInputs(p) }) }] }] : [])
  ];
  if (['admin', 'finance'].includes(staff.role)) blocks.unshift({ t: 'links', items: [{ label: 'New invoice', path: `/staff/invoices/new?who=${p.id}` }] });
  return { path, title: p.name, kicker: `${p.kind}, ${p.status}`, live: ['money'], up: '/staff/partners', blocks };
};

// ---- print shops
interface Shop { first_choice?: boolean; id: string; name: string; status: string; email: string; capabilities: string[]; service_provinces: string[]; capacity_per_day: number; open_pieces: number; address: Record<string, string>; is_test: boolean; created_at: string }
const SHOP_FILTERS: Array<[string, string]> = [['', 'All'], ['applied', 'Applications'], ['approved', 'Setting up'], ['active', 'Active'], ['paused', 'Paused']];
export const printShops: Builder = async ({ staff, path, query }) => {
  const st = query.get('status') ?? '';
  const status = SHOP_FILTERS.some(([k]) => k === st) ? st : '';
  const r = await read<{ rows: Shop[] }>(staff, 'staff_read', 'print_shops', { status });
  if (!r) return closed(path, 'Print shops');
  const blocks: DBlock[] = [{ t: 'list', search: true, empty: 'No print shops here yet.', rows: r.rows.map((s) => row(s.id, `${s.name}${s.is_test ? ' (test)' : ''}`, { path: `/staff/print-shops/${s.id}`,
    detail: `${s.first_choice ? 'First choice. ' : ''}${s.address?.city ?? ''}. ${s.capabilities.map((c) => METHOD[c] ?? c).join(', ') || 'No methods yet'}. ${s.service_provinces.length ? s.service_provinces.join(', ') : 'All Canada'}`, trailing: `${s.open_pieces} of ${s.capacity_per_day}/day`, badge: { text: SHOP_STATUS[s.status] ?? s.status, tone: tone(s.status) } })) }];
  if (staff.role === 'admin') blocks.push({ t: 'card', title: 'Add a print shop', blocks: [{ t: 'form', act: act('print_shop_form', 'Add the shop', { go: true, done: 'Saved.', inputs: [input('name', 'Shop name', { required: true }), input('slug', 'Web name (letters, numbers, dashes)', { required: true }), input('email', 'Owner email', { kind: 'email', required: true })] }) }] });
  return { path, title: 'Print shops', kicker: 'Production', purpose: 'Active once approved, signed, and complete with methods, rates and address.', live: ['fulfilment'], up: '/staff',
    chips: SHOP_FILTERS.map(([k, t]) => ({ label: t, path: k ? `/staff/print-shops?status=${k}` : '/staff/print-shops', on: k === status })), blocks };
};

interface ShopFull extends Shop { data_checks?: Issue[]; agreement: ShopAgreement; fees: ShopFees; documents: ShopDocument[] | null; contact_name?: string | null; phone?: string | null; turnaround_days?: number | null; rates?: Array<{ method: string; unit_cents: number; setup_cents?: number; extra_location_cents?: number }>; members?: Array<{ email: string; role: string }>;
  slug: string; jobs_done: number; steps?: Track | null; agreement_signed_at: string | null; notes: string | null; payout_account: { payouts_enabled: boolean } | null;
  jobs: Array<{ id: string; number: string; status: string; quantity: number; payout_cents: number; created_at: string }>; payouts: Array<{ id: string; reference: string; amount_cents: number; status: string }> }
const MOVES: Record<string, Array<[string, string]>> = { applied: [['approved', 'Approve'], ['declined', 'Decline']], approved: [['active', 'Activate'], ['paused', 'Pause']], active: [['paused', 'Pause'], ['ended', 'End']], paused: [['active', 'Activate'], ['ended', 'End']], declined: [['approved', 'Approve']] };
const METHOD_KEYS = ['screen_print', 'embroidery', 'dtf', 'dtg'];
function shopInputs(s: ShopFull): DField[] {
  const rate = (m: string) => s.rates?.find((r) => r.method === m);
  const a = s.address ?? {};
  return [input('name', 'Shop name', { value: s.name }), input('contact_name', 'Contact person', { value: s.contact_name ?? '' }), input('phone', 'Phone', { value: s.phone ?? '' }),
    input('line1', 'Street', { value: a.line1 ?? '' }), input('line2', 'Unit (optional)', { value: a.line2 ?? '' }), input('city', 'City', { value: a.city ?? '' }),
    input('province', 'Province', { kind: 'select', value: a.province ?? 'ON', options: PROVINCES.map((p) => ({ value: p, label: p })) }), input('postal_code', 'Postal code', { value: a.postal_code ?? '' }),
    ...METHOD_KEYS.flatMap((m): DField[] => [{ name: `cap_${m}`, label: `${METHOD[m] ?? m}: offered`, kind: 'check', value: s.capabilities?.includes(m) ? 'true' : '' },
      input(`rate_${m}`, `${METHOD[m] ?? m}: per piece`, { kind: 'number', value: dollars(rate(m)?.unit_cents) }), input(`extra_${m}`, `${METHOD[m] ?? m}: each extra location`, { kind: 'number', value: dollars(rate(m)?.extra_location_cents) }),
      input(`setup_${m}`, `${METHOD[m] ?? m}: setup per job`, { kind: 'number', value: dollars(rate(m)?.setup_cents) })]),
    input('capacity_per_day', 'Pieces a day', { kind: 'number', value: String(s.capacity_per_day ?? 100) }), input('turnaround_days', 'Days to print a job', { kind: 'number', value: s.turnaround_days ? String(s.turnaround_days) : '' }),
    input('service_provinces', 'Ships to (provinces, empty for all Canada)', { value: (s.service_provinces ?? []).join(', ') }),
    input('members', 'Staff of the shop who may sign in (emails)', { kind: 'long', value: (s.members ?? []).filter((m) => m.role === 'staff').map((m) => m.email).join(', ') }),
    { name: 'is_test', label: 'Test shop: its emails go to the test inbox', kind: 'check', value: s.is_test ? 'true' : '' }];
}
/** Where a shop stands in joining: whose turn it is, what is missing, what to say, and the reminder. */
function joining(s: ShopFull, may: boolean): DBlock[] {
  const t = s.steps, cur = t?.stages.find((x) => x.state === 'current');
  if (!t || !cur) return [];
  return [{ t: 'card', title: 'Joining', blocks: [text(`${waitsOn(t.actor, 'staff', 'Zillions').replace('the owner', 'the shop')}. ${actionWords(cur, 'staff')}`), { t: 'kv', rows: [['Progress', progressWords(t)], ['At this step', `${t.days_in_stage} day${t.days_in_stage === 1 ? '' : 's'}`], ...(cur.blockers.length ? [['Still missing', cur.blockers.join(', ')] as [string, string]] : [])] },
    ...(t.actor === 'owner' ? [text(`When you call: ${fillScript(cur.call_script, { first_name: (s.contact_name ?? '').split(' ')[0] || 'there' })}`, true)] : []),
    ...(t.actor === 'owner' && may ? [{ t: 'buttons' as const, acts: [act('shop_step_nudge', 'Email a reminder', { fields: { id: s.id }, quiet: true, done: 'Reminder sent.' })] }] : [])] }];
}
export const printShop: Builder = async ({ staff, path, segs }) => {
  const id = segs[0]!;
  const s = UUID.test(id) ? await read<ShopFull>(staff, 'staff_read', 'print_shop', { id }) : null;
  if (!s) return null;
  const admin = staff.role === 'admin', moneyRole = admin || staff.role === 'finance';
  const refs = await read<Referrals>(staff, 'staff_read', 'shop_referrals', { shop_id: s.id });
  const statements = moneyRole ? (await read<Array<{ id: string; period_start: string; earned_cents: number; charges_cents: number; paid_cents: number }>>(staff, 'staff_read', 'shop_statements', { shop_id: s.id })) ?? [] : [];
  const charges = moneyRole ? (await read<ShopCharge[]>(staff, 'staff_read', 'shop_charges', { shop_id: s.id })) ?? [] : [];
  const blocks: DBlock[] = [
    text(`${s.is_test ? 'Test shop: emails go to the test inbox. ' : ''}${s.email}${s.phone ? `, ${s.phone}` : ''}. Applied ${when(s.created_at)}`, true),
    ...dataCheckCard(s.data_checks, { shop: s.id }, { subject: 'shop', id: s.id }),
    ...joining(s, admin || staff.role === 'production'),
    { t: 'card', title: 'Status', blocks: [{ t: 'kv', rows: [...(s.first_choice ? [['First choice', s.status === 'active' ? 'Gets each new job it can print' : 'Gets no jobs until it is active again'] as [string, string]] : []), ['Agreement', s.agreement_signed_at ? `Signed ${when(s.agreement_signed_at)}` : 'Not signed yet'], ['Payout account', s.payout_account?.payouts_enabled ? 'Ready' : 'Not set up yet'], ['Open pieces', String(s.open_pieces)], ['Jobs shipped', String(s.jobs_done)]] },
      ...(admin ? [{ t: 'buttons' as const, acts: [...(MOVES[s.status] ?? []).map(([to, label]) => act('print_shop_status', label, { fields: { id: s.id, status: to }, quiet: to !== 'approved' && to !== 'active', done: `${SHOP_STATUS[to]}.` })),
        ...(s.status === 'applied' || s.status === 'approved' ? [act('print_shop_ask', 'Ask for more', { fields: { id: s.id }, quiet: true, done: 'Emailed to the shop.', inputs: [input('note', 'What you need from them', { kind: 'long', required: true, max: 1000 })] })] : []),
        ...(s.status === 'active' || s.first_choice ? [act('print_shop_first', s.first_choice ? 'No first choice' : 'Make it the first choice', { fields: { id: s.id, on: String(!s.first_choice) }, quiet: true, done: s.first_choice ? 'New jobs go to the lowest rate again.' : 'Saved. It gets each new job it can print.' })] : [])] }] : [])] },
    shopTerms(staff, s), ...shopPapers(s, s.documents),
    ...((admin || staff.role === 'production') && !['ended', 'declined'].includes(s.status) ? await meetingBlocks(staff, { shop_id: s.id }, s.status === 'applied' ? 'Your application as a print shop' : 'Working together') : []),
    { t: 'card', title: 'Profile and rates', blocks: admin ? [{ t: 'form', act: act('print_shop_form', 'Save', { fields: { id: s.id, members: '' }, done: 'Saved.', inputs: shopInputs(s) }) }]
      : [{ t: 'kv', rows: [['Methods', (s.capabilities ?? []).map((c) => METHOD[c] ?? c).join(', ')], ['Rates', (s.rates ?? []).map((r) => `${METHOD[r.method] ?? r.method} ${cad(r.unit_cents)}`).join(', ')], ['Capacity', `${s.capacity_per_day} pieces a day`], ['Area', (s.service_provinces ?? []).join(', ') || 'All Canada']] }] }
  ];
  if (moneyRole) blocks.push({ t: 'card', title: 'Statements', blocks: [{ t: 'list', empty: "None yet. Each month's statement is made on the 2nd of the next month.", rows: statements.map((x) => row(x.id, longMonth(x.period_start), { path: `/staff/print-shops/${s.id}/statements/${x.id}`, detail: `Earned ${cad(x.earned_cents)}, charges ${cad(x.charges_cents)}, paid ${cad(x.paid_cents)}` })) },
    { t: 'buttons', acts: [act('shop_statement_make', "Make this month's statement so far", { fields: { shop_id: s.id, month: isoDay() }, money: true, quiet: true, done: 'Made. It is in the list.' })] }] });
  if (moneyRole) blocks.push({ t: 'card', title: CHARGES.title, blocks: [{ t: 'list', empty: 'None.', rows: charges.map((c) => row(c.id, c.number, { detail: `${c.what}. ${chargeWords(c, when)}`, trailing: cad(c.amount_cents), badge: { text: CHARGE_STATUS[c.status], tone: tone(c.status) },
    acts: c.kind !== 'charge' || c.status !== 'open' ? undefined : [
      ...(c.waits ? [] : [act('shop_charge_act', 'Record an e-Transfer', { fields: { id: c.id, do: 'paid' }, done: 'Recorded. The shop is emailed.', inputs: [input('amount', `Amount received ($), ${cad(c.left_cents)} is open`, { kind: 'number', required: true, max: 12 }), input('reference', 'e-Transfer reference', { required: true, max: 60 }), input('accepted', 'I accepted it and the money is in the bank account', { kind: 'check', required: true })] })]),
      act('shop_charge_act', 'Void the charge', { fields: { id: c.id, do: 'void' }, quiet: true, confirm: `Void ${c.number}? The shop owes nothing more for it.`, done: 'Void. The shop is emailed.', inputs: [input('reason', 'Why (the shop reads it)', { required: true, max: 300 })] })] })) }] });
  if (refs) blocks.push({ t: 'card', title: 'Referrals', blocks: [text(`${refs.referred_by ? `Referred by ${refs.referred_by.name}. ` : ''}${refs.link ? `Their link: ${refs.link}` : 'They have no link yet.'}`), { t: 'list', empty: 'No shops have joined through their link yet.', rows: refs.rows.map((r) => row(r.id, r.shop, { path: `/staff/print-shops/${r.shop_id}`,
    detail: `${r.jobs_shipped} of ${r.after_jobs} jobs shipped${r.reference ? `, reference ${r.reference}` : ''}`, trailing: cad(r.amount_cents), badge: { text: REWARD_STATUS[r.status] ?? r.status, tone: tone(r.status) },
    acts: moneyRole && r.status === 'due' ? [act('shop_referral_pay', 'Record the payment', { fields: { id: r.id }, money: true, done: 'Recorded. The shop is emailed.', inputs: [input('reference', 'Payment reference', { required: true, max: 60 })] })] : undefined })) }] });
  blocks.push({ t: 'card', title: 'Jobs', blocks: [{ t: 'list', empty: 'No jobs yet.', rows: s.jobs.map((j) => row(j.id, j.number, { path: `/staff/fulfilment/${j.id}`, detail: `${JOB_STATUS[j.status] ?? j.status}, ${j.quantity} pieces. ${when(j.created_at)}`, trailing: cad(j.payout_cents) })) }] });
  blocks.push({ t: 'card', title: 'Payouts', blocks: [{ t: 'list', empty: 'None yet. A payout is scheduled when a job ships.', rows: s.payouts.map((p) => row(p.id, p.reference, { trailing: cad(p.amount_cents), badge: { text: PAYOUT_STATUS[p.status] ?? p.status, tone: tone(p.status) } })) },
    ...(moneyRole ? [{ t: 'links' as const, items: [{ label: 'Hold or release payouts', path: '/staff/payouts' }] }] : [])] });
  if (s.notes) blocks.push({ t: 'card', title: 'From the application', blocks: [text(s.notes)] });
  if (['admin', 'finance'].includes(staff.role)) blocks.unshift({ t: 'links', items: [{ label: 'New invoice', path: `/staff/invoices/new?who=${s.id}` }] });
  return { path, title: s.name, kicker: SHOP_STATUS[s.status] ?? s.status, live: ['fulfilment'], up: '/staff/print-shops', blocks };
};

export const shopStatement: Builder = async ({ staff, path, segs }) => {
  if (staff.role !== 'admin' && staff.role !== 'finance') return null;
  const [shop, sid] = segs;
  const s = UUID.test(sid ?? '') ? await read<Statement>(staff, 'staff_read', 'shop_statement', { id: sid }) : null;
  if (!s) return null;
  return { path, title: `Statement, ${longMonth(s.period_start)}`, kicker: s.shop_name, purpose: `${s.shop_address ? `${s.shop_address}. ` : ''}From ${longDay(s.period_start)} to ${longDay(s.period_end)}.`, up: `/staff/print-shops/${shop}`, blocks: [
    { t: 'tiles', items: [{ k: 'Earned', v: cad(s.earned_cents) }, { k: 'Charges', v: cad(s.charges_cents) }, { k: 'Paid in the month', v: cad(s.paid_cents) }, { k: 'Still to be paid', v: cad(s.pending_cents) }] },
    { t: 'card', title: 'Jobs shipped', blocks: [{ t: 'table', head: ['Job', 'Shipped', 'Item', 'Pieces', 'Earned'], rows: s.jobs.map((j) => [j.number, j.shipped_on, `${j.item}${j.reprint ? ' (reprint)' : ''}`, String(j.pieces), cad(j.earned_cents)]) }] },
    { t: 'card', title: 'Charges', blocks: [s.charges.length ? { t: 'table', head: ['Date', 'Reason', 'Amount'], rows: s.charges.map((c) => [c.on, c.reason, cad(c.amount_cents)]) } : text('None.', true)] },
    { t: 'card', title: 'Payments', blocks: [s.payouts.length ? { t: 'table', head: ['Reference', 'Sent', 'Amount'], rows: s.payouts.map((p) => [p.reference, p.sent_on, cad(p.amount_cents)]) } : text('None.', true)] }] };
};

// ---- gift cards (src/app/staff/gift-cards/page.tsx)
export const giftCards: Builder = async ({ staff, path, query }) => {
  const on = query.get('on') ?? '', q = (query.get('q') ?? '').slice(0, 100), show = query.get('show') === 'all' ? 'all' : 'open';
  const d = await read<GiftDesk>(staff, 'staff_read', 'gift_cards', { on, q, show });
  if (!d) return closed(path, 'Gift cards');
  const mayPay = staff.role === 'admin' || staff.role === 'finance';
  return { path, title: 'Gift cards', purpose: GIFT_PURPOSE, live: ['gift_cards'], up: '/staff', chips: GIFT_SHOW.map(([v, label]) => ({ label, path: `/staff/gift-cards?show=${v}`, on: !on && !q && v === show })), blocks: [
    ...(d.enabled ? [] : [text(GIFT_OFF, true)]), text(giftOwed(d)), ...(d.rows.length ? [] : [text(giftNone(!!q || !!on, show), true)]),
    ...d.rows.map((r): DBlock => { const can = giftDoes(r, mayPay), f = (what: string) => ({ id: r.id, do: what }); return { t: 'card', title: `${r.number}, ${giftBadge(r)}`, blocks: [text(giftLine(r)), ...giftMore(r).map((m) => text(m, true)), ...(can.paid && r.answer ? [text(`Security answer to accept the e-Transfer: ${r.answer}`)] : []),
      { t: 'buttons', acts: [
        ...(can.paid ? [act('gift_card', GIFT_ACTS.paid, { fields: f('paid'), done: 'Recorded.', inputs: [input('reference', 'e-Transfer reference', { required: true, max: 60 }), input('accepted', GIFT_ACTS.accepted(r.cents), { kind: 'check', required: true })] })] : []),
        ...(can.resend ? [act('gift_card', GIFT_ACTS.resend, { fields: f('resend'), quiet: true, confirm: GIFT_RESEND, done: 'A new code is on its way.' })] : []),
        ...(can.email ? [act('gift_card', GIFT_ACTS.email, { fields: f('email'), quiet: true, confirm: r.sent_at ? GIFT_RESEND : undefined, done: 'Saved.', inputs: [input('email', 'Email of the person who gets it', { required: true, max: 200 })] })] : []),
        ...(can.cancel ? [act('gift_card', GIFT_ACTS.cancel, { fields: f('cancel'), quiet: true, confirm: GIFT_ACTS.cancelAsk, done: 'Cancelled.' })] : []),
        ...(can.void ? [act('gift_card', GIFT_ACTS.void, { fields: f('void'), quiet: true, confirm: GIFT_VOID, done: 'Taken back.', inputs: [input('reason', GIFT_ACTS.why, { required: true, max: 300 }), input('sent', GIFT_ACTS.sent, { kind: 'check', required: true })] })] : [])] }] }; })] };
};
