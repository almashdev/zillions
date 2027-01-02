import Link from "next/link";
import { ArrowRight, Check } from "lucide-react";
import { BundleCard } from "@/features/home/BundleCard";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { PrintedGarment } from "@/features/garment/PrintedGarment";
import { OfferBand } from "@/features/seo/OfferBand";
import { JsonLd } from "@/features/seo/JsonLd";
import { bundleList } from "@/lib/bundles";
import { staticMeta } from "@/lib/pages";
import { getExpectedDeliveryRange } from "@/lib/pricing/engine";
import { BIG_SIZE_EXTRA, FREE_SHIPPING_THRESHOLD } from "@/lib/pricing/matrices";
import { money } from "@/lib/seo-pages";
import { siteData } from "@/server/settings";

export const metadata = staticMeta("/bundles");
const BUTTON = "inline-flex min-h-14 items-center justify-center gap-2 px-8 font-subheading font-semibold uppercase tracking-widest text-base transition-colors";

// Bundle prices are a setting (cents); src/lib/bundles.ts holds what is in each one and the price when the setting has none.
export default async function BundlesPage() {
  const data = await siteData().catch(() => null);
  const bundles = bundleList(data?.settings.bundles), days = (s: "standard" | "rush") => getExpectedDeliveryRange(s).join(" to ");
  const included = [
    "The garments, the printing and the stitching",
    "Screen and embroidery setup",
    "A proof to approve before anything is made",
    `Any mix of sizes in each product (2XL and larger add ${money(BIG_SIZE_EXTRA)} a piece)`,
    `Standard delivery in ${days("standard")} business days, or rush in ${days("rush")} for a little more`,
    ...(bundles.every((b) => b.price >= FREE_SHIPPING_THRESHOLD) ? ["Free shipping in Canada"] : []),
  ];
  return (
    <StorefrontLayout>
      <JsonLd path="/bundles" trail={[["Home", "/"], ["Bundles"]]} />
      <section className="bg-brand-black text-white border-t-4 border-brand-red overflow-hidden px-4 sm:px-6 lg:px-8">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] items-center gap-x-10">
          <div className="pt-10 lg:py-16">
            <p className="label-red !text-brand-red-on-dark mb-3">Bundles</p>
            <h1 className="font-display text-5xl sm:text-6xl xl:text-7xl tracking-wide leading-[0.95] text-balance"><span className="block">One order.</span> <span className="block">The whole team dressed.</span></h1>
            <p className="font-body text-lg text-white/80 mt-4 max-w-xl">Shirts, hoodies and hats with your logo, at one price that is set before you start.</p>
          </div>
          <div className="relative h-64 sm:h-80 lg:h-[26rem]" aria-hidden="true">
            <div className="zh-halftone" />
            <div className="zh-garment absolute aspect-square h-[88%] left-0 top-[12%]"><PrintedGarment type="t-shirt" colour="#CC0000" eager /></div>
            <div className="zh-garment absolute aspect-square h-[94%] right-0 top-[3%]"><PrintedGarment type="hoodie" colour="#1B2A4A" ink="#F2B632" eager /></div>
            <div className="zh-garment absolute aspect-square h-[56%] left-[34%] bottom-0"><PrintedGarment type="hat-snapback" colour="#FFFFFF" ink="#CC0000" stitched eager /></div>
          </div>
        </div>
      </section>

      <section className="px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
        <div className="max-w-7xl mx-auto">
          <h2 className="font-display text-4xl sm:text-5xl tracking-wide leading-none">Choose your bundle</h2>
          <p className="font-body text-lg text-brand-black/75 mt-3 mb-8 max-w-3xl">Prices are in Canadian dollars, before tax. The colours here are examples: you choose the garment colours and the styles with us.</p>
          <ul className="grid md:grid-cols-2 lg:grid-cols-3 gap-5 lg:gap-6">{bundles.map((b) => <li key={b.id}><BundleCard bundle={b} level={3} /></li>)}</ul>
        </div>
      </section>

      <section className="bg-brand-grey px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
        <div className="max-w-7xl mx-auto grid lg:grid-cols-2 gap-8">
          <h2 className="font-display text-4xl sm:text-5xl tracking-wide leading-none">In every bundle</h2>
          <ul className="space-y-3">{included.map((i) => <li key={i} className="flex gap-3 font-body text-lg"><Check className="w-5 h-5 mt-1 shrink-0 text-brand-red" aria-hidden="true" />{i}</li>)}</ul>
        </div>
      </section>

      <section className="bg-brand-red text-white px-4 sm:px-6 lg:px-8 py-14 lg:py-20">
        <div className="max-w-7xl mx-auto flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div><h2 className="font-display text-4xl sm:text-5xl tracking-wide leading-none">Need another mix?</h2><p className="font-body text-lg mt-3 max-w-xl">Tell us the products and the quantities. The quote form shows an estimate as you type.</p></div>
          <div className="flex flex-col sm:flex-row gap-3">
            <Link href="/quote" className={`${BUTTON} bg-white text-brand-black hover:bg-brand-black hover:text-white`}>Build your own <ArrowRight className="w-4 h-4" aria-hidden="true" /></Link>
            <Link href="/catalog" className={`${BUTTON} border border-white hover:bg-white hover:text-brand-black`}>Browse products</Link>
          </div>
        </div>
      </section>
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12"><OfferBand /></div>
    </StorefrontLayout>
  );
}
