"use client";

import { useId, useMemo, useState } from "react";
import { useTenant } from "@/features/providers/TenantProvider";
import { clampQty, MAX_QTY, methodsOf, type DesignSize, type Spec } from "@/lib/price-options";
import { PRICE_FORM, priceAnswer, priceStart } from "@/lib/tool-answers";
import type { PrintMethod, SpeedTier } from "@/types/database";

const field = "min-h-11 w-full border border-brand-grey-dark bg-white px-3 font-body text-base";
const lab = "block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/70 mb-1";

/** The price for my quantity, live: the same engine as the checkout. The server prints the opening figure, so the answer
 *  is in the page before any script runs. `brand` goes into the quote link as the style asked for. */
export function PriceCalc({ type = "t-shirt", method = "screen_print", quantity = 50, size, pickProduct = false, brand, heading = "Your price", level = 2 }: { type?: string; method?: PrintMethod; quantity?: number; size?: DesignSize; pickProduct?: boolean; brand?: string; heading?: string; level?: 2 | 3 }) {
  const id = useId(); const H = `h${level}` as const; const tenant = useTenant();
  const [spec, setSpec] = useState<Spec>(() => priceStart({ type, method, quantity, size }));
  const [chosen, setChosen] = useState<PrintMethod>(method);
  const [qtyText, setQtyText] = useState(String(quantity));
  const set = (p: Partial<Spec>) => setSpec((s) => ({ ...s, ...p }));
  const setQty = (n: number) => { set({ quantity: clampQty(n) }); setQtyText(String(clampQty(n))); };
  const a = useMemo(() => priceAnswer(spec, chosen, brand), [spec, chosen, brand]);
  // a print shop's store sells at its own prices, so the platform's price is never shown there
  if (!tenant.is_platform) return <p className="my-6"><a data-bm="primary" href={a.quote} className="inline-flex min-h-12 items-center px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark">Get a price</a></p>;
  return (
    <section className="border border-brand-grey-dark border-t-4 border-t-brand-red bg-white text-brand-black" aria-labelledby={`${id}-h`} data-testid="price-calc" data-app-tool="price" data-app-with={JSON.stringify({ type, method, quantity, size, brand, pick: pickProduct, heading })}>
      <div className="p-4 sm:p-6">
        <H id={`${id}-h`} className="font-subheading text-sm font-semibold uppercase tracking-widest text-brand-black/70 mb-2">{heading}</H>
        <div role="status" aria-live="polite" className="mb-4">
          <p className="font-subheading font-bold text-5xl leading-none" data-testid="calc-each">{a.each} <span className="font-body text-base font-normal">a piece, all in</span></p>
          <p className="font-body text-sm mt-2">{a.what}: <strong data-testid="calc-total">{a.total}</strong> before tax{a.setup}.</p>
          <p className="font-body text-sm mt-1">{a.delivery}</p>
        </div>
        <div className="mb-4">
          <label className={lab} htmlFor={`${id}-q`}>How many pieces</label>
          <div className="flex flex-wrap gap-2">
            <input id={`${id}-q`} inputMode="numeric" className="min-h-11 w-24 border border-brand-black bg-white px-3 font-body text-base" value={qtyText} max={MAX_QTY}
              onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 5); setQtyText(v); if (v) set({ quantity: clampQty(Number(v)) }); }} onBlur={() => setQtyText(String(spec.quantity))} />
            {PRICE_FORM.quick.map((q) => <button key={q} type="button" onClick={() => setQty(q)} aria-pressed={spec.quantity === q} className={`min-h-11 min-w-11 px-3 border font-subheading font-semibold ${spec.quantity === q ? "bg-brand-black text-white border-brand-black" : "border-brand-grey-dark hover:border-brand-black"}`}>{q}</button>)}
          </div>
        </div>
        <div className="grid grid-cols-2 lg:grid-cols-3 gap-3 mb-5">
          {pickProduct && <div className="col-span-2 lg:col-span-1"><label className={lab} htmlFor={`${id}-p`}>Product</label>
            <select id={`${id}-p`} className={field} value={spec.type} onChange={(e) => set({ type: e.target.value })}>{PRICE_FORM.products.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</select></div>}
          <div><label className={lab} htmlFor={`${id}-c`}>Colours in the design</label>
            <select id={`${id}-c`} className={field} value={spec.colours} onChange={(e) => set({ colours: Number(e.target.value) })}>{PRICE_FORM.colours.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</select></div>
          <div><label className={lab} htmlFor={`${id}-s`}>Size of the design</label>
            <select id={`${id}-s`} className={field} value={spec.size} onChange={(e) => set({ size: e.target.value as DesignSize })}>{PRICE_FORM.sizes.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</select></div>
          <div><label className={lab} htmlFor={`${id}-n`}>Places on the garment</label>
            <select id={`${id}-n`} className={field} value={spec.places} onChange={(e) => set({ places: Number(e.target.value) as 1 | 2 | 3 })}>{PRICE_FORM.places.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</select></div>
          <div><label className={lab} htmlFor={`${id}-v`}>Speed</label>
            <select id={`${id}-v`} className={field} value={spec.speed} onChange={(e) => set({ speed: e.target.value as SpeedTier })}>{PRICE_FORM.speeds.map((x) => <option key={x.value} value={x.value}>{x.label}</option>)}</select></div>
          {methodsOf(spec.type).includes("dtg") && <label className="col-span-2 lg:col-span-1 flex items-center gap-2 min-h-11 self-end font-body text-sm"><input type="checkbox" className="w-5 h-5 accent-[#cc0000]" checked={spec.dark} onChange={(e) => set({ dark: e.target.checked })} />The garment is coloured or dark</label>}
        </div>
        <fieldset className="min-w-0">
          <legend className={lab}>The same design with each method</legend>
          <ul className="flex flex-col">
            {a.rows.map((r) => (
              <li key={r.method}>
                <label className={`grid grid-cols-[1.25rem_minmax(0,8.5rem)_minmax(0,1fr)_auto] items-center gap-2 sm:gap-3 min-h-11 px-2 cursor-pointer font-body text-sm ${r.method === a.method ? "bg-brand-grey font-semibold" : ""}`}>
                  <input type="radio" name={`${id}-m`} className="w-5 h-5 accent-[#cc0000]" checked={r.method === a.method} onChange={() => setChosen(r.method)} />
                  <span>{r.label}{r.lowest ? <span className="block text-xs font-normal text-brand-black/70">Lowest price</span> : null}</span>
                  <span className="h-2.5 bg-black/5" aria-hidden="true"><span className={`block h-full rounded-r ${r.method === a.method ? "bg-brand-red" : "bg-brand-black/40"}`} style={{ width: `${r.pct}%` }} /></span>
                  <span className="tabular-nums">{r.each}</span>
                </label>
              </li>
            ))}
          </ul>
          {a.left_out && <p className="font-body text-xs text-brand-black/70 mt-2 px-2">{a.left_out}</p>}
        </fieldset>
        {a.next && <p className="font-body text-sm mt-4 border-l-4 border-brand-red pl-3">{a.next}</p>}
        <p className="mt-5 flex flex-wrap gap-3">
          <a data-bm="primary" href={a.design} className="inline-flex min-h-12 items-center px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark">Design yours</a>
          <a href={a.quote} className="inline-flex min-h-12 items-center px-6 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-sm hover:border-brand-red hover:text-brand-red">Get this as a quote</a>
        </p>
      </div>
    </section>
  );
}
