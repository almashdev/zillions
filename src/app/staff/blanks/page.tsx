import { Act } from "@/features/staff/Act";
import { Card, PageHead } from "@/features/staff/kit";
import { needStaff, read, whenEnd } from "@/features/staff/need";
import { SkuImport } from "@/features/shop/SkuImport";

export const metadata = { title: "Blanks providers" };
interface Provider { id: string; code: string; name: string; order_email: string; contact_name: string | null; phone: string | null; feed: string; api_kind: string | null; lead_days: number; active: boolean; skus: number; in_stock: number; stock_at: string | null }
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

// Where blanks come from. A job picks the provider that has every size in stock at the lowest cost; the purchase order
// is emailed to the provider's order address with a link to confirm, add tracking or report a problem.
export default async function Blanks() {
  const staff = await needStaff();
  const rows = (await read<Provider[]>(staff, "staff_read", "providers"))!;
  const admin = staff.role === "admin";
  return (
    <>
      <PageHead title="Blanks providers" purpose="Each provider's catalogue: style, colour, size, cost and stock. Import their CSV after each price or stock update; a stock column left blank means they confirm each order." />
      <div className="flex flex-col gap-6">
        {rows.length === 0 && <p className="font-body">No provider yet. Add the first one below.</p>}
        {rows.map((p) => (
          <Card key={p.id} title={`${p.name}${p.active ? "" : " (off)"}`}>
            <p className="font-body text-sm mb-3">{p.skus} items, {p.in_stock} in stock or confirmed per order. Orders go to {p.order_email}. Ships in about {p.lead_days} days.{p.stock_at ? ` Stock from ${whenEnd(p.stock_at)}` : ""}{p.api_kind ? ` Feed: ${p.api_kind}.` : ""}</p>
            {admin && <>
              <SkuImport providerId={p.id} name={p.name} />
              <div className="mt-4"><Act action="provider_save" label="Save" tone="plain" fields={{ id: p.id }} done="Saved.">
                <label className="font-body text-sm">Order email<br /><input name="order_email" defaultValue={p.order_email} className={input} /></label>
                <label className="font-body text-sm">Days to ship<br /><input name="lead_days" inputMode="numeric" defaultValue={p.lead_days} className={`${input} w-24`} /></label>
                <label className="font-body text-sm">In use<br /><select name="active" defaultValue={String(p.active)} className={input}><option value="true">Yes</option><option value="false">No</option></select></label>
              </Act></div>
            </>}
          </Card>
        ))}
        {admin && <Card title="Add a provider">
          <Act action="provider_save" label="Add the provider" done="Added.">
            <label className="font-body text-sm">Name<br /><input name="name" required className={input} /></label>
            <label className="font-body text-sm">Short code<br /><input name="code" required pattern="[a-z0-9][a-z0-9\-]{1,30}" title="Small letters, numbers and dashes, no spaces" className={input} /></label>
            <label className="font-body text-sm">Order email<br /><input name="order_email" type="email" required className={input} /></label>
            <label className="font-body text-sm">Days to ship<br /><input name="lead_days" inputMode="numeric" defaultValue="3" className={`${input} w-24`} /></label>
          </Act>
        </Card>}
      </div>
    </>
  );
}
