import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { OfferBand } from "@/features/seo/OfferBand";
import type { Node, Trail } from "@almash/kit/seo";

/** A written page of the storefront (about, FAQ, terms, privacy): breadcrumbs, one heading, the copy, its JSON-LD.
 *  `offers` ends a page a search can land on with everything we sell. */
export async function ContentPage({ path, title, lead, parent, nodes = [], offers = false, children }: { path: string; title: string; lead?: string; parent?: Trail[number]; nodes?: Array<Node | null>; offers?: boolean; children: React.ReactNode }) {
  const trail: Trail = [["Home", "/"], ...(parent ? [parent] : []), [title]];
  return (
    <StorefrontLayout>
      <JsonLd path={path} trail={trail} nodes={nodes} />
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Crumbs trail={trail} />
        <h1 className="font-display text-5xl tracking-widest mb-4">{title}</h1>
        {lead ? <p className="font-body text-lg text-brand-black/80 mb-8">{lead}</p> : null}
        <div className="prose-zil font-body text-base leading-relaxed space-y-4 [&_h2]:font-display [&_h2]:text-3xl [&_h2]:tracking-wide [&_h2]:mt-10 [&_h2]:mb-3 [&_ul]:list-disc [&_ul]:pl-5 [&_a]:text-brand-red [&_a]:underline">{children}</div>
      </div>
      {offers ? <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-10"><OfferBand /></div> : null}
    </StorefrontLayout>
  );
}
