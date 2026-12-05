import { HubPage } from "@/features/seo/FamilyPage";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { BRANDS } from "@/lib/seo/families";

export const metadata = staticMeta("/brands");
export default async function Brands() {
  await siteData();
  return <HubPage path="/brands" h1="Custom apparel by brand" trail={[["Home", "/"], ["Brands"]]}
    intro={`Pick the blank you want decorated. Each of the ${BRANDS.length} brands has its own page with the products it makes, which decoration methods suit its fabric and what each costs. Brand names describe the blank you ask for; Zillions is not affiliated with these brands.`}
    groups={[{ title: "All brands", links: BRANDS.map((b) => ({ href: `/brands/${b.slug}`, label: `Custom ${b.name} apparel` })) }]} />;
}
