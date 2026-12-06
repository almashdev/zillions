import { faq as faqLd } from "@almash/kit/seo";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { LinkList } from "@/features/seo/LinkList";
import { gridSection, linkSection, priceSection, textSection } from "@/features/seo/viz";
import { VizBoard, VizFaq } from "@almash/kit/seo-viz";
import type { SeoPage } from "@/lib/seo/families";
import { customerBoard } from "@/lib/seo/data-blocks";

/** Renders one programmatic SEO page (brands, decoration, placement, compare) from its data (REQ-028). */
export function FamilyPage({ page: d }: { page: SeoPage }) {
  const board = d.boardIn ? customerBoard(d.boardIn) : null;
  const trail = d.trail.map(([n, p]) => (p ? ([n, p] as const) : ([n] as const)));
  return (
    <StorefrontLayout>
      <JsonLd path={d.path} trail={trail} nodes={[faqLd(d.faqs)]} />
      <article className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Crumbs trail={trail} />
        <h1 className="font-display text-4xl sm:text-5xl tracking-widest mb-4">{d.h1}</h1>
        <p className="font-body text-lg mb-6">{d.lead}</p>
        <VizBoard sections={[
          ...(d.prices ? [{ ...priceSection("price", "Prices by quantity", d.prices.rows, d.prices.caption), ...(board?.sections.some((x) => x.id === "price-breaks") ? { chart: undefined } : {}) }] : []),
          ...(d.grid ? [gridSection("compare", d.grid)] : []),
          ...(board?.sections ?? []),
          ...d.sections.map((x, i) => textSection(`s${i}`, x))
        ]} />
        {board?.sources.length ? <p className="font-body text-xs mt-3">Sources: {board.sources.map((x) => x.name).join("; ")}.</p> : null}
        <p className="my-8"><a data-bm="primary" href={d.cta.href} className="inline-flex h-12 items-center px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark">{d.cta.label}</a></p>
        <VizFaq items={d.faqs} />
        <VizBoard idPrefix="vzl" sections={d.links.filter((g) => g.links.length).map((g, i) => linkSection(`l${i}`, g.title, g.links))} />
      </article>
    </StorefrontLayout>
  );
}

/** A hub page: an intro and groups of links to every page of a family. */
export function HubPage({ path, h1, intro, trail, groups }: { path: string; h1: string; intro: string; trail: ReadonlyArray<readonly [string, string?]>; groups: Array<{ title: string; links: Array<{ href: string; label: string }> }> }) {
  return (
    <StorefrontLayout>
      <JsonLd path={path} trail={trail} />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Crumbs trail={trail} />
        <h1 className="font-display text-5xl tracking-widest mb-4">{h1}</h1>
        <p className="font-body text-lg text-brand-black/80 max-w-3xl">{intro}</p>
        {groups.map((g) => <LinkList key={g.title} title={g.title} links={g.links} />)}
      </div>
    </StorefrontLayout>
  );
}
