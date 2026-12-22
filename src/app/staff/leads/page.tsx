import Link from "next/link";
import { Badge, PageHead } from "@/features/staff/kit";
import { Live } from "@/features/staff/Live";
import { needStaff, read, when } from "@/features/staff/need";
import { cad } from "@/features/orders/OrderSummary";
import { LeadDashboard } from "@almash/kit/lead-dashboard/view";
import { rangeOf, type LeadDashboardData } from "@almash/kit/lead-dashboard";
import "@almash/kit/lead-dashboard/lead-dashboard.css";

export const metadata = { title: "Leads" };
export interface Lead { id: string; created_at: string; kind: string; status: string; source: string; name: string | null; email: string | null; phone: string | null; message: string | null; detail: Record<string, unknown>;
  owner_id: string | null; owner_name: string | null; last_contact_at: string | null; next_step: string | null; value_cents: number | null; notes?: Array<{ at: string; note: string; by: string | null }>;
  source_label?: string | null; source_detail?: { source?: string; medium?: string; campaign?: string; term?: string; referrer?: string; landing?: string }; repeat_of?: string | null; repeat_of_name?: string | null;
  repeats?: Array<{ id: string; at: string; kind: string; source_label: string | null }> }
export const KIND: Record<string, string> = { quote: "Quote request", contact: "Contact", supplier: "Print shop", game: "Discount game", checkout: "Checkout" };
const FILTERS = ["", "new", "contacted", "won", "lost"];

export default async function StaffLeads({ searchParams }: { searchParams: Promise<{ status?: string; view?: string; range?: string }> }) {
  const staff = await needStaff();
  const sp = await searchParams;
  const mayDash = ["admin", "sales", "support", "finance"].includes(staff.role), dash = mayDash && sp.view === "dashboard";
  const status = FILTERS.includes(sp.status ?? "") ? (sp.status ?? "") : "";
  const nav = (
    <nav aria-label="Lead status" className="flex flex-wrap gap-2 mb-4 font-subheading text-xs uppercase tracking-widest">
      {[...FILTERS.map((f) => ({ href: f ? `/staff/leads?status=${f}` : "/staff/leads", on: !dash && f === status, label: f || "All" })), ...(mayDash ? [{ href: "/staff/leads?view=dashboard", on: dash, label: "Dashboard" }] : [])].map((x) => <Link key={x.href} href={x.href} aria-current={x.on ? "page" : undefined} className={`px-3 py-2 border ${x.on ? "bg-brand-black text-white border-brand-black" : "bg-white border-brand-grey-dark hover:border-brand-red"}`}>{x.label}</Link>)}
    </nav>);
  if (dash) {
    const d = (await read<LeadDashboardData>(staff, "staff_read", "lead_dashboard", { range: rangeOf(sp.range) }))!;
    return <><Live topics={["leads"]} /><PageHead title="Leads" purpose="Every way people reach the shop, and what became of them." />{nav}<LeadDashboard d={d} base="/staff/leads?view=dashboard" words={{ request: "Quotes and orders", win: "Paid orders" }} /></>;
  }
  const r = (await read<{ rows: Lead[] }>(staff, "staff_read", "leads", { status }))!;
  return (
    <>
      <Live topics={["leads"]} />
      <PageHead title="Leads" purpose="Quote requests, messages, print shop applications and game claims, newest first. A lead with no owner alerts the team after 10 minutes." />
      {nav}
      <div role="region" aria-label="Leads" tabIndex={0} className="overflow-x-auto bg-white border border-brand-grey-dark">
        <table className="w-full font-body text-sm" data-testid="leads">
          <caption className="sr-only">Leads, newest first</caption>
          <thead><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">Lead</th><th scope="col" className="p-3">Kind</th><th scope="col" className="p-3">Status</th><th scope="col" className="p-3">Owner</th><th scope="col" className="p-3 text-right">Value</th><th scope="col" className="p-3">Received</th></tr></thead>
          <tbody>
            {r.rows.length === 0 && <tr><td colSpan={6} className="p-6 text-center">No leads here yet.</td></tr>}
            {r.rows.map((l) => (
              <tr key={l.id} className="border-t border-brand-grey-dark">
                <th scope="row" className="p-3 text-left"><Link href={`/staff/leads/${l.id}`} className="underline underline-offset-2 font-semibold">{l.name ?? "No name"}</Link></th>
                <td className="p-3">{KIND[l.kind] ?? l.kind}</td><td className="p-3"><Badge s={l.status} /></td><td className="p-3">{l.owner_name ?? <span className="text-brand-red font-semibold">No owner</span>}</td>
                <td className="p-3 text-right">{l.value_cents ? cad(l.value_cents) : ""}</td><td className="p-3">{when(l.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
