import Link from "next/link";
import { notFound } from "next/navigation";
import { Badge, Card, PageHead } from "@/features/staff/kit";
import { needStaff, read } from "@/features/staff/need";
import { Listed } from "@almash/kit/list/listed";
import { cad } from "@/features/orders/OrderSummary";
import { PartnerForm } from "@/features/shop/PartnerForm";
import { setting } from "@/server/settings";

export const metadata = { title: "Partners" };
interface App { id: string; name: string; email: string; organisation: string | null; audience: string | null }
interface Row { id: string; code: string; name: string; kind: string; status: string; commission_pct: number; clicks: number; orders: number; pending_cents: number; approved_cents: number; paid_cents: number }

// Referral partners (clubs, agencies, creators) who send customers by their link and earn a share of each order.
// Finance and Admin add and pay them; Sales reads them.
export default async function Partners() {
  const staff = await needStaff();
  if (!["admin", "finance", "sales"].includes(staff.role)) notFound();
  const [rows, apps, cfg] = await Promise.all([read<Row[]>(staff, "staff_read", "partners", {}).then((r) => r ?? []), read<App[]>(staff, "staff_read", "partner_applications", {}).then((r) => r ?? []),
    setting<{ cookie_days?: number; approve_days_after_delivery?: number }>("partners").catch(() => ({} as { cookie_days?: number; approve_days_after_delivery?: number }))]);
  const may = staff.role === "admin" || staff.role === "finance";
  return (
    <>
      <PageHead title="Partners" purpose={`Orders within ${cfg.cookie_days ?? 30} days of a click count. Approved ${cfg.approve_days_after_delivery ?? 30} days after delivery.`} />
      {apps.length > 0 && <Card title={`Applications (${apps.length})`} tone="next"><ul className="font-body text-sm flex flex-col gap-2" data-testid="partner-applications">{apps.map((a) => <li key={a.id}><Link href={`/staff/leads/${a.id}`} className="underline font-semibold">{a.organisation || a.name}</Link>, {a.email}: {a.audience}</li>)}</ul><p className="font-body text-sm mt-2">Add the ones you accept below with the same email; mark the lead won or lost on its page.</p></Card>}
      {may && <Card title="Add a partner" tone="next"><PartnerForm /></Card>}
      <Listed id="partners" order="newest" by={rows.map((p) => ({ Partner: p.name, Kind: p.kind, Status: p.status }))}><div role="region" aria-label="Partners" tabIndex={0} className="overflow-x-auto bg-white border border-brand-grey-dark mt-6">
        <table className="w-full font-body text-sm" data-testid="partners"><caption className="sr-only">Partners, newest first</caption>
          <thead><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">Partner</th><th scope="col" className="p-3">Share</th><th scope="col" className="p-3">Clicks</th><th scope="col" className="p-3">Orders</th><th scope="col" className="p-3">To pay</th><th scope="col" className="p-3">Paid</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={6} className="p-6 text-center">No partners yet.</td></tr>}
            {rows.map((p) => (
              <tr key={p.id} className="border-t border-brand-grey-dark">
                <th data-l="Partner" scope="row" className="p-3 text-left"><Link href={`/staff/partners/${p.id}`} className="underline font-semibold">{p.name}</Link> <Badge s={p.status}>{p.status}</Badge><span className="block font-normal">/r/{p.code}, {p.kind}</span></th>
                <td data-l="Share" className="p-3">{p.commission_pct}%</td><td data-l="Clicks" className="p-3">{p.clicks}</td><td data-l="Orders" className="p-3">{p.orders}</td><td data-l="To pay" className="p-3">{cad(p.approved_cents)}{p.pending_cents > 0 ? ` (+${cad(p.pending_cents)} waiting)` : ""}</td><td data-l="Paid" className="p-3">{cad(p.paid_cents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div></Listed>
    </>
  );
}
