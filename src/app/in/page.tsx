import { HubPage } from "@/features/seo/HubPage";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { money, shippingFacts, speedDays } from "@/lib/seo-pages";
import { placeIndex, shipsTo } from "@/lib/seo/places";

export const metadata = staticMeta("/in");
export default async function InHub() {
  const { tax } = await siteData();
  const idx = placeIndex(); const ship = shippingFacts(); const std = speedDays()[1]!.days;
  const rate = new Map(tax.map((t) => [t.province, t.rate_bps]));
  const on = idx.core.filter((p) => p.kind === "city" && p.regionCode === "ON").sort((a, b) => a.name.localeCompare(b.name));
  return <HubPage path="/in" h1="Custom merch by place" trail={[["Home", "/"], ["Places"]]}
    intro={`The price is the same everywhere in Canada. Shipping is ${money(ship.flat)} flat and free from ${money(ship.freeFrom)}, and an order arrives in ${std[0]} to ${std[1]} business days at standard speed. Pick your province or city for prices with your sales tax.`}
    groups={[
      { title: "Provinces and territories", cards: idx.regions.filter((r) => r.cc === "CA").map((r) => ({ href: `/in/${r.slug}`, title: r.name, figure: rate.has(r.regionCode) ? `${rate.get(r.regionCode)! / 100}% sales tax` : undefined })) },
      { title: "Cities and towns in Ontario", fold: true, links: on.map((p) => ({ href: `/in/${p.slug}`, label: p.name })) },
      { title: "Other countries", intro: "We ship within Canada today. These pages show the prices, and shipping there is coming soon.", fold: true, links: idx.countries.filter((c) => !shipsTo(c)).map((c) => ({ href: `/in/${c.slug}`, label: c.name })) }
    ]} />;
}
