import { OPEX_LINES, type Model } from "./model";
import { longMonth } from "@/lib/clock";

const usd = (n: number) => (n < 0 ? `(${Math.round(-n).toLocaleString("en-CA")})` : Math.round(n).toLocaleString("en-CA"));
const pct = (n: number) => `${(n * 100).toFixed(1)}%`;
const SRC: Record<string, string> = { actual: "last complete month", input: "assumption", fallback: "starting estimate" };

/** The model's sheets: the base, the pro forma years and the months (actual and forecast), in dollars. */
export function ModelSheets({ model, months = 24 }: { model: Model; months?: number }) {
  const b = model.base;
  const rows: Array<[string, (y: Model["years"][number]) => string]> = [["Orders", (y) => usd(y.orders)], ["Sales", (y) => usd(y.sales)], ["Gross profit", (y) => usd(y.grossProfit)],
    ["Gross margin", (y) => pct(y.grossMargin)], ["Operating costs", (y) => usd(y.opex)], ["EBITDA", (y) => usd(y.ebitda)], ["Investor returns", (y) => usd(y.investorReturns)],
    ["Net income", (y) => usd(y.netIncome)], ["Closing cash", (y) => usd(y.closingCash)]];
  const shown = model.months.slice(0, months);
  return (
    <div className="flex flex-col gap-6 font-body text-sm" data-testid="model-sheets">
      <p>Starting from {b.month ? longMonth(b.month) : "estimates (no complete month yet)"}: {usd(b.orders)} orders a month ({SRC[b.source.orders ?? "fallback"]}), CA${usd(b.orderValue)} an order
        ({SRC[b.source.orderValue ?? "fallback"]}), blanks and print shops {pct(b.productionPct)} of sales. Break-even month: {model.breakEven ? model.breakEven.slice(0, 7) : "not within five years"}.</p>
      {model.warnings.map((w) => <p key={w} className="border-l-4 border-brand-red pl-3">{w}</p>)}
      <div role="region" aria-label="Pro forma" tabIndex={0} className="overflow-x-auto">
        <table className="w-full"><caption className="text-left font-semibold mb-2">Pro forma by model year (CA$)</caption>
          <thead><tr className="text-left"><th scope="col" className="p-2">Line</th>{model.years.map((y) => <th scope="col" key={y.year} className="p-2 text-right">Year {y.year}{y.actualMonths ? ` (${y.actualMonths} actual)` : ""}</th>)}</tr></thead>
          <tbody>{rows.map(([l, f]) => <tr key={l} className="border-t border-brand-grey-dark"><th scope="row" className="p-2 text-left font-normal">{l}</th>{model.years.map((y) => <td key={y.year} className="p-2 text-right">{f(y)}</td>)}</tr>)}</tbody>
        </table>
      </div>
      <div role="region" aria-label="Month by month" tabIndex={0} className="overflow-x-auto">
        <table className="w-full whitespace-nowrap"><caption className="text-left font-semibold mb-2">Month by month, the first {shown.length} months (A actual, F forecast, CA$)</caption>
          <thead><tr className="text-left">{["Month", "", "Orders", "Sales", "Gross profit", ...OPEX_LINES.map((l) => l.label), "EBITDA", "Investor returns", "Cash at the end"].map((h, i) => <th scope="col" key={h + i} className="p-2 text-right first:text-left">{h || <span className="sr-only">Kind</span>}</th>)}</tr></thead>
          <tbody>{shown.map((m) => (
            <tr key={m.month} className="border-t border-brand-grey-dark"><th scope="row" className="p-2 text-left font-normal">{longMonth(m.month)}</th><td className="p-2 text-right">{m.kind}</td>
              <td className="p-2 text-right">{usd(m.orders)}</td><td className="p-2 text-right">{usd(m.sales)}</td><td className="p-2 text-right">{usd(m.grossProfit)}</td>
              {OPEX_LINES.map((l) => <td key={l.key} className="p-2 text-right">{usd(m.opex[l.key])}{m.opexEstimated.includes(l.key) ? "*" : ""}</td>)}
              <td className="p-2 text-right">{usd(m.ebitda)}</td><td className="p-2 text-right">{usd(m.investorReturns)}</td><td className="p-2 text-right">{usd(m.closingCash)}</td></tr>
          ))}</tbody>
        </table>
      </div>
      <p className="text-xs">* No expense recorded that month: the assumption is shown.</p>
    </div>
  );
}
