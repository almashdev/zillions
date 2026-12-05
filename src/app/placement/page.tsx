import { HubPage } from "@/features/seo/FamilyPage";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { LOCATIONS } from "@/lib/seo/families";

export const metadata = staticMeta("/placement");
export default async function Placement() {
  await siteData();
  return <HubPage path="/placement" h1="Where to put your design" trail={[["Home", "/"], ["Placement"]]}
    intro="Left chest, center chest, full back, sleeve and more. Each placement page gives the usual size, where it sits on the garment, the methods that suit it and the cost."
    groups={[{ title: "Garment placements", links: LOCATIONS.filter((l) => !l.hat).map((l) => ({ href: `/placement/${l.slug}`, label: `${l.name} placement` })) }, { title: "Hat placements", links: LOCATIONS.filter((l) => l.hat).map((l) => ({ href: `/placement/${l.slug}`, label: `${l.name} placement` })) }]} />;
}
