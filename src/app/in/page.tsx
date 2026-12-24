import { HubPage } from "@/features/seo/HubPage";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { money, shippingFacts, speedDays } from "@/lib/seo-pages";
import { placeIndex, SELLS_TO, shipsTo } from "@/lib/seo/places";

export const metadata = staticMeta("/in");
export default async function InHub() {
  const { tax } = await siteData();
  const idx = placeIndex(); const ship = shippingFacts(); const std = speedDays()[1]!.days;
  const rate = new Map(tax.map((t) => [t.province, t.rate_bps]));
  const us = [...idx.countries.filter((c) => c.cc === "US"), ...idx.regions.filter((r) => r.cc === "US")];
  const on = idx.core.filter((p) => p.kind === "city" && p.regionCode === "ON").sort((a, b) => a.name.localeCompare(b.name));
  return <HubPage path="/in" h1="Custom merch by place" trail={[["Home", "/"], ["Places"]]}
    intro={`The price is the same everywhere in Canada. Shipping is ${money(ship.flat)} flat and free from ${money(ship.freeFrom)}, and an order arrives in ${std[0]} to ${std[1]} business days at standard speed. Pick your province or city for prices with your sales tax.`}
    groups={[
      { title: "Provinces and territories", cards: idx.regions.filter((r) => r.cc === "CA").map((r) => ({ href: `/in/${r.slug}`, title: r.name, figure: rate.has(r.regionCode) ? `${rate.get(r.regionCode)! / 100}% sales tax` : undefined })) },
      { title: "Cities and towns in Ontario", fold: true, links: on.map((p) => ({ href: `/in/${p.slug}`, label: p.name })) },
      { title: "United States", intro: "Our online checkout takes Canadian addresses only today. For an order to the United States, send a quote request.", fold: true, links: us.map((r) => ({ href: `/in/${r.slug}`, label: r.name })) },
      { title: "Other countries", intro: "These pages show the prices. We do not ship there yet; shipping is coming soon.", fold: true, links: idx.countries.filter((c) => !shipsTo(c) && !SELLS_TO.has(c.cc)).map((c) => ({ href: `/in/${c.slug}`, label: c.name })) }
    ]} />;
}
