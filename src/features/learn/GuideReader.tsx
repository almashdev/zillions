"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import type { GuideRead } from "@almash/kit/learn";
import { findInGuide } from "./guide-find";

/** A portal's guide: every section folded, a search over the whole text, and a link to a section (#orders) opens it. The
 *  words come from the kit's guides; the look is the kit's learn.css. */
export function GuideReader({ guides, portal, base }: { guides: GuideRead[]; portal?: string; base: string }) {
  const g = guides.find((x) => x.portal === portal) ?? guides[0];
  const [q, setQ] = useState(""), [open, setOpen] = useState<ReadonlySet<string>>(new Set()); const list = useRef<HTMLDivElement>(null);
  const found = useMemo(() => findInGuide(g?.sections ?? [], q), [g, q]);
  useEffect(() => {
    const go = () => {
      const slug = decodeURIComponent(window.location.hash.slice(1)); if (!slug) return;
      const at = [...(list.current?.children ?? [])].find((e) => e.id === slug); if (!at) return;
      setOpen((s) => new Set(s).add(slug)); requestAnimationFrame(() => at.scrollIntoView());
    };
    go(); window.addEventListener("hashchange", go); return () => window.removeEventListener("hashchange", go);
  }, []);
  if (!g?.sections.length) return <div className="lr"><h1 className="lr-h1">{g?.title ?? "Guide"}</h1><p className="lr-muted">The guide for your portal is being written. It shows here once it is ready.</p></div>;
  const all = open.size >= g.sections.length, searching = q.trim().length > 1;
  return (
    <div className="lr">
      <h1 className="lr-h1">{g.title}</h1>
      {g.blurb ? <p className="lr-lead">{g.blurb}</p> : null}
      {guides.length > 1 ? <nav className="lr-tabs" aria-label="Guides">{guides.map((x) => <a key={x.portal} href={`${base}?portal=${encodeURIComponent(x.portal)}`} aria-current={x.portal === g.portal ? "page" : undefined}>{x.title}</a>)}</nav> : null}
      <div className="flex flex-wrap items-end gap-3 mb-4">
        <label className="flex-1 min-w-[min(14rem,100%)] font-body text-sm font-semibold">Search this guide
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} className="mt-1 block w-full min-h-12 border border-brand-black/40 bg-white px-3 font-normal text-base" /></label>
        {!searching && <button type="button" onClick={() => setOpen(all ? new Set() : new Set(g.sections.map((s) => s.slug)))} className="min-h-12 px-4 border border-brand-black/40 bg-white font-body text-sm font-semibold">{all ? "Close all" : "Open all"}</button>}
      </div>
      <p role="status" className="font-body text-sm mb-3">{searching ? (found.length ? `${found.length} ${found.length === 1 ? "section" : "sections"} with "${q.trim()}"` : `Nothing in this guide has "${q.trim()}". Try one word, or another guide.`) : ""}</p>
      <div ref={list}>
        {found.map((s) => (
          <details key={s.slug} id={s.slug} open={searching || open.has(s.slug)} className="lr-guide bg-white border border-brand-grey-dark mb-2 scroll-mt-4">
            <summary className="cursor-pointer min-h-14 px-4 py-3 flex-wrap !gap-y-0" onClick={(e) => { e.preventDefault(); if (!searching) setOpen((o) => { const n = new Set(o); if (!n.delete(s.slug)) n.add(s.slug); return n; }); }}>
              <h2 className="inline flex-1 font-subheading text-xl font-semibold normal-case tracking-normal">{s.title}</h2>
              {s.blurb ? <span className="block basis-full lr-muted font-body text-sm mt-0.5">{s.blurb}</span> : null}
            </summary>
            {/* the HTML is made by the kit's guide Markdown, which escapes everything the author typed */}
            <div className="gd px-4 pb-4" dangerouslySetInnerHTML={{ __html: s.html }} />
          </details>
        ))}
      </div>
    </div>
  );
}
