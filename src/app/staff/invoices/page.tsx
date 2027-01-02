import { longDay } from "@/lib/clock";
import Link from "next/link";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { Badge, PageHead, Tiles } from "@/features/staff/kit";
import { Listed } from "@almash/kit/list/listed";
import { cad, invoiceLabel } from "@/features/orders/OrderSummary";
import { INVOICE_STATE, INVOICE_TONE, type InvoiceState } from "@/features/money/written-invoice";

export const metadata = { title: "Invoices" };
export const dynamic = "force-dynamic";
interface Row { id: string; kind: "order" | "invoice"; url: string; due_on: string | null; number: string; name: string; email: string; status: string; date: string; total_cents: number; paid_cents: number; refunded_cents: number; balance_cents: number }
const SHOW = ["all", "owing", "paid", "written", "draft"];
const FILTER: Record<string, string> = { all: "All", owing: "Owing", paid: "Paid", written: "Without an order", draft: "Drafts" };

// Every invoice, newest first, with what is still owed: the one of each order, and the ones Finance wrote without an order. Each opens as a PDF from its row.
export default async function StaffInvoices({ searchParams }: { searchParams: Promise<{ show?: string; q?: string }> }) {
  const staff = await needStaff();
  const sp = await searchParams;
  const show = SHOW.includes(sp.show ?? "") ? (sp.show as string) : "all";
  const q = (sp.q ?? "").slice(0, 80);
  const d = await read<{ owing_count: number; owing_cents: number; drafts: number; rows: Row[] }>(staff, "staff_read", "invoices", { show, q });
  if (!d) return <PageHead title="Invoices" purpose="Invoices are for Admin, Finance, Sales and Support." />;
  return (
    <>
      <Live topics={["orders", "money"]} />
      <PageHead title="Invoices" purpose="Newest first. Open the PDF, or the order or invoice to take a payment.">
        {["admin", "finance"].includes(staff.role) && <Link data-bm="sm" href="/staff/invoices/new" className="inline-flex items-center h-11 px-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs">New invoice</Link>}
      </PageHead>
      <div className="shop-tiles"><Tiles items={[{ k: "Owing", v: String(d.owing_count), sub: "orders and invoices", href: "/staff/invoices?show=owing", warn: d.owing_count > 0 }, { k: "Who owes", v: cad(d.owing_cents), sub: "by person, and how late", href: "/staff/invoices/owing" }, ...(d.drafts ? [{ k: "Drafts", v: String(d.drafts), sub: "not sent yet", href: "/staff/invoices?show=draft" }] : []), { k: "Showing", v: String(d.rows.length), sub: "up to 200" }]} /></div>
      <form className="flex flex-wrap items-end gap-3 mb-4 font-body text-sm" role="search" aria-label="Find an invoice">
        <label>Number, name or email<br /><input name="q" defaultValue={q} maxLength={80} className="h-11 px-3 border border-brand-grey-dark bg-white" /></label>
        <input type="hidden" name="show" value={show} />
        <button className="h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs hover:border-brand-red hover:text-brand-red">Find</button>
      </form>
      <nav aria-label="Invoice filter" className="flex flex-wrap gap-2 mb-4 font-subheading text-xs uppercase tracking-widest">
        {SHOW.map((f) => <Link key={f} href={`/staff/invoices?show=${f}${q ? `&q=${encodeURIComponent(q)}` : ""}`} aria-current={f === show ? "page" : undefined} className={`px-3 py-2 border ${f === show ? "bg-brand-black text-white" : "bg-white"}`}>{FILTER[f]}</Link>)}
      </nav>
      {d.rows.length === 0 ? <p className="font-body bg-white border border-brand-grey-dark p-4">No invoices here yet.</p> : (
        <Listed id="invoices" find={false}><div role="region" aria-label="Invoices" tabIndex={0} className="overflow-x-auto"><table className="w-full font-body text-sm"><caption className="sr-only">Invoices, newest first</caption>
          <thead><tr>{["Number", "Customer", "Date", "Status", "Total", "Paid", "Owing", "Invoice"].map((h, i) => <th key={h} scope="col" className={`p-2 text-left ${i >= 4 && i < 7 ? "text-right" : ""}`}>{h}</th>)}</tr></thead>
          <tbody>{d.rows.map((r) => (
            <tr key={r.id} className="border-t border-brand-grey-dark">
              <td data-l="Number" className="p-2 whitespace-nowrap"><Link href={r.url} className="underline">{r.number}</Link></td>
              <td data-l="Customer" className="p-2 break-words">{r.name}<br /><span className="text-brand-black/80">{r.email}</span></td>
              <td data-l="Date" className="p-2 whitespace-nowrap">{when(r.date)}</td>
              <td data-l="Status" className="p-2">{r.kind === "invoice" ? <><Badge s={INVOICE_TONE[r.status as InvoiceState]}>{INVOICE_STATE[r.status as InvoiceState]}</Badge>{r.balance_cents > 0 && r.due_on ? <span className="block text-xs mt-1">due {longDay(r.due_on)}</span> : null}</> : <Badge s={r.status === "paid" && r.balance_cents > 0 ? "new" : r.status}>{invoiceLabel(r)}</Badge>}</td>
              <td data-l="Total" className="p-2 text-right whitespace-nowrap">{cad(r.total_cents)}</td>
              <td data-l="Paid" className="p-2 text-right whitespace-nowrap">{cad(r.paid_cents)}</td>
              <td data-l="Owing" className={`p-2 text-right whitespace-nowrap ${r.balance_cents > 0 ? "font-semibold text-brand-red" : ""}`}>{cad(r.balance_cents)}</td>
              <td data-l="Invoice" className="p-2"><a href={r.kind === "invoice" ? `/staff/invoices/${r.id}/pdf` : `/staff/orders/${r.id}/invoice`} download className="underline">PDF</a></td>
            </tr>))}</tbody></table></div></Listed>
      )}
    </>
  );
}
