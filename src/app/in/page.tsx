import { HubPage } from "@/features/seo/FamilyPage";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { placeIndex } from "@/lib/seo/places";

export const metadata = staticMeta("/in");
export default async function InHub() {
  await siteData();
  const idx = placeIndex();
  return <HubPage path="/in" h1="Custom merch by place" trail={[["Home", "/"], ["Places"]]}
    intro="Zillions ships custom apparel across Canada today, and is adding more countries. Pick a province or country to see shipping, prices and every decoration option for that place."
    groups={[{ title: "Canada", links: idx.regions.filter((r) => r.cc === "CA").map((r) => ({ href: `/in/${r.slug}`, label: `Custom merch in ${r.name}` })) }, { title: "Countries", links: idx.countries.map((c) => ({ href: `/in/${c.slug}`, label: `Custom merch in ${c.name}` })) }]} />;
}
