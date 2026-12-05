import { HubPage } from "@/features/seo/FamilyPage";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { METHODS } from "@/lib/seo/families";

export const metadata = staticMeta("/decoration");
export default async function Decoration() {
  await siteData();
  return <HubPage path="/decoration" h1="Every decoration method, by every name" trail={[["Home", "/"], ["Decoration"]]}
    intro="The same process often goes by several names. Find yours here: each method lists the other names it is sold under, what it costs, and which garments and fabrics suit it."
    groups={[{ title: "Methods and their other names", links: METHODS.map((m) => ({ href: `/decoration/${m.slug}`, label: `${m.name}, also called ${m.synonyms.slice(0, 3).join(", ")}` })) }]} />;
}
