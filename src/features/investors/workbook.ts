// The company model as an Excel workbook (Money > Model, Download): the assumptions, every month (actual or forecast)
// and the pro forma years, as the page shows them. Values, not formulas: the page and this file read the same run.
import { FMT, S, Workbook, banner, colLetter } from '@/lib/xlsx';
import { INPUT_FIELDS, OPEX_LINES, type Inputs, type Model } from './model';
import { isoDay } from '@almash/kit/time';

export function modelWorkbook(model: Model, inputs: Inputs, when: Date): Uint8Array {
  const wb = new Workbook('Zillions company model');
  const a = wb.sheet('Assumptions', { widths: { A: 46, B: 18 } });
  banner(a, 1, 'Zillions company model: assumptions', 2, `Built ${isoDay(when)}. Base month ${model.base.month?.slice(0, 7) ?? 'none yet (fallback figures)'}.`);
  let r = 4;
  for (const f of INPUT_FIELDS) {
    const v = inputs[f.key];
    a.put(`A${r}`, f.label, S.cell()).put(`B${r}`, typeof v === 'number' || typeof v === 'string' ? v : v === null ? 'from actuals' : '', S.input());
    r++;
  }
  const cols = ['Month', 'Kind', 'Orders', 'Order value', 'Sales', 'Refunds', 'Blanks and print shops', 'Shipping', 'Commissions', 'Processing', 'Gross profit',
    ...OPEX_LINES.map((l) => l.label), 'Operating total', 'EBITDA', 'Investor returns', 'Tax', 'Net income', 'Raises', 'One-time', 'Cash flow', 'Closing cash'];
  const m = wb.sheet('Months', { freeze: 'B4', widths: Object.fromEntries(cols.map((_, i) => [colLetter(i + 1), i === 0 ? 12 : 15])) });
  banner(m, 1, 'Month by month (A = actual, F = forecast)', cols.length);
  cols.forEach((c, i) => m.put(`${colLetter(i + 1)}3`, c, S.head()));
  model.months.forEach((x, i) => {
    const vals: Array<string | number> = [x.month.slice(0, 7), x.kind, x.orders, x.orderValue, x.sales, x.refunds, x.production, x.shipping, x.commissions, x.processing, x.grossProfit,
      ...OPEX_LINES.map((l) => x.opex[l.key]), x.opexTotal, x.ebitda, x.investorReturns, x.tax, x.netIncome, x.raises, x.oneTime, x.cashFlow, x.closingCash];
    vals.forEach((v, j) => m.put(`${colLetter(j + 1)}${i + 4}`, v, S.cell(j < 2 ? undefined : j === 2 ? FMT.NUM : FMT.CUR)));
  });
  const p = wb.sheet('Pro forma', { widths: { A: 28, B: 16, C: 16, D: 16, E: 16, F: 16 } });
  banner(p, 1, 'Pro forma by model year', model.years.length + 1);
  const rows: Array<[string, (y: Model['years'][number]) => number, string]> = [['Orders', (y) => y.orders, FMT.INT], ['Sales', (y) => y.sales, FMT.CUR], ['Gross profit', (y) => y.grossProfit, FMT.CUR],
    ['Gross margin', (y) => y.grossMargin, FMT.PCT], ['Operating costs', (y) => y.opex, FMT.CUR], ['EBITDA', (y) => y.ebitda, FMT.CUR], ['Investor returns', (y) => y.investorReturns, FMT.CUR],
    ['Tax', (y) => y.tax, FMT.CUR], ['Net income', (y) => y.netIncome, FMT.CUR], ['Raises', (y) => y.raises, FMT.CUR], ['Cash flow', (y) => y.cashFlow, FMT.CUR], ['Closing cash', (y) => y.closingCash, FMT.CUR]];
  p.put('A3', 'Line', S.head('left'));
  model.years.forEach((y, i) => p.put(`${colLetter(i + 2)}3`, `Year ${y.year}`, S.head()));
  rows.forEach(([label, f, fmt], j) => { p.put(`A${j + 4}`, label, S.cell()); model.years.forEach((y, i) => p.put(`${colLetter(i + 2)}${j + 4}`, f(y), S.cell(fmt))); });
  return wb.bytes(when);
}
