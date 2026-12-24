import { HubPage } from "@/features/seo/HubPage";
import { MethodChart } from "@/features/tools/MethodChart";
import { PriceCalc } from "@/features/tools/PriceCalc";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { METHOD_SLUG } from "@/lib/site-seo";
import { costSlug, METHOD_LABEL, money, priceAt, PRODUCT_TYPES } from "@/lib/seo-pages";

export const metadata = staticMeta("/cost");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export default async function CostHub() {
  await siteData();
  return <HubPage path="/cost" h1="Custom merch price guides" trail={[["Home", "/"], ["Price guides"]]}
    intro="What custom merch costs by product, method and quantity, from the same pricing our checkout uses. Prices are in Canadian dollars before tax."
    groups={PRODUCT_TYPES.map((p) => ({ title: `Custom ${p.plural}`, cards: p.methods.map((m) => ({ href: `/cost/${costSlug(p)}/${METHOD_SLUG[m]}/50`, title: cap(METHOD_LABEL[m]!), figure: `${money(priceAt(p.type, m, 50).perPieceAllIn)} a piece at 50`, text: `${money(priceAt(p.type, m, 12).perPieceAllIn)} at 12 and ${money(priceAt(p.type, m, 250).perPieceAllIn)} at 250, setup included.` })) }))}>
    <PriceCalc pickProduct heading="Price for your order" />
    <h2 className="text-3xl mt-10 mb-4">A T-shirt, by quantity and method</h2><MethodChart />
  </HubPage>;
}
