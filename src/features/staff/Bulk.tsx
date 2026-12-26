"use client";

import { useEffect, useId, useState, useTransition } from "react";
import { doorAction } from "@/server/staff-actions";

/** The tick box of one row. The bar below the list reads every ticked box of its page. */
export function Pick({ id, label }: { id: string; label: string }) {
  return <label className="zil-pick"><input type="checkbox" data-pick value={id} aria-label={`Choose ${label}`} /></label>;
}
// a row that a filter leaves out may stay on the page, hidden with its tick: it is not one of the chosen
const boxes = () => [...document.querySelectorAll<HTMLInputElement>("input[data-pick]")].filter((b) => !b.closest("[hidden]"));

/** One step for several rows (0094): shows once a row is ticked. The database checks each row on its own and says which were refused. */
export function BulkBar({ action, noun, options }: { action: string; noun: [one: string, many: string]; options: Array<{ label: string; fields: Record<string, string>; ask?: string }> }) {
  const [n, setN] = useState(0);
  const [said, setSaid] = useState<{ ok: boolean; message: string } | null>(null);
  const [busy, start] = useTransition();
  const all = useId();
  useEffect(() => {
    const count = () => setN(boxes().filter((b) => b.checked).length);
    const on = (e: Event) => { if ((e.target as HTMLElement).matches?.("input[data-pick]")) { setSaid(null); count(); } };
    document.addEventListener("change", on); count();
    // a filter, a search or Show more changes the rows: the number is of the rows on the screen
    const seen = new MutationObserver(count);
    document.querySelectorAll("[data-list]").forEach((l) => seen.observe(l, { childList: true, subtree: true, attributeFilter: ["hidden"] }));
    return () => { document.removeEventListener("change", on); seen.disconnect(); };
  }, []);
  const clear = (v: boolean) => { boxes().forEach((b) => { b.checked = v; }); setN(v ? boxes().length : 0); };
  const run = (o: (typeof options)[number]) => {
    if (o.ask && !window.confirm(o.ask.replace("{n}", String(n)))) return;
    start(async () => {
      const f = new FormData();
      f.set("_action", action); f.set("ids", boxes().filter((b) => b.checked).map((b) => b.value).join(","));
      Object.entries(o.fields).forEach(([k, v]) => f.set(k, v));
      const r = await doorAction({ ok: true, message: "" }, f);
      setSaid(r); if (r.ok) clear(false);
    });
  };
  if (n === 0) return said?.message ? <p role={said.ok ? "status" : "alert"} className={`font-body text-sm mt-3 ${said.ok ? "text-green-800" : "text-brand-red"}`}>{said.message}</p> : null;
  const btn = "min-h-11 px-3 border border-white/60 font-subheading font-semibold uppercase tracking-widest text-xs hover:bg-white hover:text-brand-black disabled:opacity-60";
  return (
    <div className="zil-bulk font-body text-sm" role="group" aria-label={`Change several ${noun[1]}`}>
      <label htmlFor={all} className="inline-flex items-center gap-2 min-h-11"><input id={all} type="checkbox" checked={n > 0 && n === boxes().length} onChange={(e) => clear(e.target.checked)} />{n} {n === 1 ? noun[0] : noun[1]}</label>
      {options.map((o) => <button key={o.label} type="button" disabled={busy} onClick={() => run(o)} className={btn}>{o.label}</button>)}
      <button type="button" className="underline min-h-11 px-2" onClick={() => clear(false)}>Clear</button>
      {said && !said.ok && <p role="alert" className="basis-full">{said.message}</p>}
    </div>
  );
}
