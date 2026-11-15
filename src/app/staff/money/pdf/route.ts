import { textPdf } from '@/lib/pdf';
import { currentStaff, door } from '@/server/session';
import { monthLabel, type MoneyView } from '../page';

export const dynamic = 'force-dynamic';
const money = (c: number) => `$${(c / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
// The month's company statement as a PDF, by ledger account, with its state (so far, draft or final) and the checks.
export async function GET(req: Request) {
  const staff = await currentStaff();
  if (!staff || (!['admin', 'finance'].includes(staff.role))) return new Response('Not found', { status: 404 });
  const month = new URL(req.url).searchParams.get('month') ?? '';
  if (!/^\d{4}-\d{2}-01$/.test(month)) return new Response('Choose a month', { status: 400 });
  const d = await door<MoneyView>(staff, 'staff_read', 'money', { month });
  const s = d.statement, r = d.reconcile;
  const body = [`Company statement for ${monthLabel(month)} (${d.status === 'live' ? 'so far' : d.status})`, '',
    ...s.lines.map((l) => `${l.gl}  ${l.label}: ${l.side === 'in' ? 'in' : l.side === 'out' ? 'out' : 'inside the money in'} ${money(l.cents)} (${l.count} items)`), '',
    `Money in: ${money(s.in_cents)}`, `Money out: ${money(s.out_cents)}`, `Net: ${money(s.in_cents - s.out_cents)}`, `Sales tax inside the money in: ${money(s.tax_cents)}`, '',
    `Checks: ${r.orders_checked} orders paid; ${r.order_mismatches.length} do not tie to their payments; ${r.unlinked_payments} provider payments without an order; ${r.failed_payouts} failed print shop payouts.`, '',
    'Cash for the month, not profit.'].join('\n');
  const pdf = textPdf(`Zillions statement ${month.slice(0, 7)}`, body, ['Zillions, custom merch (zillions.ink)', `Printed ${new Date().toISOString().slice(0, 10)}`]);
  return new Response(new Uint8Array(pdf), { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="zillions-statement-${month.slice(0, 7)}.pdf"`, 'cache-control': 'private, no-store' } });
}
