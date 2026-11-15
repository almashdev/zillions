import { currentStaff, door } from '@/server/session';
import type { MoneyView } from '../page';

export const dynamic = 'force-dynamic';
// The month's statement or its expenses as CSV, for the bookkeeper. Finance and Admin; the database checks it too.
// A cell that starts like a formula is written as text.
const cell = (v: unknown) => { const t = v === null || v === undefined ? '' : String(v); const safe = /^[=+\-@\t\r]/.test(t) && typeof v !== 'number' ? `'${t}` : t; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
const dollars = (c: number) => (c / 100).toFixed(2);
export async function GET(req: Request) {
  const staff = await currentStaff();
  if (!staff || (!['admin', 'finance'].includes(staff.role))) return new Response('Not found', { status: 404 });
  const u = new URL(req.url).searchParams, month = /^\d{4}-\d{2}-01$/.test(u.get('month') ?? '') ? u.get('month')! : null;
  if (!month) return new Response('Choose a month', { status: 400 });
  const d = await door<MoneyView>(staff, 'staff_read', 'money', { month });
  const expenses = u.get('what') === 'expenses';
  const rows = expenses
    ? [['date', 'account', 'category', 'paid_to', 'note', 'amount'].join(','), ...d.expenses.map((e) => [cell(e.spent_on), cell(e.gl), cell(e.category), cell(e.vendor), cell(e.note), dollars(e.amount_cents)].join(','))]
    : [['account', 'line', 'items', 'in', 'out', 'tax_inside'].join(','), ...d.statement.lines.map((l) => [l.gl, cell(l.label), l.count, l.side === 'in' ? dollars(l.cents) : '', l.side === 'out' ? dollars(l.cents) : '', l.side === 'tax' ? dollars(l.cents) : ''].join(','))];
  return new Response(rows.join('\n') + '\n', { headers: { 'content-type': 'text/csv; charset=utf-8', 'content-disposition': `attachment; filename="zillions-${expenses ? 'expenses' : 'statement'}-${month.slice(0, 7)}.csv"`, 'cache-control': 'private, no-store' } });
}
