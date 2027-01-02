import Link from "next/link";
import { notFound } from "next/navigation";
import { Act } from "@/features/staff/Act";
import { Badge, Card, PageHead, LINK_BTN } from "@/features/staff/kit";
import { needStaff, read } from "@/features/staff/need";
import { Listed } from "@almash/kit/list/listed";
import { cad } from "@/features/orders/OrderSummary";
import { PayoutFileImport } from "@/features/money/PayoutFileImport";
import { longMonth } from "@/lib/clock";
import { count } from "@/lib/count";
import { BankReceiptsCard } from "@/features/money/BankReceiptsCard";
import type { BankReceiptData } from "@almash/kit/payments/BankReceipts";

export const metadata = { title: "Money" };
export const dynamic = "force-dynamic";
export interface Line { gl: string; label: string; side: "in" | "out" | "tax"; cents: number; count: number }
export interface MoneyView {
  month: string; status: "live" | "draft" | "final"; finalised_at: string | null;
  statement: { lines: Line[]; in_cents: number; out_cents: number; tax_cents: number };
  reconcile: { orders_checked: number; order_mismatches: Array<{ number: string; id: string; paid_cents: number; payments_cents: number; refunded_cents: number; refunds_cents: number }>; unlinked_payments: number; failed_payouts: number;
    payout_lines: number; payout_unmatched: Array<{ balance_txn: string; category: string; gross_cents: number; paid_out_on: string; intent_ref: string | null }>; payout_fee_cents: number; payout_files: Array<{ name: string; lines: number; at: string }> };
  fee_check: { orders_checked: number; problems: Array<{ kind: string; ref: string; detail: string }> };
  expenses: Array<{ id: string; spent_on: string; category: string; gl: string; amount_cents: number; vendor: string; note: string | null }>;
  categories: Array<{ slug: string; label: string; gl: string }>; accounts: Array<{ code: string; name: string }>; months: Array<{ month: string; status: string }>;
}
export const monthOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-01`;
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";
const STATE: Record<string, string> = { live: "so far", draft: "draft, waiting for Admin", final: "final" };

// Money for Finance and Admin: the company statement of a month by ledger account (live, draft or final), the checks that
// tie orders to their payments, and the expenses behind it. Last month is drafted on the set day; Admin finalises it.
export default async function Money({ searchParams }: { searchParams: Promise<{ month?: string }> }) {
  const staff = await needStaff();
  if (!["admin", "finance"].includes(staff.role)) notFound();
  const q = await searchParams, month = /^\d{4}-\d{2}-01$/.test(q.month ?? "") ? q.month! : monthOf(new Date());
  const [d, e] = (await Promise.all([read<MoneyView>(staff, "staff_read", "money", { month }), read<BankReceiptData>(staff, "staff_read", "bank_receipts")])) as [MoneyView, BankReceiptData];
  const prev = monthOf(new Date(new Date(`${month}T12:00:00`).setMonth(new Date(`${month}T12:00:00`).getMonth() - 1)));
  const r = d.reconcile;
  return (
    <>
      <PageHead title="Money" purpose="One month of money in and out. A final month takes no more changes." />
      <nav aria-label="Months" className="flex flex-wrap gap-3 font-body text-sm mb-4">
        <Link className="underline" href={`/staff/money?month=${prev}`}>Month before</Link>
        <Link className="underline" href="/staff/money">This month</Link>
        {d.months.slice(0, 12).map((m) => <Link key={m.month} className="underline" href={`/staff/money?month=${m.month}`}>{longMonth(m.month)} ({m.status})</Link>)}
      </nav>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 flex flex-col gap-6">
          {(e.waiting.length > 0 || e.settled.length > 0 || e.owner) && <Card title="e-Transfers"><BankReceiptsCard data={e} /></Card>}
          <Card title={`${longMonth(month)}: ${STATE[d.status]}`}>
            <div role="region" aria-label="Company statement" tabIndex={0} className="overflow-x-auto">
              <table className="w-full font-body text-sm" data-testid="statement"><caption className="sr-only">Company statement by ledger account</caption>
                <thead><tr className="text-left"><th scope="col" className="p-2">Account</th><th scope="col" className="p-2">Line</th><th scope="col" className="p-2 text-right">Items</th><th scope="col" className="p-2 text-right">In</th><th scope="col" className="p-2 text-right">Out</th></tr></thead>
                <tbody>{d.statement.lines.map((l) => (
                  <tr key={l.gl + l.label} className="border-t border-brand-grey-dark"><td data-l="Account" className="p-2">{l.gl}</td><th data-l="Line" scope="row" className="p-2 text-left font-normal">{l.label}</th><td data-l="Items" className="p-2 text-right">{l.count}</td>
                    <td data-l="In" className="p-2 text-right">{l.side === "in" ? cad(l.cents) : l.side === "tax" ? (l.cents ? `(${cad(l.cents)})` : cad(0)) : ""}</td><td data-l="Out" className="p-2 text-right">{l.side === "out" ? cad(l.cents) : ""}</td></tr>
                ))}</tbody>
              </table>
            </div>
            <p className="font-body text-sm mt-3">In {cad(d.statement.in_cents)}, out {cad(d.statement.out_cents)}, net {cad(d.statement.in_cents - d.statement.out_cents)}. The money in includes {cad(d.statement.tax_cents)} of sales tax owed to the tax offices. This is cash for the month, not profit.</p>
            <p className="font-body text-sm mt-3 flex flex-wrap gap-2"><a className={LINK_BTN} download href={`/staff/money/export?month=${month}`}>Statement CSV</a><a className={LINK_BTN} download href={`/staff/money/export?month=${month}&what=expenses`}>Expenses CSV</a><a className={LINK_BTN} download href={`/staff/money/pdf?month=${month}`}>Statement PDF</a><Link className={LINK_BTN} href="/staff/money/model">Company model</Link><Link className={LINK_BTN} href="/staff/accounting">Accounting</Link></p>
            {(staff.role === "admin") && d.status !== "final" && month < monthOf(new Date()) && <div className="mt-4"><Act action="statement_finalise" label="Finalise this month" fields={{ month }} done="Final. The month takes no more expenses." /></div>}
          </Card>
          <Card title="Expenses">
            {d.status !== "final" && <Act action="expense_add" label="Add the expense" done="Added.">
              <label className="font-body text-sm">Date paid<br /><input name="spent_on" type="date" required className={input} /></label>
              <label className="font-body text-sm">Category<br /><select name="category" className={input}>{d.categories.map((c) => <option key={c.slug} value={c.slug}>{c.label} ({c.gl})</option>)}</select></label>
              <label className="font-body text-sm">Amount in dollars<br /><input name="amount" inputMode="decimal" required placeholder="49.95" className={`${input} w-28`} /></label>
              <label className="font-body text-sm">GST/HST inside (optional)<br /><input name="tax" inputMode="decimal" placeholder="5.75" className={`${input} w-28`} /></label>
              <label className="font-body text-sm">Paid to<br /><input name="vendor" required maxLength={120} className={input} /></label>
              <label className="font-body text-sm">Note (optional)<br /><input name="note" maxLength={300} className={input} /></label>
            </Act>}
            <Listed id="expenses"><div role="region" aria-label="Expenses" tabIndex={0} className="overflow-x-auto mt-4">
              <table className="w-full font-body text-sm"><caption className="sr-only">Expenses of the month, newest first</caption>
                <thead><tr className="text-left"><th scope="col" className="p-2">Date</th><th scope="col" className="p-2">Category</th><th scope="col" className="p-2">Paid to</th><th scope="col" className="p-2 text-right">Amount</th><th scope="col" className="p-2"><span className="sr-only">Remove</span></th></tr></thead>
                <tbody>
                  {d.expenses.length === 0 && <tr><td colSpan={5} className="p-4 text-center">No expenses this month.</td></tr>}
                  {d.expenses.map((e) => <tr key={e.id} className="border-t border-brand-grey-dark"><td data-l="Date" className="p-2">{e.spent_on}</td><td data-l="Category" className="p-2">{e.category} ({e.gl})</td><td data-l="Paid to" className="p-2">{e.vendor}{e.note ? `: ${e.note}` : ""}</td><td data-l="Amount" className="p-2 text-right">{cad(e.amount_cents)}</td>
                    <td data-l="Remove" className="p-2">{d.status !== "final" && <Act action="expense_remove" label="Remove" tone="plain" fields={{ id: e.id }} done="Removed." />}</td></tr>)}
                </tbody>
              </table>
            </div></Listed>
          </Card>
        </div>
        <aside className="flex flex-col gap-6">
          <Card title="Checks" tone={r.order_mismatches.length || r.unlinked_payments || r.failed_payouts ? "next" : undefined}>
            <ul className="font-body text-sm flex flex-col gap-2" data-testid="checks">
              <li>{count(r.orders_checked, "order")} paid this month. {r.order_mismatches.length === 0 ? <Badge s="ok">all tie to their payments</Badge> : <><Badge s="failed">{r.order_mismatches.length} {r.order_mismatches.length === 1 ? "does" : "do"} not tie</Badge>{" "}
                {r.order_mismatches.map((m) => <Link key={m.id} href={`/staff/orders/${m.id}`} className="underline mr-2">{m.number}</Link>)}</>}</li>
              <li>{r.unlinked_payments === 0 ? "No payment from the provider is waiting for its order." : <><Badge s="failed">{r.unlinked_payments}</Badge> {r.unlinked_payments === 1 ? "payment from the provider has" : "payments from the provider have"} no order yet.</>}</li>
              <li>{r.failed_payouts === 0 ? "No print shop payout has failed." : <><Badge s="failed">{r.failed_payouts}</Badge> print shop {r.failed_payouts === 1 ? "payout" : "payouts"} failed: <Link href="/staff/payouts" className="underline">open Payouts</Link>.</>}</li>
            </ul>
          </Card>
          <Card title="Fee check" tone={d.fee_check.problems.length ? "next" : undefined}>
            <p className="font-body text-sm mb-2" data-testid="fee-check">{count(d.fee_check.orders_checked, "order")} paid this month checked against the tax rates, the shipping rule, the print shop payouts, the partner commission rates and the expected card fee. The same check prints on every deploy.</p>
            {d.fee_check.problems.length === 0 ? <Badge s="ok">every fee matches its rule</Badge> : <ul className="font-body text-sm flex flex-col gap-1">{d.fee_check.problems.slice(0, 30).map((x, i) => <li key={i}><Badge s="failed">{x.kind.replace("_", " ")}</Badge> {x.ref}: {x.detail}</li>)}</ul>}
          </Card>
          <Card title="Payout files" tone={r.payout_unmatched.length ? "next" : undefined}>
            <p className="font-body text-sm mb-2">Import the card provider's itemized payout report for the month (Reports, Payout reconciliation, Itemized, CSV). Each charge and refund is tied to its payment; the fees go on 6400.</p>
            <ul className="font-body text-sm flex flex-col gap-2 mb-3" data-testid="payout-checks">
              <li>{r.payout_lines === 0 ? "No payout file lines for this month yet." : `${count(r.payout_lines, "line")} this month, ${cad(r.payout_fee_cents)} in fees.`}</li>
              {r.payout_lines > 0 && <li>{r.payout_unmatched.length === 0 ? <Badge s="ok">every charge and refund ties to a payment</Badge> : <><Badge s="failed">{r.payout_unmatched.length} {r.payout_unmatched.length === 1 ? "does" : "do"} not tie</Badge>{" "}
                {r.payout_unmatched.slice(0, 20).map((u) => <span key={u.balance_txn} className="block">{u.paid_out_on} {u.category} {cad(u.gross_cents)} {u.intent_ref ?? u.balance_txn}</span>)}</>}</li>}
            </ul>
            <PayoutFileImport />
            {r.payout_files.length > 0 && <p className="font-body text-xs mt-3">Last imported: {r.payout_files.map((f) => `${f.name} (${count(f.lines, "line")})`).join(", ")}</p>}
          </Card>
          <Card title="Ledger accounts">
            <ul className="font-body text-sm">{d.accounts.map((a) => <li key={a.code}>{a.code} {a.name}</li>)}</ul>
          </Card>
        </aside>
      </div>
    </>
  );
}
