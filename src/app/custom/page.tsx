import type { Metadata } from "next";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { siteData } from "@/server/settings";
import { dynamicMeta } from "@/lib/pages";
import { fromPrice, METHOD_LABEL, money, PRODUCT_TYPES } from "@/lib/seo-pages";

export const metadata: Metadata = dynamicMeta({ path: "/custom", title: "Custom Merch by Product", description: "Custom T-shirts, hoodies, crewnecks, polos, jackets, hats and tote bags from Zillions, each with its decoration methods and a from-price at 12, 50 and 100 pieces." });

export default async function CustomHub() {
  await siteData();
  const trail = [["Home", "/"], ["Custom merch"]] as const;
  return (
    <StorefrontLayout>
      <JsonLd path="/custom" trail={trail} />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Crumbs trail={trail} />
        <h1 className="font-display text-5xl tracking-widest mb-4">Custom merch by product</h1>
        <p className="font-body text-lg text-brand-black/80 max-w-3xl mb-8">Pick a product to see how it can be decorated, what it costs at common quantities and how long it takes to make.</p>
        <ul className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {PRODUCT_TYPES.map((p) => { const f = fromPrice(p, 50); return (
            <li key={p.slug}><a href={`/custom/${p.slug}`} className="block border border-brand-grey-dark p-5 hover:border-brand-red h-full">
              <span className="font-subheading font-semibold text-xl block">Custom {p.plural}</span>
              <span className="font-body text-sm text-brand-black/80">From {money(f.perPiece)} a piece at 50 with {METHOD_LABEL[f.method]}</span></a></li>); })}
        </ul>
      </div>
    </StorefrontLayout>
  );
}
