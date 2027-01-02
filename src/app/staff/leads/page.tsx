import Link from "next/link";
import { Badge, PageHead } from "@/features/staff/kit";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { cad } from "@/features/orders/OrderSummary";
import { LeadDashboard } from "@almash/kit/lead-dashboard/view";
import { rangeOf, type LeadDashboardData } from "@almash/kit/lead-dashboard";
import "@almash/kit/lead-dashboard/lead-dashboard.css";
import { BulkBar, Pick } from "@/features/staff/Bulk";
import { kindWords, LEAD_FILTERS, leadFilter, turnWords, answeringWords, type Lead } from "@/features/staff/leads";
import { HEAT_WORD } from "@/features/staff/today";
import { Listed } from "@almash/kit/list/listed";

export const metadata = { title: "Leads" };
export default async function StaffLeads({ searchParams }: { searchParams: Promise<{ status?: string; view?: string; range?: string }> }) {
  const staff = await needStaff();
  const sp = await searchParams;
  const mayDash = ["admin", "sales", "support", "finance"].includes(staff.role), dash = mayDash && sp.view === "dashboard";
  const status = leadFilter(sp.status);
  const nav = (
    <nav aria-label="Lead status" className="flex flex-wrap gap-2 mb-4 font-subheading text-xs uppercase tracking-widest">
      {[...LEAD_FILTERS.map(([f, label]) => ({ href: f === "open" ? "/staff/leads" : `/staff/leads?status=${f}`, on: !dash && f === status, label })), ...(mayDash ? [{ href: "/staff/leads?view=dashboard", on: dash, label: "Dashboard" }] : [])].map((x) => <Link key={x.href} href={x.href} aria-current={x.on ? "page" : undefined} className={`px-3 py-2 border ${x.on ? "bg-brand-black text-white border-brand-black" : "bg-white border-brand-grey-dark hover:border-brand-red"}`}>{x.label}</Link>)}
    </nav>);
  if (dash) {
    const d = (await read<LeadDashboardData>(staff, "staff_read", "lead_dashboard", { range: rangeOf(sp.range) }))!;
    return <><Live topics={["leads"]} /><PageHead title="Leads" purpose="Every way people reach the shop, and what became of them." />{nav}<LeadDashboard d={d} base="/staff/leads?view=dashboard" words={{ request: "Quotes and orders", win: "Paid orders" }} /></>;
  }
  const r = (await read<{ rows: Lead[] }>(staff, "staff_read", "leads", { status: status === "all" ? "" : status }))!;
  const mayBulk = staff.role !== "finance";
  return (
    <>
      <Live topics={["leads"]} />
      <PageHead title="Leads" purpose={status === "open" ? "Hottest first, with the reason. Start at the top." : "Newest first."} />
      {nav}
      <Listed id="leads" order={status === "open" ? "usual" : "newest"} filters={["Kind", "Owner"]}><div role="region" aria-label="Leads" tabIndex={0} className="overflow-x-auto bg-white border border-brand-grey-dark">
        <table className="w-full font-body text-sm" data-testid="leads">
          <caption className="sr-only">{status === "open" ? "Open leads, hottest first" : "Leads, newest first"}</caption>
          <thead><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">Lead</th><th scope="col" className="p-3">Kind</th><th scope="col" className="p-3">Status</th><th scope="col" className="p-3">Owner</th><th scope="col" className="p-3 text-right">Value</th><th scope="col" className="p-3">Received</th></tr></thead>
          <tbody>
            {r.rows.length === 0 && <tr><td colSpan={6} className="p-6 text-center">{status === "open" ? "Every lead is dealt with." : "No leads here yet."}</td></tr>}
            {r.rows.map((l) => (
              <tr key={l.id} className="border-t border-brand-grey-dark">
                <th data-l="Lead" scope="row" className="p-3 text-left font-normal">{mayBulk && <Pick id={l.id} label={l.name ?? "this lead"} />}<Link href={`/staff/leads/${l.id}`} className="underline underline-offset-2 font-semibold">{l.name ?? "No name"}</Link>
                  {HEAT_WORD[l.heat.level] && status === "open" && <> <Badge s={l.heat.level === "hot" ? "urgent" : l.heat.level === "warm" ? "contacted" : "withdrawn"}>{HEAT_WORD[l.heat.level]}</Badge></>}
                  {l.heat.why.length > 0 && <span className="block text-brand-black/80">{l.heat.why.join(". ")}</span>}
                  {(turnWords(l, staff.id) ?? answeringWords(l)) && <span className="block font-semibold">{turnWords(l, staff.id) ?? answeringWords(l)}</span>}</th>
                <td data-l="Kind" className="p-3">{kindWords(l)}</td><td data-l="Status" className="p-3"><Badge s={l.status} /></td><td data-l="Owner" className="p-3">{l.owner_name ?? <span className="text-brand-red font-semibold">No owner</span>}</td>
                <td data-l="Value" className="p-3 text-right">{l.value_cents ? cad(l.value_cents) : ""}</td><td data-l="Received" className="p-3">{when(l.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div></Listed>
      {mayBulk && r.rows.length > 0 && <BulkBar action="leads_bulk" noun={["lead", "leads"]} options={[{ label: "Take", fields: { do: "take" } }, { label: "Contacted", fields: { do: "contacted" } }, { label: "Lost", fields: { do: "lost" }, ask: "Mark {n} as lost?" }, { label: "Spam", fields: { do: "spam" }, ask: "Mark {n} as spam? They leave every list." }]} />}
    </>
  );
}
