import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { faq as faqLd, service as serviceLd } from "@almash/kit/seo";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { ProductCard } from "@/features/catalog/ProductCard";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { linkSection, priceSection } from "@/features/seo/viz";
import { VizBoard, VizFaq } from "@almash/kit/seo-viz";
import { call } from "@/server/db";
import { siteData } from "@/server/settings";
import { dynamicMeta } from "@/lib/pages";
import { METHOD_SLUG, SITE } from "@/lib/site-seo";
import { ASSUMPTION, bandTable, costSlug, fromPrice, gate, METHOD_LABEL, METHOD_NOTES, money, productBySlug, shippingFacts, speedDays } from "@/lib/seo-pages";
import type { Product } from "@/types/database";

// The national page of a product: /custom/<product>. Hub of its cost pages and of the place pages that pass the gate.
interface Props { params: Promise<{ product: string }> }

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const p = productBySlug((await params).product);
  if (!p) return { title: "Page not found", robots: { index: false, follow: false } };
  await siteData();
  const f = fromPrice(p, 50);
  return dynamicMeta({ path: `/custom/${p.slug}`, title: `Custom ${p.plural.charAt(0).toUpperCase() + p.plural.slice(1)} in Canada`,
    description: `Custom ${p.plural} with ${p.methods.map((m) => METHOD_LABEL[m]).join(", ")}. From ${money(f.perPiece)} a piece at 50 pieces, setup included. Design online, shipped across Canada.`.slice(0, 160) });
}

export default async function CustomProduct({ params }: Props) {
  const p = productBySlug((await params).product);
  if (!p) notFound();
  const [, list, places] = await Promise.all([siteData(), call<{ rows: Product[] }>("products_list", { type: p.type, limit: 8 }), call<Array<{ slug: string; name: string; has_carrier: boolean; has_facts: boolean }>>("seo_places")]);
  const path = `/custom/${p.slug}`;
  const trail = [["Home", "/"], ["Custom merch", "/custom"], [`Custom ${p.plural}`]] as const;
  const from = [12, 50, 100].map((q) => ({ q, ...fromPrice(p, q) }));
  const ship = shippingFacts();
  const speeds = speedDays();
  const faqs = [
    { question: `How much do custom ${p.plural} cost?`, answer: `From ${from.map((f) => `${money(f.perPiece)} a piece at ${f.q} pieces (${METHOD_LABEL[f.method]})`).join(", ")}. Setup is included in those figures; tax and shipping are added at checkout.` },
    { question: `How long do custom ${p.plural} take?`, answer: speeds.map((s) => `${s.label}: ${s.days[0]} to ${s.days[1]} business days`).join(". ") + ". Shipping time is added to production time." },
    { question: `Which decoration methods work on ${p.plural}?`, answer: `${p.methods.map((m) => METHOD_LABEL[m]).join(", ")}. The cheapest at 50 pieces is ${METHOD_LABEL[from[1]!.method]}.` },
    { question: `What does shipping cost?`, answer: `${money(ship.flat)} flat in Canada, and free on orders of ${money(ship.freeFrom)} or more.` }
  ];
  // only places that pass the gate are linked from this indexed page
  const gated = places.filter((pl) => pl.has_carrier && pl.has_facts);
  if (!gate({ facts: 3 + speeds.length + p.methods.length + 2, hasPrice: true })) notFound();
  return (
    <StorefrontLayout>
      <JsonLd path={path} trail={trail} nodes={[serviceLd(SITE, { name: `Custom ${p.plural}`, path, serviceType: "Custom apparel decoration", areaServed: ["Canada"], fromPriceCents: Math.round(from[2]!.perPiece * 100), currency: "CAD" }), faqLd(faqs)]} />
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Crumbs trail={trail} />
        <h1 className="font-display text-5xl tracking-widest mb-4">Custom {p.plural}</h1>
        <p className="font-body text-lg mb-6">Add your logo or artwork to {p.plural} with {p.methods.map((m) => METHOD_LABEL[m]).join(", ")}. From <strong>{money(from[1]!.perPiece)} a piece at 50 pieces</strong> with {METHOD_LABEL[from[1]!.method]}, setup included. You see the price for your exact order while you design.</p>
        <VizBoard sections={[{ id: "from", heading: `What custom ${p.plural} cost`, icon: "dollar", paras: [`From ${money(from[1]!.perPiece)} a piece at 50 pieces with ${METHOD_LABEL[from[1]!.method]}, setup included.`], stats: from.map((f) => ({ value: money(f.perPiece), unit: "a piece", label: `At ${f.q} pieces`, key: true })) }]} />
        {list.rows.length > 0 && (<>
          <h2 className="text-3xl mb-4">{p.plural.charAt(0).toUpperCase() + p.plural.slice(1)} you can customise</h2>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-10">{list.rows.map((x) => <ProductCard key={x.id} product={x} />)}</div>
        </>)}
        <div className="my-10"><VizBoard idPrefix="vzm" sections={p.methods.map((m) => priceSection(`m-${m}`, `${p.plural.charAt(0).toUpperCase() + p.plural.slice(1)} with ${METHOD_LABEL[m]}`, bandTable(p.type, m), `${METHOD_LABEL[m]}: ${ASSUMPTION[m]} (CAD, before tax)`, { paras: [`${METHOD_NOTES[m].best} ${METHOD_NOTES[m].priced}`], links: [{ href: `/cost/${costSlug(p)}/${METHOD_SLUG[m]}/50`, label: `Full price guide for ${p.plural} with ${METHOD_LABEL[m]}` }] }))} /></div>
        <VizFaq items={faqs} />
        <div className="mt-8"><VizBoard idPrefix="vzl" sections={gated.length ? [linkSection("ships", `Custom ${p.plural} shipped to`, gated.slice(0, 60).map((pl) => ({ href: `/custom/${p.slug}/${pl.slug}`, label: `Custom ${p.plural} in ${pl.name}` })))] : []} /></div>
      </div>
    </StorefrontLayout>
  );
}
