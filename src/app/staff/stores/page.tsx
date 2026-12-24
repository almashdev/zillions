import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { Badge, PageHead } from "@/features/staff/kit";
import { needStaff, read } from "@/features/staff/need";
import { cad } from "@/features/orders/OrderSummary";

export const metadata = { title: "Shop stores" };
interface Store { id: string; slug: string; name: string; origin: string; shop_name: string | null; print_shop_id: string | null; platform_fee_pct: number; markup_pct: number; is_active: boolean; custom_domain: string | null; domain_status: string; domain_live: boolean; domain_sub_status: string | null; domain_price_cents: number; orders: number; sales_cents: number }

// The branded stores print shops run on the platform, newest first: their fee, markup, domain and sales. Admin sets
// the fee, switches a store off, marks a domain verified by hand, or includes an own domain at no charge (0038).
const PLAN: Record<string, string> = { active: "paid", included: "included free", canceling: "stopped, on to the month end", past_due: "payment failed, in grace", ended: "ended" };

export default async function Stores() {
  const staff = await needStaff();
  const rows = (await read<Store[]>(staff, "staff_read", "stores"))!;
  const admin = staff.role === "admin";
  const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white w-24";
  return (
    <>
      <PageHead title="Shop stores" purpose="Each print shop's own branded store. Orders there go to that shop; Zillions keeps the platform fee and the blanks cost." />
      <div role="region" aria-label="Stores" tabIndex={0} className="overflow-x-auto bg-white border border-brand-grey-dark">
        <table className="w-full font-body text-sm" data-testid="stores">
          <caption className="sr-only">Stores, newest first</caption>
          <thead><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">Store</th><th scope="col" className="p-3">Shop</th><th scope="col" className="p-3">Domain</th><th scope="col" className="p-3 text-right">Sales</th><th scope="col" className="p-3">Fee and markup</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} className="p-6 text-center">No store yet. A print shop opens one from its portal.</td></tr>}
            {rows.map((s) => (
              <tr key={s.id} className="border-t border-brand-grey-dark align-top">
                <th data-l="Store" scope="row" className="p-3 text-left"><a href={s.origin} className="underline" target="_blank" rel="noopener">{s.name}</a>{!s.is_active && <span className="block text-brand-red">Off</span>}</th>
                <td data-l="Shop" className="p-3">{s.print_shop_id ? <Link href={`/staff/print-shops/${s.print_shop_id}`} className="underline">{s.shop_name}</Link> : "None"}</td>
                <td data-l="Domain" className="p-3">{s.custom_domain ? <>{s.custom_domain} <Badge s={s.domain_status} /><span className="block">{s.domain_live ? "Served" : "Not served"}, plan {PLAN[s.domain_sub_status ?? ""] ?? "not started"}</span></> : "Free address only"}</td>
                <td data-l="Sales" className="p-3 text-right">{s.orders} orders, {cad(s.sales_cents)}</td>
                <td data-l="Fee and markup" className="p-3">{s.platform_fee_pct}% fee, {s.markup_pct}% markup
                  {admin && <div className="mt-2 flex flex-col gap-2">
                    <Act action="store_set" label="Set fee" tone="plain" fields={{ id: s.id }} done="Saved."><input name="platform_fee_pct" aria-label={`Platform fee for ${s.name}`} defaultValue={String(s.platform_fee_pct)} className={input} /></Act>
                    <Act action="store_set" label={s.is_active ? "Switch off" : "Switch on"} tone="plain" fields={{ id: s.id, is_active: String(!s.is_active) }} done="Saved." />
                    {s.custom_domain && s.domain_status !== "verified" && <Act action="store_set" label="Mark domain verified" tone="plain" fields={{ id: s.id, verify_domain: "true" }} done="Verified." />}
                    {s.custom_domain && s.domain_sub_status !== "included" && !["active", "canceling", "past_due"].includes(s.domain_sub_status ?? "") && <Act action="store_set" label="Include own domain free" tone="plain" fields={{ id: s.id, include_domain: "true" }} done="Included." />}
                    {s.domain_sub_status === "included" && <Act action="store_set" label="Stop including the domain" tone="plain" fields={{ id: s.id, include_domain: "false" }} done="The shop now needs the plan." />}
                  </div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
