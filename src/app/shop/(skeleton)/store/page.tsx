import { Card, Kv, PageHead } from "@/features/staff/kit";
import { cad } from "@/features/orders/OrderSummary";
import { NotMember } from "@/features/shop/NotMember";
import { StoreForm, type StoreValues } from "@/features/shop/StoreForm";
import { DomainStop } from "@/features/shop/DomainStop";
import { shopDomainSubscribeAction } from "@/server/shop-actions";
import { STATUS_LABEL } from "@/features/orders/OrderSummary";
import { call } from "@/server/db";
import { currentShop } from "@/server/fulfilment";
import { env } from "@/server/env";
import { dayClock } from "@/lib/clock";

export const metadata = { title: "Your store" };
export const dynamic = "force-dynamic";
type Store = StoreValues & { id: string; origin: string; free_origin: string; domain_status: string; domain_token: string | null; cname_target: string; platform_fee_pct: number; is_active: boolean;
  domain_live: boolean; domain_sub_status: string | null; domain_period_end: string | null; domain_grace_until: string | null; domain_price_cents: number; domain_grace_days: number };
interface StoreRead { store: Store | null; defaults: { markup_pct: number; markup_max_pct: number; platform_fee_pct: number }; orders: Array<{ number: string; status: string; customer_name: string; email: string; total_cents: number; created_at: string }>; customers: number }
const DOMAIN: Record<string, string> = { none: "", pending: "Waiting for your DNS records", verified: "Records found", failed: "Not found yet: check the records below" };
const PLAN: Record<string, string> = { active: "On, paid monthly", included: "On, included by Zillions", canceling: "Stopped: on until the end of the paid month", past_due: "Payment failed: update your card", ended: "Off: your store is at its free address" };
const BACK: Record<string, [boolean, string]> = { paid: [true, "Thanks. Your own domain switches on as soon as the payment is confirmed, usually within a minute."], cancelled: [false, "No payment was taken. Your store stays at its free address."], unavailable: [false, "Card payments are not open yet. Try again soon, or write to us."] };

// The shop's own branded store: its name, colours, logo and prices (our price plus its markup), at a subdomain or its
// own domain. Orders placed there come to this shop; Zillions keeps the platform fee and the blanks cost.
export default async function ShopStore({ searchParams }: { searchParams: Promise<{ domain?: string; why?: string }> }) {
  const q = await searchParams;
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
                {q.domain && (BACK[q.domain] || q.domain === "refused") && <p role={BACK[q.domain]?.[0] ? "status" : "alert"} className="font-body text-sm mb-3">{q.domain === "refused" ? (q.why ?? "That did not work. Try again.") : BACK[q.domain][1]}</p>}
                <Kv rows={[["Domain", s.custom_domain], ["DNS", DOMAIN[s.domain_status] ?? s.domain_status], ["Plan", s.domain_sub_status ? PLAN[s.domain_sub_status] ?? s.domain_sub_status : `Not started (${cad(s.domain_price_cents)} a month)`],
                  ...(s.domain_sub_status === "canceling" && s.domain_period_end ? [["On until", dayClock(s.domain_period_end)] as [string, string]] : []),
                  ...(s.domain_sub_status === "past_due" && s.domain_grace_until ? [["Switches off on", dayClock(s.domain_grace_until)] as [string, string]] : [])]} />
                <p className="font-body text-sm mt-3">Your free address {s.free_origin.replace("https://", "")} always works. Your own domain is {cad(s.domain_price_cents)} a month, billed by card, and you can stop it at any time: it stays on to the end of the month you paid for. If a payment fails, it stays on for {s.domain_grace_days} days while you update your card.</p>
                {s.domain_status !== "verified" && <>
                  <p className="font-body text-sm mt-3">First, at the company that holds your domain, add this record, then wait. We check every few minutes and email you when we see it. You pay only once it works:</p>
                  <div role="region" aria-label="DNS records" tabIndex={0} className="overflow-x-auto mt-2"><table className="w-full font-body text-sm"><caption className="sr-only">DNS records to add</caption>
                    <thead><tr className="text-left"><th scope="col">Type</th><th scope="col">Name</th><th scope="col">Value</th></tr></thead>
                    <tbody><tr><td>CNAME</td><td>{s.custom_domain}</td><td className="break-all">{s.cname_target}</td></tr>
                      <tr><td>TXT (if your domain cannot take a CNAME)</td><td>_zillions-verify.{s.custom_domain}</td><td className="break-all">{s.domain_token}</td></tr></tbody></table></div>
                </>}
                {owner && s.domain_status === "verified" && (!s.domain_sub_status || s.domain_sub_status === "ended") && (
                  <form action={shopDomainSubscribeAction} className="mt-4"><button data-bm="sm" className="h-11 px-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs">Switch on my domain</button><span className="font-body text-sm ml-3">{cad(s.domain_price_cents)} a month, on a secure card page</span></form>
                )}
                {owner && (s.domain_sub_status === "active" || s.domain_sub_status === "past_due") && <div className="mt-4"><DomainStop /></div>}
              </Card>
            )}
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
