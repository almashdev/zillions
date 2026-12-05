import { HubPage } from "@/features/seo/FamilyPage";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { LOCATION_PAIRS, METHOD_PAIRS, comparePath } from "@/lib/seo/families";

export const metadata = staticMeta("/compare");
export default async function Compare() {
  await siteData();
  return <HubPage path="/compare" h1="Compare decoration methods and placements" trail={[["Home", "/"], ["Compare"]]}
    intro="Screen printing or DTG? Left chest or center chest? Each comparison lays the two side by side on feel, durability, size, setup and the price for 50 pieces."
    groups={[{ title: "Methods compared", links: METHOD_PAIRS.map(([a, b]) => ({ href: comparePath(a, b), label: `${a.name} vs ${b.name}` })) }, { title: "Placements compared", links: LOCATION_PAIRS.map(([a, b]) => ({ href: comparePath(a, b), label: `${a.name} vs ${b.name.toLowerCase()}` })) }]} />;
}
