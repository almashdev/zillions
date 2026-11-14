import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { LinkList } from "@/features/seo/PriceTable";
import { call } from "@/server/db";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { money, shippingFacts, speedDays } from "@/lib/seo-pages";

export const metadata = staticMeta("/shipping");

export default async function ShippingHub() {
  const [{ tax }, places] = await Promise.all([siteData(), call<Array<{ slug: string; name: string; has_carrier: boolean; has_facts: boolean }>>("seo_places")]);
  const ship = shippingFacts();
  const trail = [["Home", "/"], ["Shipping"]] as const;
  return (
    <StorefrontLayout>
      <JsonLd path="/shipping" trail={trail} />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Crumbs trail={trail} />
        <h1 className="font-display text-5xl tracking-widest mb-4">Shipping across Canada</h1>
        <p className="font-body text-lg mb-6">Zillions ships custom merch to every province and territory. Shipping is <strong>{money(ship.flat)} flat</strong> per order and <strong>free on orders of {money(ship.freeFrom)} or more</strong>.</p>
        <h2 className="text-3xl mb-3">Production time</h2>
        <ul className="font-body list-disc pl-5 mb-8">{speedDays().map((s) => <li key={s.tier}>{s.label}: {s.days[0]} to {s.days[1]} business days in production, before shipping.</li>)}</ul>
        <h2 className="text-3xl mb-3">Sales tax by province</h2>
        <div role="region" aria-label="Shipping rates" tabIndex={0} className="overflow-x-auto border border-brand-grey-dark mb-4">
          <table className="w-full font-body text-sm">
            <caption className="sr-only">Sales tax charged by ship-to province</caption>
            <thead><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">Province or territory</th><th scope="col" className="p-3 text-right">Tax charged</th></tr></thead>
            <tbody>{tax.filter((t) => t.ships).map((t) => <tr key={t.province} className="border-t border-brand-grey-dark"><th scope="row" className="p-3 text-left font-normal">{t.name}</th><td className="p-3 text-right">{t.rate_bps / 100}%</td></tr>)}</tbody>
          </table>
        </div>
        <p className="font-body text-sm text-brand-black/80">Tax is worked out at checkout from the province you ship to.</p>
        <LinkList title="Shipping by city" links={places.filter((p) => p.has_carrier && p.has_facts).map((p) => ({ href: `/shipping/${p.slug}`, label: `Shipping to ${p.name}` }))} />
      </div>
    </StorefrontLayout>
  );
}
