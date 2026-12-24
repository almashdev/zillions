import { HubPage } from "@/features/seo/HubPage";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { LOCATIONS, LOCATION_PAIRS, METHOD_PAIRS, comparePath, methodComparePage } from "@/lib/seo/families";
import { MethodChart } from "@/features/tools/MethodChart";

export const metadata = staticMeta("/compare");
export default async function Compare() {
  await siteData();
  const cards = METHOD_PAIRS.filter(([a, b]) => a.priced && b.priced); const rest = METHOD_PAIRS.filter(([a, b]) => !(a.priced && b.priced));
  return <HubPage path="/compare" h1="Compare methods and placements" trail={[["Home", "/"], ["Compare"]]}
    intro="Screen printing or DTG? Left chest or full back? Each comparison sets the two side by side on price, feel, life in the wash and setup."
    groups={[
      { title: "Methods with an online price", cards: cards.map(([a, b]) => ({ href: comparePath(a, b), title: `${a.name} vs ${b.name}`, text: methodComparePage(a, b).lead })) },
      { title: "Vinyl, heat press, sublimation and patches", links: rest.map(([a, b]) => ({ href: comparePath(a, b), label: `${a.name} vs ${b.name}` })) },
      ...LOCATIONS.map((l) => ({ title: `${l.name} vs other places`, fold: true, links: LOCATION_PAIRS.filter(([a]) => a === l).map(([a, b]) => ({ href: comparePath(a, b), label: `${a.name} vs ${b.name.toLowerCase()}` })) })).filter((g) => g.links.length)
    ]}><h2 className="text-3xl mb-4">What each method costs</h2><MethodChart /></HubPage>;
}
