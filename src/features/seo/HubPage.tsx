import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { OfferBand } from "./OfferBand";
import { Art, type ArtProps } from "./Art";

export interface HubCard { href: string; title: string; text?: string; figure?: string; art?: ArtProps }
export interface HubGroup { title: string; intro?: string; cards?: HubCard[]; links?: Array<{ href: string; label: string }>; fold?: boolean; open?: boolean }

/** A hub: what the family is, then its pages as cards with a figure each, or as grouped links. A long list folds by letter or
 *  group (`fold`, open at first with `open`), and every link is in the page either way. */
export function HubPage({ path, h1, intro, trail, groups, children, after }: { path: string; h1: string; intro: string; trail: ReadonlyArray<readonly [string, string?]>; groups: HubGroup[]; children?: React.ReactNode; after?: React.ReactNode }) {
  return (
    <StorefrontLayout>
      <JsonLd path={path} trail={trail} />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Crumbs trail={trail} />
        <h1 className="font-display text-4xl sm:text-5xl tracking-wide leading-none mb-4">{h1}</h1>
        <p className="font-body text-lg text-brand-black/80 max-w-3xl mb-8">{intro}</p>
        {children}
        {groups.map((g) => g.fold ? <Fold key={g.title} g={g} /> : (
          <section key={g.title} className="mt-10">
            <h2 className="text-3xl mb-2">{g.title}</h2>
            {g.intro ? <p className="font-body text-brand-black/80 mb-4 max-w-3xl">{g.intro}</p> : null}
            {g.cards ? <Cards cards={g.cards} /> : null}
            {g.links ? <Links links={g.links} /> : null}
          </section>
        ))}
        {after}
        <OfferBand />
      </div>
    </StorefrontLayout>
  );
}
function Cards({ cards }: { cards: HubCard[] }) {
  return <ul className={`grid ${cards.some((c) => c.text) ? "grid-cols-1 sm:grid-cols-2" : "grid-cols-2 sm:grid-cols-3"} lg:grid-cols-3 gap-4 mt-4`}>{cards.map((c) => (
              <li key={c.href}><a href={c.href} className="h-full flex gap-4 border border-brand-grey-dark p-4 hover:border-brand-red">
                {c.art ? <Art {...c.art} className="w-20 shrink-0 self-center" small /> : null}
                <span className="min-w-0"><span className="block font-subheading text-xl font-semibold">{c.title}</span>{c.figure ? <span className="block font-body font-semibold mt-0.5">{c.figure}</span> : null}{c.text ? <span className="block font-body text-sm text-brand-black/80 mt-1">{c.text}</span> : null}</span></a></li>))}</ul>;
}
function Links({ links }: { links: Array<{ href: string; label: string }> }) {
  return <ul className="flex flex-wrap gap-2 font-body mt-3">{links.map((l) => <li key={l.href}><a href={l.href} className="inline-flex min-h-11 items-center px-4 border border-brand-grey-dark hover:border-brand-red">{l.label}</a></li>)}</ul>;
}
function Fold({ g }: { g: HubGroup }) {
  return (
    <details open={g.open} className="border-b border-brand-grey-dark first-of-type:mt-10 first-of-type:border-t">
      <summary className="cursor-pointer min-h-12 py-2 font-subheading text-lg"><h2 className="inline font-subheading text-lg font-semibold normal-case tracking-normal">{g.title}</h2> <span className="font-body text-sm text-brand-black/70">{(g.links ?? g.cards)?.length} pages</span></summary>
      <div className="pb-5">{g.intro ? <p className="font-body text-brand-black/80 max-w-3xl">{g.intro}</p> : null}{g.cards ? <Cards cards={g.cards} /> : null}{g.links ? <Links links={g.links} /> : null}</div>
    </details>
  );
}
