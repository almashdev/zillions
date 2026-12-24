import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { faq as faqLd } from "@almash/kit/seo";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { Art } from "@/features/seo/Art";
import { PriceCalc } from "@/features/tools/PriceCalc";
import { linkSection, priceSection } from "@/features/seo/viz";
import { VizBoard, VizFaq } from "@almash/kit/seo-viz";
import { siteData } from "@/server/settings";
import { dynamicMeta } from "@/lib/pages";
import { METHOD_SLUG, SLUG_METHOD } from "@/lib/site-seo";
import { ASSUMPTION, bandTable, costSlug, gate, METHOD_LABEL, METHOD_NOTES, money, priceAt, PRODUCT_TYPES, QTY_BANDS, shippingFacts, speedDays } from "@/lib/seo-pages";

// ZI6 cost pages: /cost/custom-<product>/<decoration>/<qty>. The price is the same everywhere in Canada, so the page
// takes no place. Generated on demand from one settings read; an unknown product, method or quantity answers 404.
interface Props { params: Promise<{ product: string; decoration: string; qty: string }> }
function resolve(a: { product: string; decoration: string; qty: string }) {
  const p = PRODUCT_TYPES.find((x) => costSlug(x) === a.product);
  const method = SLUG_METHOD[a.decoration];
  const qty = QTY_BANDS.find((q) => String(q) === a.qty);
  return p && method && qty && p.methods.includes(method) ? { p, method, qty } : null;
}
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const r = resolve(await params);
  if (!r) return { title: "Page not found", robots: { index: false, follow: false } };
  await siteData();
  const x = priceAt(r.p.type, r.method, r.qty);
  return dynamicMeta({ path: `/cost/${costSlug(r.p)}/${METHOD_SLUG[r.method]}/${r.qty}`, title: `${r.qty} ${cap(r.p.plural)}, ${cap(METHOD_LABEL[r.method]!)} Cost`,
    description: `${r.qty} custom ${r.p.plural} with ${METHOD_LABEL[r.method]} cost ${money(x.total)} before tax: ${money(x.unit)} a piece${x.setup > 0 ? ` plus ${money(x.setup)} setup` : " with no setup fee"}. See every quantity band.`.slice(0, 160) });
}

export default async function CostPage({ params }: Props) {
  const r = resolve(await params);
  if (!r) notFound();
  await siteData();
  const { p, method, qty } = r;
  const label = METHOD_LABEL[method]!;
  const x = priceAt(p.type, method, qty);
  const rows = bandTable(p.type, method);
  const next = rows.find((b) => b.quantity > qty);
  const ship = shippingFacts();
  const speeds = speedDays();
  const rush = priceAt(p.type, method, qty, "rush");
  const path = `/cost/${costSlug(p)}/${METHOD_SLUG[method]}/${qty}`;
  const trail = [["Home", "/"], ["Price guides", "/cost"], [`${qty} ${p.plural}, ${label}`]] as const;
  const hat = p.type.startsWith("hat");
  const art = { product: p.type, method, placement: hat ? "hat-front" : p.type === "tote-bag" ? "tote-front" : method === "embroidery" || p.type === "polo" || p.type === "jacket" ? "left-chest" : "center-chest" };
  const shipsFree = x.total >= ship.freeFrom;
  const faqs = [
    { question: `How much do ${qty} custom ${p.plural} cost with ${label}?`, answer: `${money(x.total)} before tax and shipping: ${money(x.unit)} a piece${x.setup > 0 ? ` plus a one-time setup of ${money(x.setup)}` : ", with no setup fee"}. That is ${money(x.perPieceAllIn)} a piece all in, for ${ASSUMPTION[method]}.` },
    ...(next ? [{ question: `Is it cheaper per piece to order ${next.quantity} instead of ${qty}?`, answer: next.perPieceAllIn < x.perPieceAllIn ? `Yes. At ${next.quantity} pieces the all-in price is ${money(next.perPieceAllIn)} a piece, ${money(Math.round((x.perPieceAllIn - next.perPieceAllIn) * 100) / 100)} less than at ${qty}.` : `The all-in price at ${next.quantity} pieces is ${money(next.perPieceAllIn)} a piece, the same band as ${qty}.` }] : []),
    { question: `What does shipping cost on this order?`, answer: shipsFree ? `Nothing. Orders of ${money(ship.freeFrom)} or more ship free in Canada, and this order is ${money(x.total)}.` : `${money(ship.flat)} flat in Canada. Orders of ${money(ship.freeFrom)} or more ship free; this order is ${money(x.total)}.` },
    { question: `How much more is a rush order?`, answer: `This order at rush speed is ${money(rush.total)}, ${money(Math.round((rush.total - x.total) * 100) / 100)} more than standard, and arrives in ${speeds[2]!.days[0]} to ${speeds[2]!.days[1]} business days in place of ${speeds[1]!.days[0]} to ${speeds[1]!.days[1]}.` }
  ];
  // page-specific facts on this page: unit, setup, total, all-in, garment, decoration, 7 bands, shipping, rush, 3 speeds
  const indexable = gate({ facts: 6 + rows.length + 2 + speeds.length, hasPrice: x.total > 0 });
  if (!indexable) notFound();
  return (
    <StorefrontLayout>
      <JsonLd path={path} trail={trail} nodes={[faqLd(faqs)]} />
      <article className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Crumbs trail={trail} />
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] gap-6 lg:gap-10 items-start mb-8">
          <div className="min-w-0">
            <h1 className="font-display text-4xl sm:text-5xl tracking-wide leading-none mb-4">What {qty.toLocaleString("en-CA")} custom {p.plural} cost with {label}</h1>
            <p className="font-body text-lg"><strong>{money(x.total)}</strong> before tax for {qty.toLocaleString("en-CA")} {p.plural}, or {money(x.perPieceAllIn)} a piece all in: {money(x.unit)} each{x.setup > 0 ? <> plus a one-time setup of {money(x.setup)}</> : <> with no setup fee</>}. The figure is for {ASSUMPTION[method]} at standard speed.</p>
            <Art {...art} className="hidden lg:block mt-6 max-w-xs mx-auto" />
          </div>
          <PriceCalc type={p.type} method={method} quantity={qty} heading="Change the order" />
        </div>
        <VizBoard sections={[
          priceSection("price", "Price by quantity", rows, `Custom ${p.plural} with ${label}: price by quantity (CAD, before tax)`, { current: qty }),
          { id: "make-up", heading: "What makes up the price", icon: "receipt", paras: [`Each piece is ${money(x.garment)} for the blank ${p.singular} and ${money(x.decoration)} for the decoration at this quantity. ${METHOD_NOTES[method].priced} ${METHOD_NOTES[method].setup}`, METHOD_NOTES[method].best],
            stats: [{ value: money(x.garment), unit: "a piece", label: `Blank ${p.singular}`, icon: "bag" }, { value: money(x.decoration), unit: "a piece", label: "Decoration", icon: "palette" }, { value: x.setup > 0 ? money(x.setup) : "None", label: "One-time setup", icon: "wrench" }, { value: money(x.perPieceAllIn), unit: "a piece", label: "All in", icon: "dollar" }] },
          { id: "time", heading: "Delivery time and shipping", icon: "truck",
            paras: [...speeds.map((s) => `${s.label}: ${s.days[0]} to ${s.days[1]} business days to your door${s.tier === "rush" ? `, ${money(rush.total)} for this order` : ""}.`), `Shipping in Canada is ${money(ship.flat)} flat, and free on orders of ${money(ship.freeFrom)} or more. ${shipsFree ? "This order ships free." : `This order is ${money(Math.round((ship.freeFrom - x.total) * 100) / 100)} short of free shipping.`}`, "Sales tax is added at checkout for the province you ship to."],
            stats: [...speeds.map((s) => ({ value: `${s.days[0]} to ${s.days[1]}`, unit: "days", label: `${s.label} delivery`, icon: "clock" })), { value: money(ship.flat), unit: "flat", label: `Shipping, free from ${money(ship.freeFrom)}`, icon: "truck" }] }
        ]} />
        <p className="my-8 flex flex-wrap gap-3">
          <a data-bm="primary" href={`/catalog?type=${p.type}`} className="inline-flex h-12 items-center px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark">Design your {p.plural}</a>
          <a href={`/quote?product=${p.type}&method=${method}&qty=${qty}`} className="inline-flex h-12 items-center px-6 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-sm hover:border-brand-red hover:text-brand-red">Get a quote for {qty} {p.plural}</a>
        </p>
        <VizFaq items={faqs} />
        <div className="mt-8"><VizBoard idPrefix="vzl" sections={[
          linkSection("qty", `Other quantities of ${p.plural} with ${label}`, QTY_BANDS.filter((q) => q !== qty).map((q) => ({ href: `/cost/${costSlug(p)}/${METHOD_SLUG[method]}/${q}`, label: `Cost of ${q.toLocaleString("en-CA")} ${p.plural}` }))),
          linkSection("ways", `Other ways to decorate ${p.plural}`, [...p.methods.filter((m) => m !== method).map((m) => ({ href: `/cost/${costSlug(p)}/${METHOD_SLUG[m]}/${qty}`, label: `${qty} ${p.plural} with ${METHOD_LABEL[m]}` })),
            { href: `/custom/${p.slug}`, label: `Custom ${p.plural}: overview` }, { href: `/services/${METHOD_SLUG[method]}`, label: `About ${label}` }])
        ]} /></div>
      </article>
    </StorefrontLayout>
  );
}
