import { textPdf } from '@/lib/pdf';
import { investorStatement } from '@/server/investors';

export const dynamic = 'force-dynamic';
const money = (c: number) => `$${(c / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
// An investor's statement for a year, as a PDF, by the private key of their page.
export async function GET(_req: Request, { params }: { params: Promise<{ token: string; year: string }> }) {
  const { token, year } = await params;
  const s = /^\d{4}$/.test(year) ? await investorStatement(token, Number(year)) : null;
  if (!s) return new Response('Not found', { status: 404 });
  const body = [`Statement for ${s.year}: ${s.name}`, '', ...s.investments.flatMap((i) => [
    `${i.number}, invested ${i.invested_on} at ${i.yearly_bps / 100}% a year`,
    `  Invested Amount on January 1: ${money(i.opening_cents)}`, `  Returns earned: ${money(i.earned_cents)}`, `  Reinvested: ${money(i.reinvested_cents)}`,
    `  Paid to you: ${money(i.paid_cents)}`, `  Earned, to be paid: ${money(i.owing_cents)}`, `  Invested Amount on December 31: ${money(i.closing_cents)}`,
    ...i.months.map((m) => `    ${m.month.slice(0, 7)}  ${money(m.return_cents)}  ${m.mode === 'reinvest' ? 'reinvested' : m.paid ? 'paid' : 'to be paid'}`), '']),
    s.investments.length === 0 ? 'No investment earned in this year.' : 'Keep this statement with your tax papers. Returns are interest income.'].join('\n');
  const pdf = textPdf(`Zillions investor statement ${s.year}`, body, ['Zillions, custom merch (zillions.ink)', `Printed ${new Date().toISOString().slice(0, 10)}`]);
  return new Response(new Uint8Array(pdf), { headers: { 'content-type': 'application/pdf', 'content-disposition': `attachment; filename="zillions-statement-${s.year}.pdf"`, 'cache-control': 'private, no-store', 'x-robots-tag': 'noindex' } });
}
