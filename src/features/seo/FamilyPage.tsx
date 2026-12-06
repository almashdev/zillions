import { faq as faqLd } from "@almash/kit/seo";
import "@almash/kit/seo-viz/viz.css";
import { VizBoard } from "@almash/kit/seo-viz";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { Faq, LinkList, PriceTable } from "@/features/seo/PriceTable";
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
        {d.prices && <PriceTable rows={d.prices.rows} caption={d.prices.caption} />}
        {d.grid && (
          <div role="region" aria-label={d.grid.caption} tabIndex={0} className="overflow-x-auto border border-brand-grey-dark mt-6">
            <table className="w-full font-body text-sm">
              <caption className="text-left p-3 font-subheading font-semibold uppercase tracking-wide text-xs bg-brand-grey">{d.grid.caption}</caption>
              <thead><tr className="text-left border-t border-brand-grey-dark">{d.grid.head.map((h, i) => <th key={i} scope="col" className="p-3">{h}</th>)}</tr></thead>
              <tbody>{d.grid.rows.map((r, i) => <tr key={i} className="border-t border-brand-grey-dark align-top">{r.map((c, j) => j === 0 ? <th key={j} scope="row" className="p-3 text-left font-semibold">{c}</th> : <td key={j} className="p-3">{c}</td>)}</tr>)}</tbody>
            </table>
          </div>
        )}
        {board?.sections.length ? <div className="mt-10"><VizBoard sections={board.sections} />{board.sources.length ? <p className="font-body text-xs mt-3">Sources: {board.sources.map((x) => x.name).join("; ")}.</p> : null}</div> : null}
        {d.sections.map((s) => (
          <section key={s.h}>
            <h2 className="text-3xl mt-10 mb-3">{s.h}</h2>
            {s.p?.map((t) => <p key={t} className="font-body mb-3">{t}</p>)}
            {s.ul && <ul className="font-body list-disc pl-5 flex flex-col gap-1">{s.ul.map((t) => <li key={t}>{t}</li>)}</ul>}
          </section>
        ))}
        <p className="mt-8"><a data-bm="primary" href={d.cta.href} className="inline-flex h-12 items-center px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark">{d.cta.label}</a></p>
        <Faq items={d.faqs} />
        {d.links.map((g) => <LinkList key={g.title} title={g.title} links={g.links} />)}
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
