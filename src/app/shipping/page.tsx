import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { OfferBand } from "@/features/seo/OfferBand";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { linkSection } from "@/features/seo/viz";
import { VizBoard } from "@almash/kit/seo-viz";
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
        <h1 className="font-display text-4xl sm:text-5xl tracking-wide mb-4">Shipping across Canada</h1>
        <p className="font-body text-lg mb-6">Zillions ships custom merch to every province and territory. Shipping is <strong>{money(ship.flat)} flat</strong> per order and <strong>free on orders of {money(ship.freeFrom)} or more</strong>. Printing starts once you approve the proof, so a quick answer keeps the date.</p>
        <VizBoard sections={[
          { id: "time", heading: "Delivery time", icon: "clock", paras: speedDays().map((s) => `${s.label}: ${s.days[0]} to ${s.days[1]} business days from the order to your door.`),
            stats: [{ value: money(ship.flat), unit: "flat", label: `Free from ${money(ship.freeFrom)}`, key: true, icon: "truck" }, ...speedDays().map((s) => ({ value: `${s.days[0]} to ${s.days[1]}`, unit: "days", label: `${s.label} delivery`, key: true, icon: "clock" }))] },
          (() => { const rows = tax.filter((t) => t.ships); return { id: "tax", heading: "Sales tax by province", icon: "receipt", paras: ["Tax is worked out at checkout from the province you ship to."],
            chart: { caption: "Sales tax charged by ship-to province", bars: [...rows].sort((a, b) => b.rate_bps - a.rate_bps).map((t) => ({ label: t.name, value: t.rate_bps, text: `${t.rate_bps / 100}%` })) },
            table: { head: ["Province or territory", "Tax charged"], rows: rows.map((t) => [t.name, `${t.rate_bps / 100}%`]) } }; })(),
          ...(places.some((p) => p.has_carrier && p.has_facts) ? [linkSection("cities", "Shipping by city", places.filter((p) => p.has_carrier && p.has_facts).map((p) => ({ href: `/shipping/${p.slug}`, label: `Shipping to ${p.name}` })))] : [])
        ]} />
        <OfferBand />
      </div>
    </StorefrontLayout>
  );
}
