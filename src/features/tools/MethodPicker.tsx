"use client";

import { useState } from "react";
import type { Art, Garment } from "@/lib/method-picker";
import { clampQty } from "@/lib/price-options";
import { PICK_FORM, pickAnswer } from "@/lib/tool-answers";

function Choices<K extends string>({ legend, name, items, value, onPick }: { legend: string; name: string; items: Array<{ value: K; label: string; hint: string }>; value: K; onPick: (k: K) => void }) {
  return (
    <fieldset className="min-w-0">
      <legend className="font-subheading text-xl font-semibold mb-3">{legend}</legend>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {items.map((x) => (
          <label key={x.value} className={`flex items-start gap-3 min-h-11 p-3 border cursor-pointer ${value === x.value ? "border-brand-red bg-brand-grey" : "border-brand-grey-dark hover:border-brand-black"}`}>
            <input type="radio" name={name} className="mt-0.5 w-5 h-5 accent-[#cc0000]" checked={value === x.value} onChange={() => onPick(x.value)} />
            <span className="font-body"><span className="block font-semibold">{x.label}</span><span className="block text-sm text-brand-black/70">{x.hint}</span></span>
          </label>
        ))}
      </div>
    </fieldset>
  );
}

/** Three questions to one method, its reason and its price. The answer stays on screen and changes as you pick. */
export function MethodPicker() {
  const [g, setG] = useState<Garment>("cotton"); const [a, setA] = useState<Art>("flat"); const [qty, setQty] = useState("50");
  const n = clampQty(Number(qty) || 1); const r = pickAnswer(g, a, n);
  return (
    <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_22rem] gap-8 items-start" data-testid="method-picker" data-app-tool="picker">
      <div className="flex flex-col gap-8">
        <Choices legend="1. What are you decorating?" name="mp-g" items={PICK_FORM.garments} value={g} onPick={setG} />
        <Choices legend="2. What does the design look like?" name="mp-a" items={PICK_FORM.arts} value={a} onPick={setA} />
        <div>
          <label htmlFor="mp-q" className="block font-subheading text-xl font-semibold mb-3">3. How many pieces?</label>
          <div className="flex flex-wrap gap-2">
            <input id="mp-q" inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value.replace(/\D/g, "").slice(0, 5))} onBlur={() => setQty(String(n))} className="min-h-11 w-24 border border-brand-black px-3 font-body text-base" />
            {PICK_FORM.quick.map((q) => <button key={q} type="button" aria-pressed={n === q} onClick={() => setQty(String(q))} className={`min-h-11 min-w-11 px-3 border font-subheading font-semibold ${n === q ? "bg-brand-black text-white border-brand-black" : "border-brand-grey-dark hover:border-brand-black"}`}>{q}</button>)}
          </div>
        </div>
      </div>
      <div role="status" aria-live="polite" className="bg-brand-black text-white p-6 lg:sticky lg:top-24" data-testid="picker-answer">
        <p className="font-subheading text-sm font-semibold uppercase tracking-widest text-brand-red-on-dark">Pick this</p>
        <p className="font-display text-4xl tracking-wide uppercase mt-1">{r.method}</p>
        <p className="font-body mt-3 text-white/80">{r.why}</p>
        <p className="font-body mt-4"><strong className="text-2xl font-subheading">{r.each}</strong> {r.line}</p>
        {r.other && <p className="font-body text-sm mt-4 pt-4 border-t border-white/20 text-white/80">{r.other}</p>}
        <p className="mt-5 flex flex-col gap-3">
          <a data-bm="primary" href={r.quote} className="inline-flex min-h-12 items-center justify-center px-6 bg-brand-red font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark">Get a quote for this</a>
          <a href={r.about.href} className="inline-flex min-h-11 items-center justify-center underline underline-offset-4 font-body">{r.about.label}</a>
        </p>
      </div>
    </div>
  );
}
