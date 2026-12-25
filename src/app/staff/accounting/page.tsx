import Link from "next/link";
import { notFound } from "next/navigation";
import { Act } from "@/features/staff/Act";
import { Live } from "@/features/staff/Live";
import { Card, PageHead } from "@/features/staff/kit";
import { needStaff, read } from "@/features/staff/need";
import { VIEWS, ledgerQuery, ledgerTables } from "@/features/money/ledger";
import { longMonth } from "@/lib/clock";

export const metadata = { title: "Accounting" };
export const dynamic = "force-dynamic";
type R = Record<string, unknown>;
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";
const LINES = [1, 2, 3, 4];

// Accounting (Zillions' own books): every money event is posted as a balanced entry within minutes, once. Finance and
// Admin read the trial balance, P&L, balance sheet, general ledger, GST/HST return and payouts owed, write and reverse
// manual entries, close months (Admin reopens) and download any view as CSV or PDF for the accountant.
export default async function Accounting({ searchParams }: { searchParams: Promise<{ view?: string; from?: string; to?: string; account?: string }> }) {
  const staff = await needStaff();
  if (!["admin", "finance"].includes(staff.role)) notFound();
  const sp = await searchParams, q = ledgerQuery(sp), view = q.view;
  const d = (await read<R>(staff, "staff_read", "accounting", q))!;
  const qs = (k: string, more: Record<string, string> = {}) => new URLSearchParams({ view: k, from: String(d.from ?? ""), to: String(d.to ?? ""), ...more }).toString();
  const accounts = Array.isArray(d.accounts) ? (d.accounts as Array<{ code: string; name: string }>) : [];
  const periods = Array.isArray(d.periods) ? (d.periods as Array<{ month: string; closed_at: string; by: string | null }>) : [];
  const acc: Record<string, string> = "account" in q && q.account ? { account: q.account } : {};
  const asOf = view === "tb" || view === "bs" || view === "payouts";
  return (
    <>
      <Live topics={["money", "orders"]} />
      <PageHead title="Accounting" purpose="Zillions keeps its own books. Every order payment, refund, print shop payout, purchase order, card fee, expense, referral reward and investor movement is posted as a balanced entry within minutes, once. Amounts are in CAD." />
      <nav aria-label="Accounting views" className="flex flex-wrap gap-3 font-body text-sm mb-4">
        {Object.entries(VIEWS).map(([k, label]) => <Link key={k} className={k === view ? "font-semibold underline" : "underline"} href={`/staff/accounting?${qs(k)}`} aria-current={k === view ? "page" : undefined}>{label}</Link>)}
        <Link className="underline" href="/staff/money">Money</Link>
      </nav>
      <form method="get" action="/staff/accounting" className="flex flex-wrap items-end gap-3 font-body text-sm mb-4">
        <input type="hidden" name="view" value={view} />
        {!asOf && <label>From<br /><input type="date" name="from" defaultValue={String(d.from ?? "")} className={input} /></label>}
        <label>{asOf ? "As of" : "To"}<br /><input type="date" name="to" defaultValue={String(d.to ?? "")} className={input} /></label>
        {view === "gl" && <label>Account (blank: all)<br /><input name="account" inputMode="numeric" maxLength={4} defaultValue={sp.account ?? ""} placeholder="6400" className={`${input} w-24`} /></label>}
        <button className="h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs hover:border-brand-red hover:text-brand-red">Show</button>
        <a className="underline" download href={`/staff/accounting/export?${qs(view, { format: "csv", ...acc })}`} data-testid="ledger-csv">Download CSV</a>
        <a className="underline" download href={`/staff/accounting/export?${qs(view, { format: "pdf", ...acc })}`}>Download PDF</a>
      </form>
      {Number(d.problems) > 0 && <p role="alert" className="font-body text-sm text-brand-red mb-4">{Number(d.problems)} money events could not be posted. They are on the To-do list for Finance; fix them before closing the month.</p>}
      <div className="flex flex-col gap-6">
        {ledgerTables(d).map((x) => (
          <Card key={x.title} title={x.title}>
            <div role="region" aria-label={x.title} tabIndex={0} className="overflow-x-auto">
              <table className="w-full font-body text-sm"><caption className="sr-only">{x.title}</caption>
                <thead><tr className="text-left">{x.head.map((h, i) => <th key={i} scope="col" className="p-2">{h}</th>)}</tr></thead>
                <tbody>
                  {x.rows.length === 0 && <tr><td colSpan={x.head.length} className="p-4 text-center">Nothing in this period.</td></tr>}
                  {x.rows.map((r, i) => <tr key={i} className="border-t border-brand-grey-dark">{r.map((c, j) => <td key={j} data-l={x.head[j]} className="p-2">{c}</td>)}</tr>)}
                </tbody>
              </table>
            </div>
          </Card>
        ))}
        {view === "journal" && <>
          <Card title="Write a manual entry">
            <p className="font-body text-sm mb-3">For what Zillions does not post itself: a remittance to the CRA, a transfer between accounts, an opening balance, a bill paid outside the expenses. Debits must equal credits. Entries are never changed; reverse one instead.</p>
            <Act action="ledger_entry" label="Post the entry" done="Posted.">
              <label className="font-body text-sm">Date<br /><input type="date" name="posted_on" className={input} /></label>
              <label className="font-body text-sm">What it is for<br /><input name="memo" required minLength={2} maxLength={300} className={input} /></label>
              <label className="font-body text-sm">Reference (optional)<br /><input name="ref" maxLength={80} className={input} /></label>
              {LINES.map((i) => <div key={i} className="flex flex-wrap gap-2 basis-full">
                <label className="font-body text-sm">Account {i}<br /><select name={`account_${i}`} defaultValue="" className={input}><option value="">None</option>{accounts.map((a) => <option key={a.code} value={a.code}>{a.code} {a.name}</option>)}</select></label>
                <label className="font-body text-sm">Debit {i}<br /><input name={`debit_${i}`} inputMode="decimal" className={`${input} w-28`} /></label>
                <label className="font-body text-sm">Credit {i}<br /><input name={`credit_${i}`} inputMode="decimal" className={`${input} w-28`} /></label></div>)}
            </Act>
          </Card>
          <Card title="Reverse a manual entry">
            <Act action="ledger_entry" label="Reverse it" tone="plain" fields={{ action: "reverse" }} done="Reversed with a new entry.">
              <label className="font-body text-sm">Entry number<br /><input name="id" inputMode="numeric" required className={`${input} w-28`} /></label>
            </Act>
          </Card>
          <Card title="Close a month">
            <p className="font-body text-sm mb-3">A closed month takes no manual entries; anything Zillions posts for it lands on the first open day after. Close a month once the bank and card provider statements match.</p>
            <Act action="ledger_period" label="Close the month" tone="plain" done="Closed.">
              <label className="font-body text-sm">Month (any day in it)<br /><input type="date" name="month" required className={input} /></label>
            </Act>
            <p className="font-body text-sm mt-3">{periods.length === 0 ? "No month is closed yet." : `Closed: ${periods.map((p) => `${longMonth(p.month)}${p.by ? ` by ${p.by}` : ""}`).join(", ")}.`}</p>
            {staff.role === "admin" && periods.length > 0 && <div className="mt-3"><Act action="ledger_period" label="Reopen" tone="plain" fields={{ action: "reopen" }} done="Reopened.">
              <label className="font-body text-sm">Month<br /><select name="month" className={input}>{periods.map((p) => <option key={p.month} value={p.month}>{longMonth(p.month)}</option>)}</select></label>
            </Act></div>}
          </Card>
        </>}
      </div>
    </>
  );
}
