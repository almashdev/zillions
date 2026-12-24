import { HubPage } from "@/features/seo/HubPage";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { USE_CASES } from "@/lib/seo/usecases";
import { ucPage } from "@/lib/seo/localized";

export const metadata = staticMeta("/for");
export default async function ForHub() {
  await siteData();
  return <HubPage path="/for" h1="Custom merch by use case" trail={[["Home", "/"], ["Use cases"]]}
    intro="Who is it for? Each guide says what to order, how many, which method to pick, where the design goes and what a piece costs."
    groups={[{ title: "Pick yours", cards: USE_CASES.map((u) => ({ href: `/for/${u.slug}`, title: u.name, figure: u.qty, text: u.plan, art: ucPage(u).art })) }]} />;
}
