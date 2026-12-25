"use client";

import { useState } from "react";

/** Every brand by letter, with a box that narrows the list as you type. The whole list is in the page without scripts. */
export function BrandFinder({ brands }: { brands: Array<[slug: string, name: string]> }) {
  const [q, setQ] = useState("");
  const needle = q.trim().toLowerCase().replace(/[^a-z0-9]/g, "");
  const hit = brands.filter(([, n]) => n.toLowerCase().replace(/[^a-z0-9]/g, "").includes(needle));
  const by = new Map<string, Array<[string, string]>>();
  for (const b of hit) { const c = b[1].charAt(0).toUpperCase(); const k = /[A-Z]/.test(c) ? c : "0 to 9"; by.set(k, [...(by.get(k) ?? []), b]); }
  return (
    <section className="mt-10" aria-labelledby="all-brands" data-app-tool="brands" data-app-with={JSON.stringify({ brands })}>
      <h2 id="all-brands" className="text-3xl mb-3">All {brands.length} brands</h2>
      <label htmlFor="bf" className="block font-subheading text-xs font-semibold uppercase tracking-widest mb-1">Find a brand</label>
      <input id="bf" type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Gildan, Carhartt, New Era" className="min-h-12 w-full max-w-md border border-brand-black px-3 text-base" />
      <p role="status" className="font-body text-sm text-brand-black/70 mt-2 min-h-5">{needle ? (hit.length ? `${hit.length} ${hit.length === 1 ? "brand" : "brands"}` : <>No brand by that name here. <a className="underline" href={`/quote?style=${encodeURIComponent(q.trim())}`}>Ask for it on a quote</a>.</>) : ""}</p>
      <div className="mt-4 columns-2 md:columns-3 lg:columns-4 gap-6">
        {[...by].map(([k, list]) => <div key={k} className="break-inside-avoid-column mb-5"><h3 className="text-xl border-b border-brand-black mb-1">{k}</h3><ul>{list.map(([slug, name]) => <li key={slug}><a href={`/brands/${slug}`} className="flex items-center min-h-11 py-1 font-body leading-tight break-words hover:text-brand-red hover:underline underline-offset-2">{name}</a></li>)}</ul></div>)}
      </div>
    </section>
  );
}
