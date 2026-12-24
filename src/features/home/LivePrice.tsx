"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { ArrowRight } from "lucide-react";
import { useTenant } from "@/features/providers/TenantProvider";
import { PrintedGarment } from "@/features/garment/PrintedGarment";
import { useCurrency } from "@/lib/currency/context";
import { inkOn } from "@/lib/editor/sides";
import { getExpectedDeliveryRange } from "@/lib/pricing/engine";
import { DESIGN_START, priceLine, startSize } from "@/lib/pricing/line";
import { METHOD_LABEL, PRODUCT_TYPES } from "@/lib/site-seo";
import type { PrintMethod, ProductType } from "@/types/database";

export interface HomeProduct { slug: string; type: ProductType; methods: PrintMethod[]; colours: Array<{ color: string; color_hex: string }> }
const SHORT: Record<string, string> = { "t-shirt": "T-shirt", hoodie: "Hoodie", crewneck: "Crewneck", "hat-snapback": "Hat", "tote-bag": "Tote bag" };
const QUICK = [12, 24, 50, 100, 250];
const MAX = 10_000;

/** The method a product is usually made with: the first one the site recommends for it that this product offers. */
const usual = (p: HomeProduct): PrintMethod => PRODUCT_TYPES.find((x) => x.type === p.type)?.methods.find((m) => p.methods.includes(m)) ?? p.methods[0] ?? "screen_print";
const plural = (type: string, n: number) => { const p = PRODUCT_TYPES.find((x) => x.type === type); return (n === 1 ? p?.singular : p?.plural) ?? "pieces"; };

/** The home page's opening: a product, its colour and a quantity, and the price of exactly that in the designer, live. The
 *  button opens the designer with the same choices, so the figure there is the figure here. */
export function LivePrice({ products, children }: { products: HomeProduct[]; children: React.ReactNode }) {
  const list = products.filter((p) => SHORT[p.type]);
  const { markup_pct: markup } = useTenant(); const { formatPrice } = useCurrency();
  const firstColour = (p: HomeProduct | undefined) => (p?.colours.find((c) => /^(bright |classic )?red$/i.test(c.color)) ?? p?.colours[0])?.color ?? "";
  const [type, setType] = useState(list[0]?.type), [colour, setColour] = useState(firstColour(list[0])), [qty, setQty] = useState(50), [text, setText] = useState("50");
  const p = list.find((x) => x.type === type) ?? list[0];
  const method = p ? usual(p) : "screen_print";
  const at = useMemo(() => (q: number) => {
    const l = priceLine({ product_type: p?.type ?? "t-shirt", variants: (p?.colours ?? []).map((c) => ({ ...c, sizes: [], images: [] })) }, { ...DESIGN_START, printSize: startSize(method), color: colour, sizes: { M: q }, printMethod: method, locations: ["front"] }, markup);
    return { each: l.lineTotalCents / q / 100, total: l.lineTotalCents / 100 };
  }, [p, colour, method, markup]);
  if (!p) return <div className="max-w-3xl">{children}</div>;
  const hex = p.colours.find((c) => c.color === colour)?.color_hex ?? "#FFFFFF", now = at(qty), more = QUICK.find((q) => q > qty && at(q).each < now.each), [d0, d1] = getExpectedDeliveryRange(DESIGN_START.speedTier);
  const put = (n: number) => { setQty(n); setText(String(n)); };
  const chip = (on: boolean) => `min-h-11 min-w-11 px-2.5 sm:px-4 border font-subheading font-semibold text-base transition-colors ${on ? "bg-white text-brand-black border-white" : "border-white/35 text-white hover:border-white"}`;
  const name = `${colour} ${plural(p.type, 1)}`;
  return (
    <div className="grid lg:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)] lg:grid-rows-[auto_1fr] gap-x-12 items-center">
      <div className="lg:self-end">{children}</div>
      <div className="relative mx-auto w-full max-w-[17rem] sm:max-w-sm lg:max-w-none lg:row-span-2 aspect-square">
        <div className="zh-halftone" aria-hidden="true" />
        <PrintedGarment type={p.type} colour={hex} ink={inkOn(hex, "#FFFFFF")} stitched={method === "embroidery"} live className="zh-garment relative" label={`${name} with your logo on the front`} />
      </div>
      <section aria-labelledby="live-price" className="mt-2 lg:mt-8 lg:self-start" data-testid="live-price">
        <h2 id="live-price" className="sr-only">Your price, live</h2>
        <div role="group" aria-label="Product" className="flex flex-wrap gap-2">
          {list.map((x) => <button key={x.type} type="button" aria-pressed={x.type === p.type} className={chip(x.type === p.type)} onClick={() => { setType(x.type); setColour(x.colours.find((c) => c.color === colour)?.color ?? firstColour(x)); }}>{SHORT[x.type]}</button>)}
        </div>
        <div role="group" aria-label="Colour" className="flex flex-wrap mt-3 -ml-1.5">
          {p.colours.map((c) => (
            <button key={c.color} type="button" aria-pressed={c.color === colour} aria-label={c.color} title={c.color} onClick={() => setColour(c.color)} className="grid place-items-center w-11 h-11">
              <span className={`block w-8 h-8 rounded-full border-2 ${c.color === colour ? "border-white ring-2 ring-white ring-offset-2 ring-offset-brand-black" : "border-white/45"}`} style={{ backgroundColor: c.color_hex }} />
            </button>
          ))}
        </div>
        <div role="group" aria-label="How many pieces" className="flex flex-wrap items-center gap-2 mt-3">
          {QUICK.map((q) => <button key={q} type="button" aria-pressed={q === qty} className={chip(q === qty)} onClick={() => put(q)}>{q}</button>)}
          <label className="inline-flex items-center"><span className="sr-only">Another quantity</span>
            <input inputMode="numeric" value={text} onChange={(e) => { const v = e.target.value.replace(/\D/g, "").slice(0, 5); setText(v); if (Number(v) > 0) setQty(Math.min(MAX, Number(v))); }} onBlur={() => setText(String(qty))}
              className="w-[3.75rem] sm:w-20 min-h-11 px-1 bg-transparent border-b-2 border-white/60 text-white font-subheading font-semibold text-base text-center focus:border-white" /></label>
        </div>
        <div role="status" aria-live="polite" className="mt-5">
          <p className="font-subheading font-bold text-5xl sm:text-6xl leading-none tabular-nums"><span data-testid="live-each">{formatPrice(now.each)}</span> <span className="text-lg font-semibold text-white/75">each</span></p>
          <p className="font-body text-white/80 mt-2"><strong className="text-white" data-testid="live-total">{formatPrice(now.total)}</strong> for {qty.toLocaleString("en-CA")} {plural(p.type, qty)} with {method === "embroidery" ? "an embroidered logo" : `a one-colour logo, ${METHOD_LABEL[method]}`}. Setup included, before tax.{more ? ` At ${more}, ${formatPrice(at(more).each)} each.` : ""}</p>
        </div>
        <div className="mt-5 flex flex-col sm:flex-row sm:items-center gap-3 sm:gap-5">
          <Link data-bm="primary" href={`/product/${p.slug}?${new URLSearchParams({ color: colour, qty: String(qty), method })}`} data-testid="live-design"
            className="inline-flex min-h-14 shrink-0 items-center justify-center gap-2 px-8 whitespace-nowrap bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-base hover:bg-brand-red-dark transition-colors">Design this {SHORT[p.type]!.toLowerCase().replace("t-shirt", "T-shirt")} <ArrowRight className="w-4 h-4" aria-hidden="true" /></Link>
          <p className="font-body text-sm text-white/70">At your door in {d0} to {d1} business days. Faster speeds are in the designer.</p>
        </div>
      </section>
    </div>
  );
}
