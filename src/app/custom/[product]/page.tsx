import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { faq as faqLd, service as serviceLd } from "@almash/kit/seo";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { ProductCard } from "@/features/catalog/ProductCard";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { OfferBand } from "@/features/seo/OfferBand";
import { Art } from "@/features/seo/Art";
import { siteService } from "@/features/seo/nodes";
import { MethodChart } from "@/features/tools/MethodChart";
import { PriceCalc } from "@/features/tools/PriceCalc";
import { linkSection } from "@/features/seo/viz";
import { VizBoard, VizFaq } from "@almash/kit/seo-viz";
import { call } from "@/server/db";
import { siteData } from "@/server/settings";
import { bundleList } from "@/lib/bundles";
import { dynamicMeta, fit, sayWithin } from "@/lib/pages";
import { METHOD_SLUG, SITE } from "@/lib/site-seo";
import { costSlug, fromPrice, METHOD_LABEL, METHOD_NOTES, money, placeNamed, productBySlug, shippingFacts, speedDays } from "@/lib/seo-pages";
import type { Product } from "@/types/database";

// The national page of a product: /custom/<product>. Hub of its cost pages and of its place pages.
interface Props { params: Promise<{ product: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = productBySlug((await params).product);
  if (!p) return { title: "Page not found", robots: { index: false, follow: false } };
  await siteData();
  const f = fromPrice(p, 50);
  return dynamicMeta({ path: `/custom/${p.slug}`, title: fit(`Custom ${p.plural.replace(/(^| )[a-z]/g, (c) => c.toUpperCase())}, No Minimum Order`, 49),
    description: sayWithin(`Custom ${p.plural} with ${p.methods.map((m) => METHOD_LABEL[m]).join(", ")}. From ${money(f.perPiece)} a piece at 50 pieces, setup included. Design online, shipped across Canada.`) });
}

export default async function CustomProduct({ params }: Props) {
  const p = productBySlug((await params).product);
  if (!p) notFound();
  const [data, list, places] = await Promise.all([siteData(), call<{ rows: Product[] }>("products_list", { type: p.type, limit: 8 }), call<Array<{ slug: string; name: string }>>("seo_places")]);
  const path = `/custom/${p.slug}`;
  const trail = [["Home", "/"], ["Custom merch", "/custom"], [`Custom ${p.plural}`]] as const;
  const from = [12, 50, 100].map((q) => ({ q, ...fromPrice(p, q) }));
  const ship = shippingFacts();
  const speeds = speedDays();
  const packs = bundleList(data.settings.bundles).filter((b) => b.items.some((i) => i.type === p.type));
  const faqs = [
    { question: `How much do custom ${p.plural} cost?`, answer: `From ${from.map((f) => `${money(f.perPiece)} a piece at ${f.q} pieces (${METHOD_LABEL[f.method]})`).join(", ")}. Setup is included in those figures; tax and shipping are added at checkout.` },
    { question: `Is there a minimum order for custom ${p.plural}?`, answer: `No. You can order a single ${p.singular}: with ${METHOD_LABEL[fromPrice(p, 1).method]} it costs ${money(fromPrice(p, 1).perPiece)}, setup included. The price a piece drops as the quantity grows.` },
    { question: `How long do custom ${p.plural} take?`, answer: speeds.map((s) => `${s.label}: ${s.days[0]} to ${s.days[1]} business days`).join(". ") + ", from the order to your door." },
    { question: `Which decoration methods work on ${p.plural}?`, answer: `${p.methods.map((m) => METHOD_LABEL[m]).join(", ")}. The cheapest at 50 pieces is ${METHOD_LABEL[from[1]!.method]}.` },
    { question: `What does shipping cost?`, answer: `${money(ship.flat)} flat in Canada, and free on orders of ${money(ship.freeFrom)} or more.` }
  ];
  return (
    <StorefrontLayout>
      <JsonLd path={path} trail={trail} nodes={[siteService(serviceLd(SITE, { name: `Custom ${p.plural}`, path, serviceType: "Custom apparel decoration", areaServed: ["Canada"], fromPriceCents: Math.round(from[2]!.perPiece * 100), currency: "CAD" })), faqLd(faqs)]} />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <Crumbs trail={trail} />
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)] gap-6 lg:gap-10 items-start mb-10">
          <div className="min-w-0">
            <h1 className="font-display text-4xl sm:text-5xl tracking-wide leading-none mb-4">Custom {p.plural}</h1>
            <p className="font-body text-lg">Add your logo or artwork to {p.plural} with {p.methods.map((m) => METHOD_LABEL[m]).join(", ")}. From <strong>{money(from[1]!.perPiece)} a piece at 50 pieces</strong> with {METHOD_LABEL[from[1]!.method]}, setup included. There is no minimum: one piece costs {money(fromPrice(p, 1).perPiece)}.</p>
            <ul className="mt-4 grid grid-cols-3 gap-2">{from.map((f) => <li key={f.q} className="bg-brand-grey p-3"><span className="block font-subheading text-xl font-bold">{money(f.perPiece)}</span><span className="block font-body text-sm">a piece at {f.q}</span></li>)}</ul>
            <Art product={p.type} method={from[1]!.method} className="hidden lg:block mt-6 max-w-xs mx-auto" />
          </div>
          <PriceCalc type={p.type} method={from[1]!.method} heading="Price for your quantity" />
        </div>
        {list.rows.length > 0 && (<>
          <h2 className="text-3xl mb-4">{p.plural.charAt(0).toUpperCase() + p.plural.slice(1)} you can customise</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-10">{list.rows.map((x) => <ProductCard key={x.id} product={x} />)}</div>
        </>)}
        <section className="my-10"><h2 className="text-3xl mb-4">Every method, by quantity</h2><MethodChart type={p.type} />
          <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">{p.methods.map((m) => <li key={m}><a href={`/cost/${costSlug(p)}/${METHOD_SLUG[m]}/50`} className="block h-full border border-brand-grey-dark p-4 hover:border-brand-red"><span className="block font-subheading text-xl font-semibold">{METHOD_LABEL[m]!.replace(/^./, (c) => c.toUpperCase())}</span><span className="block font-body text-sm text-brand-black/80 mt-1">{METHOD_NOTES[m].best} {METHOD_NOTES[m].setup}</span><span className="block font-body text-sm underline underline-offset-2 mt-2">Price guide for {p.plural}</span></a></li>)}</ul></section>
        {packs.length > 0 && <section className="my-10"><h2 className="text-3xl mb-3">Bundles with {p.plural}</h2>
          <ul className="font-body flex flex-col">{packs.map((b) => <li key={b.id}><a href="/bundles" className="inline-flex min-h-11 items-center underline underline-offset-2 hover:text-brand-red">{b.name}: {b.pieces} pieces for {money(b.price)}</a></li>)}</ul></section>}
        <VizFaq items={faqs} />
        <div className="mt-8"><VizBoard idPrefix="vzl" sections={places.length ? [linkSection("ships", `Custom ${p.plural} shipped to`, places.slice(0, 60).map((pl) => ({ href: `/custom/${p.slug}/${pl.slug}`, label: `Custom ${p.plural} in ${placeNamed(pl).name}` })))] : []} /></div>
        <OfferBand />
      </div>
    </StorefrontLayout>
  );
}
