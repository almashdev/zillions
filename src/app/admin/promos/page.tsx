import Link from "next/link";
import "@almash/kit/greetings/greetings.css";
import { Greetings, type GreetingView } from "@/features/greetings/Greetings";
import { Act } from "@/features/staff/Act";
import { Card, PageHead } from "@/features/staff/kit";
import { NewProducts } from "@/features/promos/NewProducts";
import { NEWS_PURPOSE, type ProductNews } from "@/lib/product-news";
import { needStaff, read } from "@/features/staff/need";
import { Listed } from "@almash/kit/list/listed";
import { GREETING_PURPOSE, PROMO_PURPOSE, PROMO_STATE, promoDetail, type PromoRow } from "@/lib/promo";

export const metadata = { title: "Promos" };
export const dynamic = "force-dynamic";
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

// Discounts for holidays and events, planned ahead (0133): each starts and ends by itself.
const VIEWS = [["", "Promos"], ["greetings", "Holiday greetings"], ["new", "New products"]] as const;
export default async function AdminPromos({ searchParams }: { searchParams: Promise<{ view?: string; p?: string | string[]; intro?: string }> }) {
  const staff = await needStaff(), q = await searchParams, view = VIEWS.find(([k]) => k === q.view)?.[0] ?? "";
  const tabs = (
    <nav aria-label="Promos" className="flex flex-wrap gap-2 mb-6 font-subheading text-xs uppercase tracking-widest">
      {VIEWS.map(([k, t]) => <Link key={k} href={k ? `/admin/promos?view=${k}` : "/admin/promos"} aria-current={k === view ? "page" : undefined} className={`px-3 py-2 border ${k === view ? "bg-brand-black text-white border-brand-black" : "bg-white border-brand-grey-dark hover:border-brand-red"}`}>{t}</Link>)}
    </nav>
  );
  if (view === "new") {
    const d = await read<ProductNews>(staff, "admin_read", "product_news");
    if (!d) return <p className="font-body">New products are for administrators.</p>;
    return <><PageHead title="Promos" kicker="Admin" purpose={NEWS_PURPOSE} />{tabs}<NewProducts data={d} chosen={[q.p ?? []].flat()} intro={(q.intro ?? "").trim().slice(0, 400)} /></>;
  }
  if (view) {
    const d = await read<GreetingView>(staff, "admin_read", "greetings");
    if (!d) return <p className="font-body">Holiday greetings are for administrators.</p>;
    return <><PageHead title="Promos" kicker="Admin" purpose={GREETING_PURPOSE} />{tabs}<Greetings data={d} /></>;
  }
  const rows = await read<PromoRow[]>(staff, "admin_read", "promos");
  if (!rows) return <p className="font-body">Promos are for administrators.</p>;
  return (
    <>
      <PageHead title="Promos" kicker="Admin" purpose={PROMO_PURPOSE} />
      {tabs}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card title="Plan a promo">
          <Act action="promo_save" label="Plan the promo" done="Planned.">
            <label className="font-body text-sm basis-full">What the site says<br /><input name="headline" required minLength={4} maxLength={60} placeholder="Boxing Week" className={`${input} w-full`} /></label>
            <label className="font-body text-sm">Code<br /><input name="code" required maxLength={16} placeholder="BOXING15" autoCapitalize="characters" autoComplete="off" className={`${input} w-40`} /></label>
            <label className="font-body text-sm">Percent off (5 to 25)<br /><input name="percent" inputMode="numeric" required className={`${input} w-24`} /></label>
            <label className="font-body text-sm">First day<br /><input name="starts_on" type="date" required className={input} /></label>
            <label className="font-body text-sm">Last day<br /><input name="ends_on" type="date" required className={input} /></label>
            <label className="font-body text-sm">Smallest order ($, optional)<br /><input name="min_order" inputMode="decimal" className={`${input} w-32`} /></label>
          </Act>
        </Card>
        <Card title="Planned, running and ended">
          {rows.length === 0 ? <p className="font-body text-sm">No promo yet.</p> : (
            <Listed id="promos" by={rows.map((p) => ({ Name: p.headline, Status: PROMO_STATE[p.state] }))}><ul className="flex flex-col gap-4">{rows.map((p) => (
              <li key={p.id} className="border-t border-brand-grey-dark pt-3 first:border-t-0 first:pt-0 font-body text-sm flex flex-col gap-2">
                <p><strong>{p.headline}, {p.percent}% off</strong> ({PROMO_STATE[p.state]})<br />{promoDetail(p)}</p>
                {p.state !== "ended" && <Act action="promo_save" label="End it now" tone="plain" fields={{ what: "end", id: p.id }} done="Ended." ask={`End ${p.code} now?`} />}
              </li>))}</ul></Listed>
          )}
        </Card>
      </div>
    </>
  );
}
