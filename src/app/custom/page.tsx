import type { Metadata } from "next";
import { HubPage } from "@/features/seo/HubPage";
import { siteData } from "@/server/settings";
import { dynamicMeta } from "@/lib/pages";
import { fromPrice, METHOD_LABEL, money, PRODUCT_TYPES } from "@/lib/seo-pages";

export const metadata: Metadata = dynamicMeta({ path: "/custom", title: "Custom Merch by Product", description: "Custom T-shirts, hoodies, crewnecks, polos, jackets, hats and tote bags from Zillions, each with its decoration methods and prices at 12, 50 and 100 pieces." });

export default async function CustomHub() {
  await siteData();
  return <HubPage path="/custom" h1="Custom merch by product" trail={[["Home", "/"], ["Custom merch"]]}
    intro="Pick a product to see its price at your quantity, the ways to decorate it and how long it takes."
    groups={[{ title: "Products", cards: PRODUCT_TYPES.map((p) => { const f = fromPrice(p, 50); return { href: `/custom/${p.slug}`, title: `Custom ${p.plural}`, figure: `From ${money(f.perPiece)} a piece at 50`, text: `With ${p.methods.map((m) => METHOD_LABEL[m]).join(", ")}.`, art: { product: p.type } }; }) }]} />;
}
