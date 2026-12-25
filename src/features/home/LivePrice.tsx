"use client";

import Link from "next/link";
import { useState } from "react";
import { ArrowRight } from "lucide-react";
import { useTenant } from "@/features/providers/TenantProvider";
import { PrintedGarment } from "@/features/garment/PrintedGarment";
import { useCurrency } from "@/lib/currency/context";
import { LIVE_QUICK, liveAnswer, liveColour, liveProducts, type HomeProduct } from "@/lib/tool-answers";

const MAX = 10_000;

/** The home page's opening: a product, its colour and a quantity, and the price of exactly that in the designer, live. The
 *  button opens the designer with the same choices, so the figure there is the figure here. */
export function LivePrice({ products, children }: { products: HomeProduct[]; children: React.ReactNode }) {
  const list = liveProducts(products);
  const { markup_pct: markup } = useTenant(); const { formatPrice } = useCurrency();
  const [type, setType] = useState(list[0]?.type), [colour, setColour] = useState(liveColour(list[0])), [qty, setQty] = useState(50), [text, setText] = useState("50");
  const p = list.find((x) => x.type === type) ?? list[0];
  if (!p) return <div className="max-w-3xl">{children}</div>;
  const a = liveAnswer(p, colour, qty, markup, formatPrice);
  const put = (n: number) => { setQty(n); setText(String(n)); };
  const chip = (on: boolean) => `min-h-11 min-w-11 px-2.5 sm:px-4 border font-subheading font-semibold text-base transition-colors ${on ? "bg-white text-brand-black border-white" : "border-white/35 text-white hover:border-white"}`;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] gap-x-12 items-center">
      <div className="lg:self-end">{children}</div>
      <div className="relative mx-auto w-full max-w-[17rem] sm:max-w-sm lg:max-w-none lg:row-span-2 aspect-square">
        <div className="zh-halftone" aria-hidden="true" />
        <PrintedGarment type={p.type} colour={a.hex} ink={a.ink} stitched={a.stitched} live className="zh-garment relative" label={`${a.name} with your logo on the front`} />
      </div>
      <section aria-labelledby="live-price" className="mt-2 lg:mt-8 lg:self-start" data-testid="live-price" data-app-tool="live">
        <h2 id="live-price" className="sr-only">Your price, live</h2>
        <div role="group" aria-label="Product" className="flex flex-wrap gap-2">
          {list.map((x) => <button key={x.type} type="button" aria-pressed={x.type === p.type} className={chip(x.type === p.type)} onClick={() => { setType(x.type); setColour(liveColour(x, colour)); }}>{x.short}</button>)}
        </div>
        <div role="group" aria-label="Colour" className="flex flex-wrap mt-3 -ml-1.5">
          {p.colours.map((c) => (
            <button key={c.color} type="button" aria-pressed={c.color === colour} aria-label={c.color} title={c.color} onClick={() => setColour(c.color)} className="grid place-items-center w-11 h-11">
              <span className={`block w-8 h-8 rounded-full border-2 ${c.color === colour ? "border-white ring-2 ring-white ring-offset-2 ring-offset-brand-black" : "border-white/45"}`} style={{ backgroundColor: c.color_hex }} />
            </button>
          ))}
        </div>
        <div role="group" aria-label="How many pieces" className="flex flex-wrap items-center gap-2 mt-3">
          {LIVE_QUICK.map((q) => <button key={q} type="button" aria-pressed={q === qty} className={chip(q === qty)} onClick={() => put(q)}>{q}</button>)}
          <label className="inline-flex items-center"><span className="sr-only">Another quantity</span>
            <input inputMode="numeric" value={text} onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 5); setText(v); if (Number(v) > 0) setQty(Math.min(MAX, Number(v))); }} onBlur={() => setText(String(qty))}
              className="w-[3.75rem] sm:w-20 min-h-11 px-1 bg-transparent border-b-2 border-white/60 text-white font-subheading font-semibold text-base text-center focus:border-white" /></label>
        </div>
        <div role="status" aria-live="polite" className="mt-5">
          <p className="font-subheading font-bold text-5xl sm:text-6xl leading-none tabular-nums"><span data-testid="live-each">{a.each}</span> <span className="text-lg font-semibold text-white/75">each</span></p>
          <p className="font-body text-white/80 mt-2"><strong className="text-white" data-testid="live-total">{a.total}</strong> {a.line}</p>
        </div>
        <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
          <Link data-bm="primary" href={a.href} data-testid="live-design"
            className="inline-flex min-h-14 shrink-0 items-center justify-center gap-2 px-8 py-2 text-center sm:whitespace-nowrap bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-base hover:bg-brand-red-dark transition-colors">{a.button} <ArrowRight className="w-4 h-4" aria-hidden="true" /></Link>
          <p className="font-body text-sm text-white/70">{a.delivery}</p>
        </div>
      </section>
    </div>
  );
}
