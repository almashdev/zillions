import { longDay } from "@/lib/clock";
import { Listed } from "@almash/kit/list/listed";
import type { MoneyView } from "@/app/staff/money/page";
import { cad } from "@/features/orders/OrderSummary";
import { Act } from "@/features/staff/Act";
import { Badge, Card } from "@/features/staff/kit";
import { ExpenseForm, ReceiptForm } from "./ExpenseForms";
import { missingWords, paidByWords } from "./expenses";

const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";
const more = "cursor-pointer underline min-h-11 flex items-center font-body text-sm";

/** The expenses of the month on Money: add one with its receipt, what is missing, the bills that come back, and what is owed to staff. */
export function ExpensesCard({ d }: { d: MoneyView }) {
  const open = d.status !== "final", missing = missingWords(d.missing);
  const fields = { categories: d.categories, people: d.people, today: d.today };
  return (
    <div id="expenses" className="scroll-mt-24 flex flex-col gap-6">
      <Card title="Expenses" tone={missing ? "next" : undefined}>
        {missing && <p className="font-body text-sm mb-3" role="status" data-testid="expenses-missing"><Badge s="late">Missing</Badge> {missing}.</p>}
        {open && <ExpenseForm {...fields} />}
        <Listed id="expenses"><div role="region" aria-label="Expenses" tabIndex={0} className="overflow-x-auto mt-4">
          <table className="w-full font-body text-sm"><caption className="sr-only">Expenses of the month, newest first</caption>
            <thead><tr className="text-left">{["Date", "Category", "Paid to", "Receipt"].map((h) => <th key={h} scope="col" className="p-2">{h}</th>)}<th scope="col" className="p-2 text-right">Amount</th><th scope="col" className="p-2"><span className="sr-only">Remove</span></th></tr></thead>
            <tbody>
              {d.expenses.length === 0 && <tr><td colSpan={6} className="p-4 text-center">No expenses this month.</td></tr>}
              {d.expenses.map((e) => (
                <tr key={e.id} className="border-t border-brand-grey-dark align-top"><td data-l="Date" className="p-2 whitespace-nowrap">{longDay(e.spent_on)}</td><td data-l="Category" className="p-2">{e.category} ({e.gl})</td>
                  <td data-l="Paid to" className="p-2 break-words">{e.vendor}{e.note ? `: ${e.note}` : ""}{paidByWords(e) && <span className="block text-brand-black/70">{paidByWords(e)}</span>}</td>
                  <td data-l="Receipt" className="p-2">{e.receipt ? <a className="underline" href={`/staff/money/receipt/${e.id}`} target="_blank" rel="noreferrer">Open</a> : e.receipt_due ? <Badge s="late">Missing</Badge> : "Not needed"}
                    <details><summary className={more}>{e.receipt ? "Replace" : "Add"}</summary><ReceiptForm id={e.id} />{!e.receipt && <div className="mt-2"><Act action="expense_receipt_set" label={e.no_receipt ? "It needs one after all" : "There is none"} tone="plain" fields={{ id: e.id, do: "none" }} done="Saved." /></div>}</details></td>
                  <td data-l="Amount" className="p-2 text-right whitespace-nowrap">{cad(e.amount_cents)}{e.tax_cents > 0 && <span className="block text-xs text-brand-black/70">{cad(e.tax_cents)} tax</span>}</td>
                  <td data-l="Remove" className="p-2">{open && !e.repaid_on && <Act action="expense_remove" label="Remove" tone="plain" fields={{ id: e.id }} done="Removed." ask="Remove this expense?" />}</td></tr>))}
            </tbody>
          </table>
        </div></Listed>
      </Card>
      {(d.owed_people.length > 0 || d.repays.length > 0) && <Card title="Owed to staff" tone={d.owed_people.length ? "next" : undefined}>
        <p className="font-body text-sm mb-3">What they paid out of their own pocket. Send it from the bank, then record it here. Nothing is sent from here.</p>
        <ul className="flex flex-col gap-5">{d.owed_people.map((p) => (
          <li key={p.id} className="font-body text-sm"><p className="mb-2"><strong>{p.name}</strong>: {cad(p.cents)} for {p.count} {p.count === 1 ? "expense" : "expenses"}, the oldest of {longDay(p.since)}</p>
            <Act action="expense_repay" label={`Record ${cad(p.cents)} paid back`} fields={{ staff: p.id, amount: (p.cents / 100).toFixed(2) }}><label>e-Transfer reference<br /><input name="reference" required minLength={3} maxLength={60} autoComplete="off" className={input} /></label><label className="flex items-center gap-2 min-h-11 basis-full"><input type="checkbox" name="sent" required className="h-5 w-5" />It left the bank account</label></Act></li>))}</ul>
        {d.repays.length > 0 && <ul className="font-body text-sm flex flex-col gap-2 mt-4">{d.repays.map((r) => <li key={r.id} className="border-t border-brand-grey-dark pt-2">{longDay(r.on)}: {cad(r.cents)} went back to {r.name}, reference {r.ref}<details><summary className={more}>It was not sent</summary><Act action="expense_repay" label="Take it off" tone="plain" fields={{ do: "undo", id: r.id }} ask="Take this off? The amount is owed again." /></details></li>)}</ul>}
      </Card>}
      <Card title="Bills that come back">
        {d.repeats.length === 0 ? <p className="font-body text-sm">None yet. Add a bill you pay each month or year, and one press adds it to the expenses.</p> : (
          <ul className="flex flex-col gap-4" data-testid="repeats">{d.repeats.map((r) => (
            <li key={r.id} className="border-t border-brand-grey-dark pt-3 font-body text-sm"><p className="mb-2"><strong>{r.vendor}</strong>: {cad(r.amount_cents)} each {r.every}, {r.category}. {r.active ? <>{r.due ? <Badge s="late">Due</Badge> : "Next"} {longDay(r.next_on)}</> : <Badge s="held">Stopped</Badge>}{r.note ? `. ${r.note}` : ""}</p>
              <div className="flex flex-wrap items-end gap-3">
                {r.active && r.due && <Act action="expense_repeat_act" label="Add it" fields={{ id: r.id, do: "add", next_on: r.next_on }}><label>Amount this time<br /><input name="amount" inputMode="decimal" defaultValue={(r.amount_cents / 100).toFixed(2)} className={`${input} w-28`} /></label></Act>}
                {r.active && r.due && <Act action="expense_repeat_act" label="Skip this one" tone="plain" fields={{ id: r.id, do: "skip", next_on: r.next_on }} />}
                <Act action="expense_repeat_act" label={r.active ? "Stop it" : "Start it again"} tone="plain" fields={{ id: r.id, do: r.active ? "stop" : "start" }} /></div></li>))}</ul>)}
        <details className="mt-4"><summary className={more}>Add a bill that comes back</summary>
          <Act action="expense_repeat_act" label="Add the bill" fields={{ do: "new" }}>
            <label className="font-body text-sm">Paid to<br /><input name="vendor" required maxLength={120} className={input} /></label>
            <label className="font-body text-sm">Category<br /><select name="category" className={input}>{d.categories.map((c) => <option key={c.slug} value={c.slug}>{c.label} ({c.gl})</option>)}</select></label>
            <label className="font-body text-sm">Amount in dollars<br /><input name="amount" inputMode="decimal" required placeholder="49.95" className={`${input} w-28`} /></label>
            <label className="font-body text-sm">GST/HST inside (optional)<br /><input name="tax" inputMode="decimal" className={`${input} w-28`} /></label>
            <label className="font-body text-sm">How often<br /><select name="every" className={input}><option value="month">Each month</option><option value="year">Each year</option></select></label>
            <label className="font-body text-sm">Next paid on<br /><input name="next_on" type="date" required defaultValue={d.today} className={input} /></label>
            <label className="font-body text-sm">Note (optional)<br /><input name="note" maxLength={300} className={input} /></label>
          </Act></details>
      </Card>
    </div>
  );
}
