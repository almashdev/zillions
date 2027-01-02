import Link from "next/link";
import { notFound } from "next/navigation";
import { Act } from "@/features/staff/Act";
import { Badge, Card, Kv } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";
import { Listed } from "@almash/kit/list/listed";
import { cad } from "@/features/orders/OrderSummary";
import { PartnerForm } from "@/features/shop/PartnerForm";
import { ChannelKeyForm } from "@/features/money/ChannelKeyForm";
import { setting } from "@/server/settings";

export const metadata = { title: "Partner" };
interface Partner {
  id: string; code: string; name: string; email: string; kind: string; status: string; commission_pct: number; clicks: number; orders: number; pending_cents: number; approved_cents: number; paid_cents: number; created_at: string; feed_on: boolean;
  commissions: Array<{ id: string; order_number: string; order_id: string; order_status: string; base_cents: number; pct: number; amount_cents: number; status: string; created_at: string; paid_reference: string | null }>;
}
type ChannelKey = { id: string; label: string; hint: string; created_at: string; last_used_at: string | null; uses: number; revoked_at: string | null };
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
  const [keys, site] = await Promise.all([read<ChannelKey[]>(staff, "staff_read", "channel_keys", { partner_id: p.id }).then((r) => r ?? []),
    setting<{ origin?: string }>("site").catch(() => ({} as { origin?: string }))]);
  const origin = site.origin ?? "https://zillions.ink";
  return (
    <>
      <p className="font-body text-sm mb-3"><Link href="/staff/partners" className="underline">All partners</Link></p>
      <p className="label-red mb-1">{p.kind}, {p.status}</p>
      <h1 className="font-display text-4xl tracking-widest mb-6">{p.name}</h1>
      {["admin", "finance"].includes(staff.role) && <p className="mb-6"><Link data-bm="sm" href={`/staff/invoices/new?who=${p.id}`} className="inline-flex items-center h-11 px-4 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs">New invoice</Link></p>}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 flex flex-col gap-6">
          <Card title="Orders and commission">
            {p.commissions.length === 0 ? <p className="font-body text-sm">No orders yet.</p> : (
              <Listed id="commissions" by={p.commissions.map((c) => ({ Order: c.order_number, Status: c.status, Added: when(c.created_at) }))}><ul className="flex flex-col gap-2 font-body text-sm">{p.commissions.map((c) => (
                <li key={c.id} className="border-t border-brand-grey-dark pt-2"><Link className="underline" href={`/staff/orders/${c.order_id}`}>{c.order_number}</Link> ({c.order_status}): {cad(c.amount_cents)}, {c.pct}% of {cad(c.base_cents)} <Badge s={c.status}>{c.status}</Badge>
                  <span className="block text-brand-black/70">{when(c.created_at)}{c.paid_reference ? `, paid ${c.paid_reference}` : ""}</span></li>))}</ul></Listed>
            )}
          </Card>
          <Card title="Reseller channel">
            <p className="font-body text-sm mb-2">The catalogue with links that credit this partner. {p.status !== "active" ? "It opens once the partner is active." : p.feed_on ? "The feed and widget are on." : "The feed and widget are off."}</p>
            <Kv rows={[["Product feed (JSON)", `${origin}/partner-feed/${p.code}`], ["Widget page", `${origin}/partner-widget/${p.code}`]]} />
            <p className="font-body text-sm mt-3">Embed code for their website:</p>
            <pre className="font-body text-xs bg-brand-grey p-2 whitespace-pre-wrap break-all">{`<iframe src="${origin}/partner-widget/${p.code}" title="Custom merch by Zillions" width="100%" height="520" style="border:0" loading="lazy"></iframe>`}</pre>
            {may && <div className="mt-3"><Act action="partner_feed_set" label={p.feed_on ? "Turn the feed off" : "Turn the feed on"} tone="plain" fields={{ id: p.id, on: p.feed_on ? "false" : "true" }} done="Changed." /></div>}
            <h3 className="font-subheading text-sm uppercase tracking-widest mt-5 mb-2">Channel API keys</h3>
            <p className="font-body text-sm mb-2">A key reads the catalogue and prices at {origin}/api/channel/v1/products with the header Authorization: Bearer and the key. The partner is emailed when a key is made.</p>
            {keys.length === 0 ? <p className="font-body text-sm">No keys yet.</p> : <ul className="font-body text-sm flex flex-col gap-2" data-testid="channel-keys">{keys.map((k) => <li key={k.id}>
              <strong>{k.label}</strong> ending {k.hint}: {k.revoked_at ? `revoked ${when(k.revoked_at)}` : `${k.uses} reads${k.last_used_at ? `, last ${when(k.last_used_at)}` : ""}`}
              {may && !k.revoked_at && <span className="ml-2 inline-block"><Act action="channel_key_revoke" label="Revoke" tone="plain" fields={{ id: k.id }} done="Revoked." /></span>}</li>)}</ul>}
            {may && p.status === "active" && <div className="mt-3"><ChannelKeyForm partnerId={p.id} /></div>}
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
