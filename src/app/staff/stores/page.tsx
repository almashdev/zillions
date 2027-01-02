import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { Badge, PageHead } from "@/features/staff/kit";
import { needStaff, read } from "@/features/staff/need";
import { Listed } from "@almash/kit/list/listed";
import { cad } from "@/features/orders/OrderSummary";
import { planState, type PlanStore } from "@/features/shop/plan-words";
import { call } from "@/server/db";

export const metadata = { title: "Shop stores" };
interface Store extends Pick<PlanStore, "old_plan" | "plans"> { id: string; slug: string; name: string; origin: string; shop_name: string | null; print_shop_id: string | null; platform_fee_pct: number; markup_pct: number; is_active: boolean; custom_domain: string | null; domain_status: string; domain_live: boolean; domain_sub_status: string | null; orders: number; sales_cents: number }

// The branded stores print shops run on the platform, newest first: their fee, markup, domain and sales. Admin sets
// the fee, switches a store off, marks a domain verified by hand, includes Pro at no charge, and sets the price of Pro (0110).

export default async function Stores() {
  const staff = await needStaff();
  const rows = (await read<Store[]>(staff, "staff_read", "stores"))!;
  const admin = staff.role === "admin", price = (await call<{ domain_price_cents: number }>("setting", "white_label")).domain_price_cents;
  const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white w-24";
  return (
    <>
      <PageHead title="Shop stores" purpose="Each print shop's own store. We keep the platform fee and the blanks cost." />
      <section aria-labelledby="pro-h" className="mb-6 bg-white border border-brand-grey-dark p-4 font-body text-sm" data-testid="pro-price">
        <h2 id="pro-h" className="font-display text-2xl tracking-widest mb-1">Pro plan</h2>
        <p className="mb-3">Pro opens a store on the shop&apos;s own web address, for {cad(price)} a month. A new price is for shops that choose Pro from then on: a plan that runs keeps its price.</p>
        {admin && <Act action="shop_plan_price" label="Save the price" tone="plain" done="Saved."><label className="flex items-center gap-2">Price a month, in dollars<input name="price" inputMode="decimal" required defaultValue={(price / 100).toFixed(2)} className={input} /></label></Act>}
      </section>
      <Listed id="stores" order="newest"><div role="region" aria-label="Stores" tabIndex={0} className="overflow-x-auto bg-white border border-brand-grey-dark">
        <table className="w-full font-body text-sm" data-testid="stores">
          <caption className="sr-only">Stores, newest first</caption>
          <thead><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">Store</th><th scope="col" className="p-3">Shop</th><th scope="col" className="p-3">Domain and plan</th><th scope="col" className="p-3 text-right">Sales</th><th scope="col" className="p-3">Fee and markup</th></tr></thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} className="p-6 text-center">No store yet. A print shop opens one from its portal.</td></tr>}
            {rows.map((s) => (
              <tr key={s.id} className="border-t border-brand-grey-dark align-top">
                <th data-l="Store" scope="row" className="p-3 text-left"><a href={s.origin} className="underline" target="_blank" rel="noopener">{s.name}</a>{!s.is_active && <span className="block text-brand-red">Off</span>}</th>
                <td data-l="Shop" className="p-3">{s.print_shop_id ? <Link href={`/staff/print-shops/${s.print_shop_id}`} className="underline">{s.shop_name}</Link> : "None"}</td>
                <td data-l="Domain and plan" className="p-3">{s.custom_domain ? <>{s.custom_domain} <Badge s={s.domain_status} /><span className="block">{s.domain_live ? "Served" : "Not served"}</span></> : "Free address only"}<span className="block font-semibold">{planState(s)}</span></td>
                <td data-l="Sales" className="p-3 text-right">{s.orders} {s.orders === 1 ? "order" : "orders"}, {cad(s.sales_cents)}</td>
                <td data-l="Fee and markup" className="p-3">{s.platform_fee_pct}% fee, {s.markup_pct}% markup
                  {admin && <div className="mt-2 flex flex-col gap-2">
                    <Act action="store_set" label="Set fee" tone="plain" fields={{ id: s.id }} done="Saved." ask="The shop is emailed now. Change this fee?"><input name="platform_fee_pct" aria-label={`Platform fee for ${s.name}`} defaultValue={String(s.platform_fee_pct)} className={input} /><label>From (a higher fee needs notice)<br /><input type="date" name="starts_on" aria-label={`The fee for ${s.name} starts on`} className={`${input} w-40`} /></label></Act>
                    <Act action="store_set" label={s.is_active ? "Switch off" : "Switch on"} tone="plain" fields={{ id: s.id, is_active: String(!s.is_active) }} done="Saved." />
                    {s.custom_domain && s.domain_status !== "verified" && <Act action="store_set" label="Mark domain verified" tone="plain" fields={{ id: s.id, verify_domain: "true" }} done="Verified." />}
                    {!s.old_plan && s.plans.subscription?.source !== "granted" && <Act action="store_set" label="Include Pro free" tone="plain" fields={{ id: s.id, include_domain: "true" }} done="Included." ask={s.plans.subscription ? "This shop pays for Pro. Its paid plan ends now and nothing more is charged. Include Pro free?" : undefined} />}
                    {s.plans.subscription?.source === "granted" && <Act action="store_set" label="Stop including Pro" tone="plain" fields={{ id: s.id, include_domain: "false" }} done="The store is on Free now." ask="The store goes back to its free address now. Stop including Pro?" />}
                  </div>}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div></Listed>
    </>
  );
}
