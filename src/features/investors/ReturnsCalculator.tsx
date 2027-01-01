"use client";

import { typedMoney } from '@/lib/typed-money';
import { useId, useMemo, useState } from "react";
import { computeReturns, longDate, monthLabel } from "./returns";

// The return calculator: the investment agreement's rules (./returns.ts) in the browser. Amount (at least the minimum),
// paid monthly, reinvested, or reinvested then paid, 1 to 10 years. From the reference platform's deck calculator.
type Mode = "pay" | "reinvest" | "switch";
const c = (cents: number) => `$${(cents / 100).toLocaleString("en-CA", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const field = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

export function ReturnsCalculator({ yearlyBps, minCents, lockupMonths, paymentDay, defaultDate }: { yearlyBps: number; minCents: number; lockupMonths: number; paymentDay: number; defaultDate: string }) {
  const id = useId().replace(/:/g, "");
  const [amount, setAmount] = useState(String(Math.round(minCents / 100)));
  const [mode, setMode] = useState<Mode>("pay");
  const [years, setYears] = useState(3);
  const [date, setDate] = useState(defaultDate);
  const cents = Math.round(Number(typedMoney(amount)) * 100);
  const valid = Number.isFinite(cents) && cents >= minCents && cents <= 1_000_000_000 && /^\d{4}-\d{2}-\d{2}$/.test(date);
  const r = useMemo(() => (valid ? computeReturns({ amountCents: cents, yearlyBps, investmentDate: date, years, lockupMonths, paymentDay,
    reinvestMonths: mode === "pay" ? 0 : mode === "reinvest" ? Infinity : 12 }) : null), [valid, cents, yearlyBps, date, years, lockupMonths, paymentDay, mode]);
  return (
    <div className="font-body text-sm flex flex-col gap-4" data-testid="returns-calculator">
      <form className="flex flex-wrap gap-4 items-end" onSubmit={(e) => e.preventDefault()}>
        <label htmlFor={`${id}-a`}>Amount ($)<br /><input id={`${id}-a`} className={`${field} w-32`} inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} aria-invalid={!valid || undefined} data-testid="calc-amount" /></label>
        <label htmlFor={`${id}-m`}>Returns<br /><select id={`${id}-m`} className={field} value={mode} onChange={(e) => setMode(e.target.value as Mode)}>
          <option value="pay">Paid monthly</option><option value="reinvest">Reinvested</option><option value="switch">Reinvested for a year, then paid</option></select></label>
        <label htmlFor={`${id}-y`}>Years<br /><select id={`${id}-y`} className={field} value={years} onChange={(e) => setYears(Number(e.target.value))}>
          {Array.from({ length: 10 }, (_, k) => k + 1).map((y) => <option key={y} value={y}>{y}</option>)}</select></label>
        <label htmlFor={`${id}-d`}>Investment Date<br /><input id={`${id}-d`} type="date" className={field} value={date} onChange={(e) => setDate(e.target.value)} /></label>
      </form>
      {!valid && <p role="alert" className="text-brand-red">Give at least {c(minCents)} and a date.</p>}
      <p>At {yearlyBps / 100}% a year. No Return for the {lockupMonths}-month lockup; then each month earns one twelfth of the yearly percentage on the amount at the start of the month, paid on day {paymentDay} of the next month or added to the amount.</p>
      {r && <>
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3" aria-live="polite">
          {[["Lockup ends", longDate(r.lockupEndDate)], ["First payment", r.firstPaymentDate ? longDate(r.firstPaymentDate) : "None in this period"],
            ["Paid to you", c(r.totalPaidCents)], [`Invested on ${longDate(r.endDate)}`, c(r.finalInvestedCents)]].map(([k, v]) => (
            <div key={k} className="bg-white border border-brand-grey-dark p-3"><dt>{k}</dt><dd className="text-lg font-semibold" data-testid={k === "Paid to you" ? "calc-paid" : undefined}>{v}</dd></div>))}
        </dl>
        <details><summary className="cursor-pointer underline">Month by month ({r.months.length} months)</summary>
          <div role="region" aria-label="Return months" tabIndex={0} className="overflow-x-auto mt-2">
            <table className="w-full"><caption className="sr-only">Each Return month</caption>
              <thead><tr className="text-left"><th scope="col" className="p-2">Month</th><th scope="col" className="p-2 text-right">At start</th><th scope="col" className="p-2 text-right">Return</th><th scope="col" className="p-2">How</th></tr></thead>
              <tbody>{r.months.map((m) => <tr key={m.n} className="border-t border-brand-grey-dark"><td className="p-2">{monthLabel(m.month)}</td><td className="p-2 text-right">{c(m.openingCents)}</td>
                <td className="p-2 text-right">{c(m.returnCents)}</td><td className="p-2">{m.mode === "pay" ? `Paid ${m.paymentDate ? longDate(m.paymentDate) : ""}` : "Reinvested"}</td></tr>)}</tbody>
            </table>
          </div>
        </details>
      </>}
    </div>
  );
}
