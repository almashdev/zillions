import { HubPage } from "@/features/seo/HubPage";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { LOCATIONS } from "@/lib/seo/families";
import { productBySlug } from "@/lib/seo-pages";

export const metadata = staticMeta("/placement");
export default async function Placement() {
  await siteData();
  const card = (l: (typeof LOCATIONS)[number]) => ({ href: `/placement/${l.slug}`, title: l.name, figure: l.typical.replace(/\.$/, ""), text: l.where, art: { product: productBySlug(l.products[0]!)!.type, placement: l.slug } });
  return <HubPage path="/placement" h1="Where to put your design" trail={[["Home", "/"], ["Placement"]]}
    intro="Each place on the garment has a usual size. Pick one to see where it sits, which methods suit it and what it costs, or see them all drawn on one garment in the size guide."
    groups={[{ title: "On garments and bags", cards: LOCATIONS.filter((l) => !l.hat).map(card) }, { title: "On hats", cards: LOCATIONS.filter((l) => l.hat).map(card) }]}>
    <p><a href="/tools/size-guide" className="inline-flex min-h-12 items-center px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark">Open the size guide</a></p>
  </HubPage>;
}
