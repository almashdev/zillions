import { headers } from "next/headers";
import { breadcrumbs, graph, jsonLdScript, type Node, type Trail } from "@almash/kit/seo";
import { SITE } from "@/lib/site-seo";

/** One JSON-LD script for a page: its breadcrumb trail plus the page's own nodes (Product, Service, FAQ, Article). */
export async function JsonLd({ path, trail, nodes = [] }: { path: string; trail: Trail; nodes?: Array<Node | null> }) {
  const nonce = (await headers()).get("x-nonce") ?? undefined;
  return <script type="application/ld+json" nonce={nonce} dangerouslySetInnerHTML={{ __html: jsonLdScript(graph([breadcrumbs(SITE, trail, path), ...nodes])) }} />;
}

export function Crumbs({ trail, dark = false }: { trail: Trail; dark?: boolean }) {
  return (
    <nav aria-label="Breadcrumb" className={`font-subheading text-xs uppercase tracking-widest mb-1 ${dark ? "text-white/70" : "text-brand-black/60"}`}>
      <ol className="flex flex-wrap gap-x-2">
        {trail.map(([name, path], i) => (
          <li key={name} className="flex items-center gap-x-2 min-h-11">
            {path ? <a href={path} className="inline-flex min-h-11 items-center underline-offset-2 hover:underline">{name}</a> : <span aria-current="page">{name}</span>}
            {i < trail.length - 1 && <span aria-hidden="true">/</span>}
          </li>
        ))}
      </ol>
    </nav>
  );
}
