import Link from "next/link";
import { Live } from "@/features/staff/Live";
import { Badge, PageHead } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";
import { Listed } from "@almash/kit/list/listed";
import { cad } from "@/features/orders/OrderSummary";
import type { StaffQuote } from "@/server/quotes";

export const metadata = { title: "Quotes" };
const FILTERS = ["", "draft", "sent", "ending", "approved", "declined", "expired", "withdrawn"];

export default async function StaffQuotes({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const staff = await needStaff();
  const sp = await searchParams;
  const status = FILTERS.includes(sp.status ?? "") ? (sp.status ?? "") : "";
  const r = (await read<{ rows: StaffQuote[] }>(staff, "staff_read", "quotes", { status }))!;
  return (
    <>
      <Live topics={["quotes"]} />
      <PageHead title="Quotes" purpose="Newest first. An unanswered quote expires and its lead comes back to the list.">
        {["admin", "sales", "support"].includes(staff.role) && <Link data-bm="sm" href="/staff/quotes/new" className="h-11 px-4 inline-flex items-center bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs">New quote</Link>}
      </PageHead>
      <nav aria-label="Quote status" className="flex flex-wrap gap-2 mb-4 font-subheading text-xs uppercase tracking-widest">
        {FILTERS.map((f) => <Link key={f} href={f ? `/staff/quotes?status=${f}` : "/staff/quotes"} aria-current={f === status ? "page" : undefined} className={`px-3 py-2 border ${f === status ? "bg-brand-black text-white border-brand-black" : "bg-white border-brand-grey-dark"}`}>{f === "ending" ? "ending soon" : f || "All"}</Link>)}
      </nav>
      {r.rows.length === 0 ? <p className="adm-empty">No quotes here yet.</p> : (
        <Listed id="quotes" order="newest" filters={["By"]}><div className="adm-scroll" tabIndex={0}><table className="adm-table" data-testid="quotes">
          <thead><tr><th>Quote</th><th>Customer</th><th>State</th><th className="num">Before tax</th><th>Sent</th><th>Open until</th><th>By</th></tr></thead>
          <tbody>{r.rows.map((q) => (
            <tr key={q.id}><td data-l="Quote"><Link href={`/staff/quotes/${q.id}`} className="underline font-semibold" data-guide="quote-open">{q.number}</Link></td><td data-l="Customer">{q.customer_name}</td><td data-l="State"><Badge s={q.status} /></td>
              <td data-l="Before tax" className="num">{cad(q.subtotal_cents - q.discount_cents)}</td><td data-l="Sent">{when(q.sent_at)}</td><td data-l="Open until">{when(q.expires_at)}</td><td data-l="By">{q.created_by_name ?? ""}</td></tr>
          ))}</tbody>
        </table></div></Listed>
      )}
    </>
  );
}
