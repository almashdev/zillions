import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { faq as faqLd } from "@almash/kit/seo";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { priceSection } from "@/features/seo/viz";
import { VizBoard, VizFaq } from "@almash/kit/seo-viz";
import { call } from "@/server/db";
import { siteData } from "@/server/settings";
import { dynamicMeta } from "@/lib/pages";
import { addBusinessDays } from "@/lib/pricing/line";
import { ASSUMPTION, bandTable, fromPrice, gate, METHOD_LABEL, money, productBySlug, shippingFacts, speedDays, type PlaceFacts } from "@/lib/seo-pages";

// ZI1: /custom/<product>/<place>. One database read for the place facts. The page is indexable only when the delivery
// time to that place comes from a real carrier row (the quality gate); until then it is noindex, follow with no canonical.
interface Props { params: Promise<{ product: string; place: string }> }
const facts = (slug: string) => (/^[a-z0-9-]{2,60}$/.test(slug) ? call<PlaceFacts | null>("seo_place", slug) : Promise.resolve(null));
const indexable = (place: PlaceFacts) => gate({ facts: 9, hasPrice: true, place, needsPlace: true });

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await params;
  const p = productBySlug(a.product);
  const place = p ? await facts(a.place) : null;
  if (!p || !place) return { title: "Page not found", robots: { index: false, follow: false } };
  await siteData();
  const f = fromPrice(p, 50);
  return dynamicMeta({ path: `/custom/${p.slug}/${place.slug}`, index: indexable(place), title: `Custom ${p.plural} in ${place.name}`.slice(0, 49),
    description: `Custom ${p.plural} shipped to ${place.name}, ${place.province_name}. From ${money(f.perPiece)} a piece at 50 pieces with ${METHOD_LABEL[f.method]}, setup included. See prices, timing and tax.`.slice(0, 160) });
}

export default async function CustomPlace({ params }: Props) {
  const a = await params;
  const p = productBySlug(a.product);
  const place = p ? await facts(a.place) : null;
  if (!p || !place) notFound();
  await siteData();
  const path = `/custom/${p.slug}/${place.slug}`;
  const trail = [["Home", "/"], ["Custom merch", "/custom"], [`Custom ${p.plural}`, `/custom/${p.slug}`], [place.name]] as const;
  const from = [12, 50, 100].map((q) => ({ q, ...fromPrice(p, q) }));
  const ship = shippingFacts();
  const std = speedDays()[1]!;
  const tax = place.tax_rate_bps / 100;
  const arrive = place.carrier ? { from: addBusinessDays(new Date(), std.days[0] + place.carrier.days_min), to: addBusinessDays(new Date(), std.days[1] + place.carrier.days_max) } : null;
  const fmt = (d: Date) => new Intl.DateTimeFormat("en-CA", { month: "long", day: "numeric", timeZone: "UTC" }).format(d);
  const faqs = [
    { question: `What do custom ${p.plural} cost shipped to ${place.name}?`, answer: `From ${from.map((f) => `${money(f.perPiece)} a piece at ${f.q}`).join(", ")}, setup included. Shipping to ${place.name} is ${money(ship.flat)}, free from ${money(ship.freeFrom)}. Sales tax in ${place.province_name} is ${tax}%.` },
    ...(arrive ? [{ question: `When would an order placed today arrive in ${place.name}?`, answer: `Between ${fmt(arrive.from)} and ${fmt(arrive.to)} at standard speed: ${std.days[0]} to ${std.days[1]} business days in production, then ${place.carrier!.days_min} to ${place.carrier!.days_max} business days with ${place.carrier!.carrier}.` }] : []),
    { question: `Is there a minimum order for ${place.name}?`, answer: `The minimum is the same everywhere in Canada. The price table on this page starts at 12 pieces.` }
  ];
  return (
    <StorefrontLayout>
      <JsonLd path={path} trail={trail} nodes={[faqLd(faqs)]} />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Crumbs trail={trail} />
        <h1 className="font-display text-5xl tracking-widest mb-4">Custom {p.plural} in {place.name}</h1>
        <p className="font-body text-lg mb-6">Custom {p.plural} made by Zillions and shipped to {place.name}, {place.province_name}. From <strong>{money(from[1]!.perPiece)} a piece at 50 pieces</strong> with {METHOD_LABEL[from[1]!.method]}, setup included.</p>
        <VizBoard sections={[
          { id: "ship", heading: `Shipping to ${place.name}`, icon: "truck",
            paras: [`Shipping to ${place.name}: ${money(ship.flat)} flat, free on orders of ${money(ship.freeFrom)} or more.`, `Sales tax in ${place.province_name}: ${tax}%, added at checkout.`, `Production at standard speed: ${std.days[0]} to ${std.days[1]} business days.`,
              ...(arrive ? [`Ordered today, it arrives in ${place.name} between ${fmt(arrive.from)} and ${fmt(arrive.to)} (${place.carrier!.carrier}).`] : []),
              ...(place.orders_12m >= 3 ? [`${place.orders_12m} Zillions orders shipped to ${place.name} in the last 12 months.`] : [])],
            stats: [
              { value: money(ship.flat), unit: "flat", label: `Free from ${money(ship.freeFrom)}`, key: true, icon: "truck" },
              { value: `${tax}%`, label: `Sales tax in ${place.province_name}`, key: true, icon: "receipt" },
              { value: `${std.days[0]} to ${std.days[1]}`, unit: "days", label: "Production at standard speed", key: true, icon: "clock" },
              ...(arrive ? [{ value: `${fmt(arrive.from)} to ${fmt(arrive.to)}`, label: `If ordered today, with ${place.carrier!.carrier}`, key: true, icon: "calendar" }] : []),
              ...(place.orders_12m >= 3 ? [{ value: String(place.orders_12m), label: `Orders shipped here in 12 months`, icon: "box" }] : [])
            ] },
          ...p.methods.map((m) => priceSection(`m-${m}`, `${p.plural.charAt(0).toUpperCase() + p.plural.slice(1)} with ${METHOD_LABEL[m]}`, bandTable(p.type, m), `${p.plural} with ${METHOD_LABEL[m]}: ${ASSUMPTION[m]} (CAD, before tax)`))
        ]} />
        <p className="my-8"><a data-bm="primary" href={`/catalog?type=${p.type}`} className="inline-flex h-12 items-center px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark">Design your {p.plural}</a></p>
        <VizFaq items={faqs} />
      </div>
    </StorefrontLayout>
  );
}
