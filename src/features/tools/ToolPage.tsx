import type { Node } from "@almash/kit/seo";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { OfferBand } from "@/features/seo/OfferBand";
import { Crumbs, JsonLd } from "@/features/seo/JsonLd";
import { STATIC_PAGES } from "@/lib/pages";

/** The frame of a tool page: what it does in one line, the tool, then the same answers written out for a reader, a search
 *  engine and the phone app, and the other tools. */
export function ToolPage({ path, h1, lead, nodes, children }: { path: string; h1: string; lead: string; nodes?: Array<Node | null>; children: React.ReactNode }) {
  const trail = [["Home", "/"], ["Tools", "/tools"], [STATIC_PAGES.find((p) => p.path === path)!.label]] as const;
  return (
    <StorefrontLayout>
      <JsonLd path={path} trail={trail} nodes={nodes} />
      <article className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Crumbs trail={trail} />
        <h1 className="font-display text-4xl sm:text-5xl tracking-wide leading-none mb-3">{h1}</h1>
        <p className="font-body text-lg text-brand-black/80 max-w-3xl mb-6">{lead}</p>
        {children}
        <section className="mt-12"><h2 className="text-3xl mb-3">More tools</h2>
          <ul className="flex flex-wrap gap-2 font-body">{STATIC_PAGES.filter((p) => p.path.startsWith("/tools/") && p.path !== path).map((p) => <li key={p.path}><a href={p.path} className="inline-flex min-h-11 items-center px-4 border border-brand-grey-dark hover:border-brand-red">{p.label}</a></li>)}</ul></section>
        <OfferBand />
      </article>
    </StorefrontLayout>
  );
}
