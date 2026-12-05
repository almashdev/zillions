import { HubPage } from "@/features/seo/FamilyPage";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { USE_CASES } from "@/lib/seo/usecases";

export const metadata = staticMeta("/for");
export default async function ForHub() {
  await siteData();
  return <HubPage path="/for" h1="Custom merch by use case" trail={[["Home", "/"], ["Use cases"]]}
    intro="Team uniforms, events, fundraisers, school spirit, bachelor parties and more. Each use case says what to order, how many, which decoration to pick and where to put the design."
    groups={[{ title: "Use cases", links: USE_CASES.map((u) => ({ href: `/for/${u.slug}`, label: `Custom merch for ${u.audience}` })) }]} />;
}
