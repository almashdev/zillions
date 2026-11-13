import { headers } from "next/headers";
import { breadcrumbs, graph, jsonLdScript, type Node, type Trail } from "@almash/kit/seo";
import { SITE } from "@/lib/site-seo";

/** One JSON-LD script for a page: its breadcrumb trail plus the page's own nodes (Product, Service, FAQ, Article). */
export async function JsonLd({ path, trail, nodes = [] }: { path: string; trail: Trail; nodes?: Array<Node | null> }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: jsonLdScript(graph([breadcrumbs(SITE, trail, path), ...nodes])) }} />;
}

export function Crumbs({ trail }: { trail: Trail }) {
  return (
    <nav aria-label="Breadcrumb" className="font-subheading text-xs uppercase tracking-widest text-brand-black/60 mb-4">
      <ol className="flex flex-wrap gap-x-2">
        {trail.map(([name, path], i) => (
          <li key={name} className="flex gap-x-2">
            {i > 0 && <span aria-hidden="true">/</span>}
            {path ? <a href={path} className="hover:text-brand-red underline-offset-2 hover:underline">{name}</a> : <span aria-current="page">{name}</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
