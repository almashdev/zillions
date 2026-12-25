import { Card, Kv, PageHead } from "@/features/staff/kit";
import { cad } from "@/features/orders/OrderSummary";
import { NotMember } from "@/features/shop/NotMember";
import { StoreForm, type StoreValues } from "@/features/shop/StoreForm";
import { PlanPanel } from "@/features/shop/PlanPanel";
import { shopPlan, type PlanStore } from "@/features/shop/plan-words";
import { planAdapter } from "@/server/plans";
import { STATUS_LABEL } from "@/features/orders/OrderSummary";
import { call } from "@/server/db";
import { currentShop } from "@/server/fulfilment";
import { env } from "@/server/env";
import { dayClock } from "@/lib/clock";

export const metadata = { title: "Your store" };
export const dynamic = "force-dynamic";
type Store = StoreValues & Omit<PlanStore, "custom_domain"> & { id: string; origin: string; free_origin: string; domain_token: string | null; cname_target: string; platform_fee_pct: number;
  domain_live: boolean; domain_sub_status: string | null; domain_period_end: string | null; domain_grace_until: string | null; domain_grace_days: number };
interface StoreRead { store: Store | null; defaults: { markup_pct: number; markup_max_pct: number; platform_fee_pct: number }; orders: Array<{ number: string; status: string; customer_name: string; email: string; total_cents: number; created_at: string }>; customers: number }
const DOMAIN: Record<string, string> = { none: "", pending: "Waiting for your DNS records", verified: "Records found", failed: "Not found yet: check the records below" };
const PLAN: Record<string, string> = { active: "On, paid monthly", canceling: "Stopped: on until the end of the paid month", past_due: "Payment failed" };

// The shop's own branded store: its name, colours, logo and prices (our price plus its markup), at a subdomain or its
// own domain. Orders placed there come to this shop; Zillions keeps the platform fee and the blanks cost.
export default async function ShopStore() {
  const { me, home } = await currentShop();
  if (!home) return <NotMember email={me?.email ?? ""} />;
  const r = await call<StoreRead>("shop_store", me!.id);
  const s = r.store;
  const owner = home.shop.role === "owner";
  return (
    <>
      <PageHead title="Your store" purpose={`Your own branded store with our catalogue, editor, checkout and proofs. Your customers see only your name. You set your prices above ours; we keep a ${s?.platform_fee_pct ?? r.defaults.platform_fee_pct}% platform fee and the blanks cost, and pay you the rest per job.`} />
      {home.shop.status !== "active" && home.shop.status !== "paused" ? <p className="font-body">Your store opens once your shop is active.</p> : (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-2 flex flex-col gap-6">
            <Card title={s ? s.name ?? "Store" : "Open your store"} tone={s ? undefined : "next"}>
              {s && <p className="font-body mb-4">Your store is at <a className="underline font-semibold" href={s.origin} target="_blank" rel="noopener">{s.origin.replace("https://", "")}</a>{s.is_active ? "" : " (switched off: write to us)"}.</p>}
              {owner ? <StoreForm v={s ?? { contact_email: home.shop.email, name: home.shop.name }} isNew={!s} defaultMarkup={r.defaults.markup_pct} maxMarkup={r.defaults.markup_max_pct} root={env.rootDomain} /> : <p className="font-body">Only the shop owner changes the store.</p>}
            </Card>
            {s?.custom_domain && (
              <Card title="Your own domain" tone={s.domain_live ? undefined : "next"}>
                <Kv rows={[["Domain", s.custom_domain], ["DNS", DOMAIN[s.domain_status] ?? s.domain_status], ["Opens your store", s.domain_live ? "Yes" : "Not yet"],
                  ...(s.old_plan ? [["Plan", PLAN[s.domain_sub_status ?? ""] ?? s.domain_sub_status ?? ""] as [string, string]] : []),
                  ...(s.old_plan && s.domain_sub_status === "canceling" && s.domain_period_end ? [["On until", dayClock(s.domain_period_end)] as [string, string]] : []),
                  ...(s.old_plan && s.domain_sub_status === "past_due" && s.domain_grace_until ? [["Switches off on", dayClock(s.domain_grace_until)] as [string, string]] : [])]} />
                <p className="font-body text-sm mt-3">Your free address {s.free_origin.replace("https://", "")} always works. Your own domain comes with the Pro plan below.</p>
                {s.domain_status !== "verified" && <>
                  <p className="font-body text-sm mt-3">First, at the company that holds your domain, add this record, then wait. We check every few minutes and email you when we see it. You pay only once it works:</p>
                  <div role="region" aria-label="DNS records" tabIndex={0} className="overflow-x-auto mt-2"><table className="w-full font-body text-sm"><caption className="sr-only">DNS records to add</caption>
                    <thead><tr className="text-left"><th scope="col">Type</th><th scope="col">Name</th><th scope="col">Value</th></tr></thead>
                    <tbody><tr><td data-l="Type">CNAME</td><td data-l="Name" className="break-all">{s.custom_domain}</td><td data-l="Value" className="break-all">{s.cname_target}</td></tr>
                      <tr><td data-l="Type">TXT (if your domain cannot take a CNAME)</td><td data-l="Name" className="break-all">_zillions-verify.{s.custom_domain}</td><td data-l="Value" className="break-all">{s.domain_token}</td></tr></tbody></table></div>
                </>}
              </Card>
            )}
            {s && <Card title="Your plan">
              {owner ? <PlanPanel plan={shopPlan(s, planAdapter() !== null)} oldPlan={s.old_plan ? (s.domain_sub_status === "canceling" ? "stopped" : "running") : null} />
                : <p className="font-body text-sm">{s.old_plan || s.plans.current === "pro" ? "This store is on Pro." : "This store is on Free."} Only the shop owner changes the plan.</p>}
              <p className="font-body text-sm mt-4">You can stop Pro at any time: it stays on to the end of the month you paid for. If a payment fails, it stays on for {s.domain_grace_days} days while you pay with another card.</p>
            </Card>}
          </div>
          <aside className="flex flex-col gap-6">
            <Card title="Your customers"><p className="font-body text-sm mb-2">{r.customers} customer{r.customers === 1 ? "" : "s"}, {r.orders.length} order{r.orders.length === 1 ? "" : "s"}.</p>
              <ul className="font-body text-sm flex flex-col gap-2" data-testid="store-orders">{r.orders.map((o) => <li key={o.number} className="border-t border-brand-grey-dark pt-2"><strong>{o.number}</strong> {STATUS_LABEL[o.status] ?? o.status}, {cad(o.total_cents)}<br />{o.customer_name}, {o.email}<br /><span className="text-brand-black/70">{dayClock(o.created_at)}</span></li>)}</ul>
            </Card>
          </aside>
        </div>
      )}
    </>
  );
}
