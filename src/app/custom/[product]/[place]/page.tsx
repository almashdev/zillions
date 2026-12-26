import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { faq as faqLd } from "@almash/kit/seo";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { OfferBand } from "@/features/seo/OfferBand";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import "@/features/seo/viz";
import { MethodChart } from "@/features/tools/MethodChart";
import { VizBoard, VizFaq } from "@almash/kit/seo-viz";
import { placeTitle } from "@almash/kit/src/seo/place-titles.ts";
import { titled } from "@/lib/seo/titles";
import { call } from "@/server/db";
import { siteData } from "@/server/settings";
import { METHOD_SLUG } from "@/lib/site-seo";
import { dynamicMeta } from "@/lib/pages";
import { addBusinessDays } from "@/lib/pricing/line";
import { costSlug, fromPrice, dbPlaceNames, placeNamed, METHOD_LABEL, METHOD_NOTES, money, productBySlug, shippingFacts, speedDays, type PlaceFacts } from "@/lib/seo-pages";

// ZI1: /custom/<product>/<place>. One database read for the place facts. Offered to search for
// every place we ship to (REQ-134).
interface Props { params: Promise<{ product: string; place: string }> }
const facts = (slug: string) => (/^[a-z0-9-]{2,60}$/.test(slug) ? call<PlaceFacts | null>("seo_place", slug).then((p) => p && placeNamed(p)) : Promise.resolve(null));

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const a = await params;
  const p = productBySlug(a.product);
  const place = p ? await facts(a.place) : null;
  if (!p || !place) return { title: "Page not found", robots: { index: false, follow: false } };
  await siteData();
  const f = fromPrice(p, 50);
  return dynamicMeta({ path: `/custom/${p.slug}/${place.slug}`, rawTitle: true, title: placeTitle([`Custom ${titled(p.plural)}`], dbPlaceNames(place), " Shipped"),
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
  // the same window the checkout shows: it counts from the order and has the carrier's days in it
  const arrive = { from: addBusinessDays(new Date(), std.days[0]), to: addBusinessDays(new Date(), std.days[1]) };
  const day = (month: "long" | "short") => (d: Date) => new Intl.DateTimeFormat("en-CA", { month, day: "numeric", timeZone: "UTC" }).format(d);
  const fmt = day("long"), short = day("short"); // short in the box of figures, which is half a phone wide
  const faqs = [
    { question: `What do custom ${p.plural} cost shipped to ${place.name}?`, answer: `From ${from.map((f) => `${money(f.perPiece)} a piece at ${f.q}`).join(", ")}, setup included. Shipping to ${place.name} is ${money(ship.flat)}, free from ${money(ship.freeFrom)}. Sales tax in ${place.province_name} is ${tax}%.` },
    { question: `When would an order placed today arrive in ${place.name}?`, answer: `Between ${fmt(arrive.from)} and ${fmt(arrive.to)} at standard speed: ${std.days[0]} to ${std.days[1]} business days from the order.` },
    { question: `Is there a minimum order for ${place.name}?`, answer: `No. You can order one piece; a piece costs less as the quantity grows. The table on this page starts at 12 pieces.` }
  ];
  return (
    <StorefrontLayout>
      <JsonLd path={path} trail={trail} nodes={[faqLd(faqs)]} />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Crumbs trail={trail} />
        <h1 className="font-display text-4xl sm:text-5xl tracking-wide mb-4">Custom {p.plural} in {place.name}</h1>
        <p className="font-body text-lg mb-6">Custom {p.plural} made by Zillions and shipped to {place.name}, {place.province_name}. From <strong>{money(from[1]!.perPiece)} a piece at 50 pieces</strong> with {METHOD_LABEL[from[1]!.method]}, setup included.</p>
        <VizBoard sections={[
          { id: "ship", heading: `Shipping to ${place.name}`, icon: "truck",
            paras: [`Shipping to ${place.name}: ${money(ship.flat)} flat, free on orders of ${money(ship.freeFrom)} or more.`, `Sales tax in ${place.province_name}: ${tax}%, added at checkout.`, `Ordered today at standard speed, it arrives in ${place.name} between ${fmt(arrive.from)} and ${fmt(arrive.to)}.`,
              ...(place.orders_12m >= 3 ? [`${place.orders_12m} Zillions orders shipped to ${place.name} in the last 12 months.`] : [])],
            stats: [
              { value: money(ship.flat), unit: "flat", label: `Free from ${money(ship.freeFrom)}`, key: true, icon: "truck" },
              { value: `${tax}%`, label: `Sales tax in ${place.province_name}`, key: true, icon: "receipt" },
              { value: `${std.days[0]} to ${std.days[1]}`, unit: "days", label: "Delivery at standard speed", key: true, icon: "clock" },
              { value: `${short(arrive.from)} to ${arrive.from.getUTCMonth() === arrive.to.getUTCMonth() ? arrive.to.getUTCDate() : short(arrive.to)}`, label: "If ordered today", key: true, icon: "calendar" },
              ...(place.orders_12m >= 3 ? [{ value: String(place.orders_12m), label: `Orders shipped here in 12 months`, icon: "box" }] : [])
            ] },
        ]} />
        <section className="my-10"><h2 className="text-3xl mb-4">Price by method and quantity</h2><MethodChart type={p.type} />
          <ul className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-4">{p.methods.map((m) => <li key={m}><a href={`/cost/${costSlug(p)}/${METHOD_SLUG[m]}/50`} className="block h-full border border-brand-grey-dark p-4 hover:border-brand-red"><span className="block font-subheading text-xl font-semibold">{METHOD_LABEL[m]!.replace(/^./, (c) => c.toUpperCase())}</span><span className="block font-body text-sm text-brand-black/80 mt-1">{METHOD_NOTES[m].best} {METHOD_NOTES[m].setup}</span><span className="block font-body text-sm underline underline-offset-2 mt-2">Price guide for {p.plural}</span></a></li>)}</ul></section>
        <p className="my-8"><a data-bm="primary" href={`/catalog?type=${p.type}`} className="inline-flex h-12 items-center px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark">Design your {p.plural}</a></p>
        <VizFaq items={faqs} />
        <OfferBand />
      </div>
    </StorefrontLayout>
  );
}
