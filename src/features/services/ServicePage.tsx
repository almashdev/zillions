import { faq as faqLd, service as serviceLd, type Node, type Trail } from "@almash/kit/seo";
import { VizFaq } from "@almash/kit/seo-viz";
import "@/features/seo/viz";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { OfferBand } from "@/features/seo/OfferBand";
import { Crumbs, JsonLd } from "@/features/seo/JsonLd";
import { PriceCalc } from "@/features/tools/PriceCalc";
import { MethodChart } from "@/features/tools/MethodChart";
import { Art } from "@/features/seo/Art";
import { SITE, METHOD_LABEL } from "@/lib/site-seo";
import { FIT_WORDS, locationBySlug, methodBySlug } from "@/lib/seo/methods";
import { money, priceAt, productBySlug, shippingFacts, speedDays } from "@/lib/seo-pages";
import { screenBeatsDtf } from "@/lib/price-options";
import * as M from "@/lib/pricing/matrices";
import type { PrintMethod } from "@/types/database";
import type { ServiceCopy } from "./content";
import { siteService } from "@/features/seo/nodes";

const band = (a: number, b: number | null) => (b === null ? `${a.toLocaleString("en-CA")}+` : `${a} to ${b}`);
const SIZES = [["small", "Up to 5 x 5 in"], ["medium", "Up to 10 x 10 in"], ["large", "Up to 14 x 15 in"], ["xl", "Over 14 x 15 in"]] as const;

interface Rates { caption: string; note: string; head: string[]; rows: string[][] }
/** The price tables of a method as the checkout uses them, read when the page renders. */
function rates(m: PrintMethod): Rates[] {
  if (m === "screen_print") return [{ caption: "Print price per piece by ink colours", note: `For one place on the garment. Add ${money(M.SCREEN_PRINT_SETUP_PER_COLOR)} setup for each colour in each place, once per order.`, head: ["Pieces", ...[1, 2, 3, 4, 5, 6].map((n) => `${n} colour${n > 1 ? "s" : ""}`)], rows: M.SCREEN_PRINT_RATES.map((t) => [band(t.minQty, t.maxQty), ...[1, 2, 3, 4, 5, 6].map((n) => money(t.byColors[n]!))]) }];
  if (m === "embroidery") return [
    { caption: "Stitching price per piece by stitch count", note: `For one place on the garment. Above 10,000 stitches, add ${money(M.EMBROIDERY_RATE_PER_1K_ABOVE_10K)} a piece for each extra 1,000.`, head: ["Pieces", ...[5, 6, 7, 8, 9, 10].map((n) => `${n},000`)], rows: M.EMBROIDERY_RATES.map((t) => [band(t.minQty, t.maxQty), ...[5, 6, 7, 8, 9, 10].map((n) => money(t.byStitches[n * 1000]!))]) },
    { caption: "What else changes the price", note: "Digitizing is charged once for each design, size and place. A repeat order from your order page pays none.", head: ["Item", "Price"], rows: [["Digitizing, up to 8,000 stitches", money(M.EMBROIDERY_DIGITIZING_BASE)], ["Digitizing, each extra 1,000 stitches", money(M.EMBROIDERY_DIGITIZING_PER_1K_ABOVE_8K)], ...M.EMBROIDERY_THREAD_COLOR_SURCHARGE.map((t) => [`${band(t.minColors, t.maxColors)} thread colours`, t.surchargePerPiecePerLocation ? `${money(t.surchargePerPiecePerLocation)} a piece` : "Included"])] }];
  const sized = (rows: ReadonlyArray<{ minQty: number; maxQty: number | null; bySize: Readonly<Record<"small" | "medium" | "large" | "xl", number>> }>) => rows.map((t) => [band(t.minQty, t.maxQty), ...SIZES.map(([k]) => money(t.bySize[k]))]);
  const head = ["Pieces", ...SIZES.map(([, l]) => l)];
  if (m === "dtf") { const large = M.DTF_RATES_BY_SIZE.find((t) => t.minQty <= 50 && (t.maxQty ?? Infinity) >= 50)!.bySize.medium; return [
    { caption: "Print price per piece by size, one colour", note: "For one place on the garment. No setup fee.", head, rows: sized(M.DTF_RATES_BY_SIZE) },
    { caption: "How the colours change the price", note: "The example is a medium print on 50 pieces.", head: ["Colours", "Change", "Example"], rows: M.DTF_COLOR_MULTIPLIERS.map((c) => [c.maxColors === null ? "Full colour" : c.minColors === c.maxColors ? "1" : band(c.minColors, c.maxColors), c.multiplier === 1 ? "Base price" : `+${Math.round((c.multiplier - 1) * 100)}%`, money(large * c.multiplier)]) }]; }
  return [{ caption: "White and light garments, price per piece by size", note: "Full colour, one place on the garment, no setup fee.", head, rows: sized(M.DTG_RATES_BY_SIZE.light) },
    { caption: "Coloured and dark garments, price per piece by size", note: "These need a white layer under the colours.", head, rows: sized(M.DTG_RATES_BY_SIZE.colored) }];
}
const btn = "inline-flex min-h-12 items-center px-6 font-subheading font-semibold uppercase tracking-widest text-sm";

export function ServicePage({ c }: { c: ServiceCopy }) {
  const g = methodBySlug(c.guide)!; const x50 = priceAt(c.product, c.method, 50); const x1 = priceAt(c.product, c.method, 1); const label = METHOD_LABEL[c.method]!;
  const plural = c.method === "embroidery" ? "snapback hats" : c.method === "dtf" ? "hoodies" : "T-shirts";
  const std = speedDays()[1]!; const rush = speedDays()[2]!; const ship = shippingFacts(); const path = `/services/${c.slug}`;
  const trail: Trail = [["Home", "/"], ["Decoration methods", "/services"], [g.name]];
  const beat = screenBeatsDtf("t-shirt", 1);
  const faqs = [
    { question: `How much does ${label} cost?`, answer: `50 ${plural} with ${label} cost ${money(x50.total)} before tax, ${money(x50.perPieceAllIn)} a piece, garment and setup included. One piece alone is ${money(x1.total)}.` },
    ...c.faqs,
    ...(c.method === "screen_print" && beat ? [{ question: "When is screen printing the cheapest choice?", answer: `For a one colour design up to 10 inches wide on T-shirts, screen printing costs less than DTF from ${beat} pieces. With more colours you need a larger order, because each colour adds a screen.` }] : []),
    { question: `How long does ${label} take?`, answer: `${std.days[0]} to ${std.days[1]} business days from the day you order at standard speed, and ${rush.days[0]} to ${rush.days[1]} with rush. We print only after you approve the proof.` }
  ];
  const svc: Node = siteService(serviceLd(SITE, { name: `Custom ${label}`, path, description: c.lead, serviceType: "Custom apparel decoration", fromPriceCents: Math.round(priceAt(c.product, c.method, 1000).perPieceAllIn * 100) }));
  return (
    <StorefrontLayout>
      <JsonLd path={path} trail={trail} nodes={[svc, faqLd(faqs)]} />
      <section className="bg-brand-black text-white border-t-4 border-brand-red">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-12 grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)] gap-8 lg:gap-12 items-center">
          <div>
            <Crumbs trail={trail} dark />
            <h1 className="font-display text-5xl lg:text-6xl tracking-wide leading-none mb-4">{c.h1}</h1>
            <p className="font-body text-lg text-white/80 max-w-xl">{c.lead}</p>
            <p className="font-body mt-4"><strong className="font-subheading text-3xl">{money(x50.perPieceAllIn)}</strong> a piece for 50 {plural}, garment and setup included.</p>
            <Art product={c.product} method={c.method} placement={c.method === "embroidery" ? "hat-front" : "center-chest"} className="hidden lg:block mt-6 max-w-xs mx-auto" />
          </div>
          <PriceCalc type={c.product} method={c.method} pickProduct heading={`Price your ${label === "embroidery" ? "embroidery" : "order"}`} />
        </div>
      </section>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 flex flex-col gap-14">
        <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="border border-brand-grey-dark p-6"><h2 className="text-3xl mb-4">Pick it for</h2><ul className="font-body flex flex-col gap-3">{c.best.map((b) => <li key={b} className="flex gap-3"><span aria-hidden="true" className="text-green-700 font-bold">+</span>{b}</li>)}</ul></div>
          <div className="border border-brand-grey-dark p-6"><h2 className="text-3xl mb-4">Pick something else for</h2><ul className="font-body flex flex-col gap-3">{c.avoid.map((b) => <li key={b} className="flex gap-3"><span aria-hidden="true" className="text-brand-red font-bold">x</span>{b}</li>)}</ul></div>
        </section>
        <section>
          <h2 className="text-3xl mb-6">How it is made</h2>
          <ol className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">{c.steps.map(([h, t], i) => <li key={h} className="border-t-4 border-brand-black pt-3"><span className="font-display text-3xl text-brand-red" aria-hidden="true">{i + 1}</span><h3 className="text-xl">{h}</h3><p className="font-body text-sm text-brand-black/80 mt-1">{t}</p></li>)}</ol>
        </section>
        <section>
          <h2 className="text-3xl mb-2">How it wears and which fabric it suits</h2>
          <p className="font-body text-brand-black/80 mb-5">{g.feel} {g.durability}</p>
          <ul className="grid grid-cols-1 md:grid-cols-3 gap-4">{([["Cotton", "cotton"], ["Cotton and polyester blends", "blend"], ["Polyester", "poly"]] as const).map(([n, k]) => (
            <li key={k} className="bg-brand-grey p-4"><h3 className="text-lg">{n}: {FIT_WORDS[g.fit[k]]}</h3><span aria-hidden="true" className="flex gap-1 my-2">{[1, 2, 3].map((i) => <span key={i} className={`h-2 flex-1 ${i <= { great: 3, good: 2, limited: 1 }[g.fit[k]] ? "bg-brand-red" : "bg-brand-black/15"}`} />)}</span><p className="font-body text-sm">{g.fitNote[k]}</p></li>))}</ul>
        </section>
        <section>
          <h2 className="text-3xl mb-2">The price tables</h2>
          <p className="font-body text-brand-black/80 mb-6">These are the decoration prices the checkout charges, in Canadian dollars before tax. The garment is added on top: a T-shirt is {money(M.GARMENT_BASE_PRICES["t-shirt"]!)}, a hoodie {money(M.GARMENT_BASE_PRICES.hoodie!)}, a snapback hat {money(M.GARMENT_BASE_PRICES["hat-snapback"]!)}.</p>
          <div className="flex flex-col gap-8">{rates(c.method).map((t) => (
            <div key={t.caption}><h3 className="text-xl mb-2">{t.caption}</h3>
              <div role="region" aria-label={t.caption} tabIndex={0} className="overflow-x-auto"><table className={`stack-table ${t.head.length > 3 ? "stack-grid" : ""} w-full border-collapse font-body text-sm tabular-nums`}><thead><tr className="bg-brand-black text-white">{t.head.map((h, i) => <th key={h} scope="col" className={`px-3 py-3 font-semibold ${i ? "text-right" : "text-left"}`}>{h}</th>)}</tr></thead>
                <tbody>{t.rows.map((r) => <tr key={r[0]} className="border-b border-brand-grey-dark odd:bg-brand-grey">{r.map((v, i) => i ? <td key={i} data-l={t.head[i]} className="px-3 py-3 text-right whitespace-nowrap">{v}</td> : <th key={i} scope="row" className="px-3 py-3 text-left font-semibold">{v}</th>)}</tr>)}</tbody></table></div>
              <p className="font-body text-sm text-brand-black/70 mt-2">{t.note}</p></div>))}</div>
        </section>
        {c.method !== "embroidery" && <section><h2 className="text-3xl mb-4">Against the other methods</h2><MethodChart colours={c.method === "screen_print" ? 1 : 7} />
          {c.method === "screen_print" && beat ? <p className="font-body mt-3">For a one colour design, screen printing costs less than DTF from {beat} pieces.</p> : null}</section>}
        <section>
          <h2 className="text-3xl mb-4">Where it goes and what it goes on</h2>
          <ul className="flex flex-wrap gap-2 font-body">
            {c.placements.map((s) => { const l = locationBySlug(s)!; return <li key={s}><a className="inline-flex min-h-11 items-center px-4 border border-brand-grey-dark hover:border-brand-red" href={`/placement/${s}`}>{l.name}</a></li>; })}
            {c.products.map((s) => <li key={s}><a className="inline-flex min-h-11 items-center px-4 bg-brand-grey hover:bg-brand-grey-dark" href={`/decoration/${c.guide}/${s}`}>{g.name} on {productBySlug(s)!.plural}</a></li>)}
          </ul>
        </section>
        <VizFaq items={faqs} />
        <section className="bg-brand-grey p-6 flex flex-wrap items-center justify-between gap-4">
          <p className="font-body max-w-xl">Delivery takes {std.days[0]} to {std.days[1]} business days. Shipping in Canada is {money(ship.flat)}, free from {money(ship.freeFrom)}. Not sure this is the right method?</p>
          <p className="flex flex-wrap gap-3"><a href="/tools/method-picker" className={`${btn} bg-brand-black text-white hover:bg-brand-red`}>Pick a method</a><a href={`/quote?product=${c.product}&method=${c.method}`} className={`${btn} border border-brand-black hover:border-brand-red hover:text-brand-red`}>Get a quote</a></p>
        </section>
      </div>
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pb-12"><OfferBand /></div>
    </StorefrontLayout>
  );
}
