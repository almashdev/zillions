import { HubPage } from "@/features/seo/HubPage";
import { BrandFinder } from "@/features/seo/BrandFinder";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { BRANDS, brandProducts } from "@/lib/seo/families";
import { PRODUCT_TYPES } from "@/lib/seo-pages";

export const metadata = staticMeta("/brands");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
// the wholesale blanks most decorators stock, one for each kind of garment
const BLANKS = ["gildan", "atc", "bella-plus-canvas", "champion", "port-authority", "new-era"];
export default async function Brands() {
  await siteData();
  const blanks = BLANKS.map((s) => BRANDS.find((b) => b.slug === s)).filter((b) => !!b);
  return <HubPage path="/brands" h1="Custom apparel by brand" trail={[["Home", "/"], ["Brands"]]}
    intro="Pick the brand you want decorated. Each page says what the brand makes, which methods suit its fabric and what the decoration costs. Brand names only describe the garment you ask for: Zillions is not affiliated with these brands."
    groups={[{ title: "Start with a common blank", cards: blanks.map((b) => ({ href: `/brands/${b.slug}`, title: b.name, figure: cap(brandProducts(b).slice(0, 3).map((p) => p.plural).join(", ")), text: `${b.name} ${b.note}.`, art: { product: brandProducts(b)[0]!.type } })) },
      { title: "By garment", links: PRODUCT_TYPES.map((p) => ({ href: `/custom/${p.slug}`, label: `Custom ${p.plural}` })) }]}
    after={<BrandFinder brands={BRANDS.map((b) => [b.slug, b.name] as [string, string]).sort((a, b) => a[1].localeCompare(b[1]))} />} />;
}
