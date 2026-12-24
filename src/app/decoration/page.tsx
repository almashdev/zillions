import { HubPage } from "@/features/seo/HubPage";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { METHODS, viaFor } from "@/lib/seo/families";
import { money, priceAt, productBySlug } from "@/lib/seo-pages";

export const metadata = staticMeta("/decoration");
export default async function Decoration() {
  await siteData();
  const tee = productBySlug("t-shirts")!;
  return <HubPage path="/decoration" h1="Every decoration method, by every name" trail={[["Home", "/"], ["Decoration"]]}
    intro="One process often goes by several names. Find yours here, with what it costs, how it wears and the garments it suits."
    groups={[{ title: "The methods", cards: METHODS.map((m) => ({ href: `/decoration/${m.slug}`, title: m.name, figure: m.priced ? `${money(priceAt(tee.type, viaFor(m, tee)!, 50).perPieceAllIn)} a T-shirt at 50 pieces, all in` : "Quote on request", text: `Also called ${m.synonyms.slice(0, 3).join(", ")}. Best for ${m.best[0]!.charAt(0).toLowerCase()}${m.best[0]!.slice(1)}.` })) }]}>
    <p><a href="/tools/method-picker" className="inline-flex min-h-12 items-center px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark">Pick a method in three questions</a></p>
  </HubPage>;
}
