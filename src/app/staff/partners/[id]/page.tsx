import Link from "next/link";
import { notFound } from "next/navigation";
import { Act } from "@/features/staff/Act";
import { Badge, Card, Kv } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";
import { cad } from "@/features/orders/OrderSummary";
import { PartnerForm } from "@/features/shop/PartnerForm";

export const metadata = { title: "Partner" };
interface Partner {
  id: string; code: string; name: string; email: string; kind: string; status: string; commission_pct: number; clicks: number; orders: number; pending_cents: number; approved_cents: number; paid_cents: number; created_at: string;
  commissions: Array<{ id: string; order_number: string; order_id: string; order_status: string; base_cents: number; pct: number; amount_cents: number; status: string; created_at: string; paid_reference: string | null }>;
}
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

// One partner: its link, its orders and commissions, and Finance's payment of what is approved (sent by bank transfer
// or e-transfer outside the site, then recorded here with its reference).
export default async function PartnerPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const staff = await needStaff();
  if (!["admin", "finance", "sales"].includes(staff.role)) notFound();
  const p = /^[0-9a-f-]{36}$/.test(id) ? await read<Partner>(staff, "staff_read", "partner", { id }) : null;
  if (!p) notFound();
  const may = staff.role === "admin" || staff.role === "finance";
  return (
    <>
      <p className="font-body text-sm mb-3"><Link href="/staff/partners" className="underline">All partners</Link></p>
      <p className="label-red mb-1">{p.kind}, {p.status}</p>
      <h1 className="font-display text-4xl tracking-widest mb-6">{p.name}</h1>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 flex flex-col gap-6">
          <Card title="Orders and commission">
            {p.commissions.length === 0 ? <p className="font-body text-sm">No orders yet.</p> : (
              <ul className="flex flex-col gap-2 font-body text-sm">{p.commissions.map((c) => (
                <li key={c.id} className="border-t border-brand-grey-dark pt-2"><Link className="underline" href={`/staff/orders/${c.order_id}`}>{c.order_number}</Link> ({c.order_status}): {cad(c.amount_cents)}, {c.pct}% of {cad(c.base_cents)} <Badge s={c.status}>{c.status}</Badge>
                  <span className="block text-brand-black/70">{when(c.created_at)}{c.paid_reference ? `, paid ${c.paid_reference}` : ""}</span></li>))}</ul>
            )}
          </Card>
          {may && <Card title="Change"><PartnerForm id={p.id} defaults={{ name: p.name, email: p.email, commission_pct: p.commission_pct, status: p.status }} /></Card>}
        </div>
        <aside className="flex flex-col gap-6">
          <Card title="Totals"><Kv rows={[["Link", `/r/${p.code}`], ["Email", p.email], ["Share", `${p.commission_pct}%`], ["Clicks", String(p.clicks)], ["Waiting for delivery", cad(p.pending_cents)], ["Approved to pay", cad(p.approved_cents)], ["Paid", cad(p.paid_cents)]]} /></Card>
          {may && p.approved_cents > 0 && (
            <Card title="Pay what is approved" tone="next">
              <p className="font-body text-sm mb-3">Send {cad(p.approved_cents)} by bank transfer or e-transfer, then record it. The partner is emailed.</p>
              <Act action="partner_pay" label="Record payment" fields={{ id: p.id }} done="Recorded. The partner is emailed."><label className="font-body text-sm">Payment reference<br /><input name="reference" required minLength={3} className={input} /></label></Act>
            </Card>
          )}
        </aside>
      </div>
    </>
  );
}
