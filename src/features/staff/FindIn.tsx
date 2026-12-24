"use client";

import { useState } from "react";

/** Finds a group on a long page: hides every [data-find] whose words do not match. */
export function FindIn({ label, children }: { label: string; children: React.ReactNode }) {
  const [none, setNone] = useState(false);
  const find = (box: HTMLElement | null, q: string) => {
    const words = q.toLowerCase().split(/\s+/).filter(Boolean);
    let n = 0;
    box?.querySelectorAll<HTMLElement>("[data-find]").forEach((e) => { const hit = words.every((w) => e.dataset.find!.toLowerCase().includes(w)); e.hidden = !hit; if (hit) n++; });
    box?.querySelectorAll<HTMLElement>("[data-find-group]").forEach((e) => { e.hidden = !e.querySelector("[data-find]:not([hidden])"); });
    setNone(n === 0);
  };
  return (
    <div>
      <label className="font-body text-sm block mb-4 max-w-md">{label}<br /><input type="search" autoComplete="off" onChange={(e) => find(e.currentTarget.closest("div"), e.currentTarget.value)} className="h-11 w-full px-3 border border-brand-grey-dark bg-white" /></label>
      {none && <p role="status" className="adm-empty">Nothing matches that.</p>}
      {children}
    </div>
  );
}
