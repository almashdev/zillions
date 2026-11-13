import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { METHOD_SLUG } from "@/lib/site-seo";
import { costSlug, fromPrice, METHOD_LABEL, money, PRODUCT_TYPES } from "@/lib/seo-pages";

export const metadata = staticMeta("/cost");

export default async function CostHub() {
  await siteData();
  const trail = [["Home", "/"], ["Price guides"]] as const;
  return (
    <StorefrontLayout>
      <JsonLd path="/cost" trail={trail} />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Crumbs trail={trail} />
        <h1 className="font-display text-5xl tracking-widest mb-4">Custom merch price guides</h1>
        <p className="font-body text-lg text-brand-black/80 max-w-3xl mb-8">What custom merch costs, by product, decoration method and quantity. Each guide shows the price per piece, the setup charge and the order total, computed by the same pricing our checkout uses. Prices are in Canadian dollars before tax.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {PRODUCT_TYPES.map((p) => {
            const f = fromPrice(p, 50);
            return (
              <section key={p.slug} className="border border-brand-grey-dark p-5">
                <h2 className="text-2xl mb-1">Custom {p.plural}</h2>
                <p className="font-body text-sm text-brand-black/80 mb-3">From {money(f.perPiece)} a piece at 50 pieces with {METHOD_LABEL[f.method]}, setup included.</p>
                <ul className="font-body text-sm flex flex-col gap-1">
                  {p.methods.map((m) => <li key={m}><a className="underline underline-offset-2 hover:text-brand-red" href={`/cost/${costSlug(p)}/${METHOD_SLUG[m]}/50`}>Cost of {p.plural} with {METHOD_LABEL[m]}</a></li>)}
                </ul>
              </section>
            );
          })}
        </div>
      </div>
    </StorefrontLayout>
  );
}
