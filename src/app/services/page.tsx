import { service as serviceLd } from "@almash/kit/seo";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { METHOD_SLUG, SITE } from "@/lib/site-seo";
import { ASSUMPTION, METHOD_LABEL, METHOD_NOTES, money, priceAt } from "@/lib/seo-pages";
import type { PrintMethod } from "@/types/database";

export const metadata = staticMeta("/services");
const METHODS: PrintMethod[] = ["screen_print", "embroidery", "dtf", "dtg"];

export default async function Services() {
  await siteData();
  const trail = [["Home", "/"], ["Decoration methods"]] as const;
  return (
    <StorefrontLayout>
      <JsonLd path="/services" trail={trail} nodes={METHODS.map((m) => serviceLd(SITE, { name: METHOD_LABEL[m]!, path: `/services/${METHOD_SLUG[m]}`, serviceType: "Apparel decoration", areaServed: ["Canada"] }))} />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Crumbs trail={trail} />
        <h1 className="font-display text-5xl tracking-widest mb-4">Decoration methods compared</h1>
        <p className="font-body text-lg text-brand-black/80 max-w-3xl mb-8">Four ways to put your design on a garment. The right one depends on your artwork, the fabric and how many pieces you need. The example prices are for 50 T-shirts.</p>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {METHODS.map((m) => { const x = priceAt("t-shirt", m, 50); return (
            <section key={m} className="border border-brand-grey-dark p-6">
              <h2 className="text-3xl mb-2">{METHOD_LABEL[m]!.charAt(0).toUpperCase() + METHOD_LABEL[m]!.slice(1)}</h2>
              <p className="font-body mb-3">{METHOD_NOTES[m].best}</p>
              <p className="font-body text-sm text-brand-black/80 mb-3">{METHOD_NOTES[m].priced} {METHOD_NOTES[m].setup}</p>
              <p className="font-body text-sm mb-4"><strong>50 T-shirts: {money(x.total)}</strong> ({money(x.perPieceAllIn)} a piece all in; {ASSUMPTION[m]}).</p>
              <a href={`/services/${METHOD_SLUG[m]}`} className="font-subheading font-semibold uppercase tracking-widest text-sm text-brand-red underline underline-offset-4">More about {METHOD_LABEL[m]}</a>
            </section>); })}
        </div>
      </div>
    </StorefrontLayout>
  );
}
