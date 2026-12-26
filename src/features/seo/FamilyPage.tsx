import { faq as faqLd, service as serviceLd } from "@almash/kit/seo";
import { VizBoard, VizFaq } from "@almash/kit/seo-viz";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { gridSection, linkSection, priceSection, textSection } from "@/features/seo/viz";
import { PriceCalc } from "@/features/tools/PriceCalc";
import { OfferBand } from "./OfferBand";
import { Art } from "./Art";
import { siteService } from "./nodes";
import type { SeoPage } from "@/lib/seo/families";
import { customerBoard } from "@/lib/seo/data-blocks";
import { SITE } from "@/lib/site-seo";

// cards about the place come last: the buyer's questions (price, method, size, time) are answered first
const LOCAL = new Set(["people", "age", "income", "languages", "climate", "bylaws", "holidays", "observances", "nearby"]);
const btn = "inline-flex min-h-12 items-center px-6 font-subheading font-semibold uppercase tracking-widest text-sm";

/** Renders one programmatic SEO page (brands, decoration, placement, compare, use case, place) from its data (REQ-028):
 *  the answer and a live price first, then the picture, then the cards. */
export function FamilyPage({ page: d }: { page: SeoPage }) {
  const board = d.boardIn ? customerBoard(d.boardIn, [d.lead, ...d.sections.flatMap((s) => [...(s.p ?? []), ...(s.ul ?? [])]), ...d.faqs.map((f) => f.answer)].join(" ")) : null;
  const trail = d.trail.map(([n, p]) => (p ? ([n, p] as const) : ([n] as const)));
  // one price card: the kit board's "price drops" chart repeats the table's own chart
  const cards = (board?.sections ?? []).filter((s) => s.id !== "price-breaks").map((s) => ({ ...s, stats: s.stats?.map((x) => ({ ...x, key: false })) }));
  // a brand's garment has no price of its own: the box beside the title prices any quantity, the table of our standard garment is on its own page
  const price = d.prices && !d.calc?.brand ? priceSection("price", "Price by quantity", d.prices.rows, d.prices.caption) : null;
  const low = d.prices?.rows[d.prices.rows.length - 1];
  return (
    <StorefrontLayout>
      <JsonLd path={d.path} trail={trail} nodes={[...(low ? [siteService(serviceLd(SITE, { name: d.h1, path: d.path, description: d.description, serviceType: "Custom apparel decoration", fromPriceCents: Math.round(low.perPieceAllIn * 100) }))] : []), faqLd(d.faqs)]} />
      <article className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className={`grid grid-cols-1 gap-6 lg:gap-10 items-start mb-8 ${d.calc ? "lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]" : "lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]"}`}>
          <div className="min-w-0">
            <Crumbs trail={trail} />
            <h1 className="font-display text-4xl sm:text-5xl tracking-wide leading-none mb-4">{d.h1}</h1>
            <p className="font-body text-lg">{d.lead}</p>
            {d.placeLine ? <p className="font-body mt-3 border-l-4 border-brand-red pl-3">{d.placeLine}</p> : null}
            {d.calc ? null : <p className="mt-6 flex flex-wrap gap-3"><a data-bm="primary" href={d.cta.href} className={`${btn} bg-brand-red text-white hover:bg-brand-red-dark`}>{d.cta.label}</a><a href="/tools/method-picker" className={`${btn} border border-brand-black hover:border-brand-red hover:text-brand-red`}>Find a method with a price</a></p>}
            {d.art && d.calc ? <Art {...d.art} className="hidden lg:block mt-6 max-w-sm mx-auto" /> : null}
          </div>
          {d.calc ? <PriceCalc key={d.path} type={d.calc.type} method={d.calc.method} brand={d.calc.brand} size={d.calc.size} pickProduct={!d.prices} heading={d.calc.brand ? "Price on our standard garment" : "Price for your quantity"} /> : d.art ? <Art {...d.art} className="max-w-xs mx-auto w-full" /> : null}
        </div>
        {d.art && d.calc ? <Art {...d.art} className="lg:hidden mb-8 max-w-xs mx-auto" /> : null}
        <VizBoard sections={[
          ...(d.grid ? [gridSection("compare", d.grid)] : []),
          ...(price ? [{ ...price, stats: price.stats?.map((x) => ({ ...x, key: false })) }] : []),
          ...d.sections.map((x, i) => textSection(`s${i}`, x)),
          ...cards.filter((s) => !LOCAL.has(s.id)),
          ...cards.filter((s) => LOCAL.has(s.id))
        ]} />
        {board?.sources.length ? <p className="font-body text-xs mt-3">Sources: {board.sources.map((x) => x.name).join("; ")}.</p> : null}
        <p className="my-8 flex flex-wrap gap-3"><a data-bm="primary" href={d.cta.href} className={`${btn} bg-brand-red text-white hover:bg-brand-red-dark`}>{d.cta.label}</a><a href="/tools/size-guide" className={`${btn} border border-brand-black hover:border-brand-red hover:text-brand-red`}>See the size guide</a></p>
        <VizFaq items={d.faqs} />
        <div className="mt-8"><VizBoard idPrefix="vzl" sections={d.links.filter((g) => g.links.length).map((g, i) => linkSection(`l${i}`, g.title, g.links))} /></div>
        <OfferBand />
      </article>
    </StorefrontLayout>
  );
}
