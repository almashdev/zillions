import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { OfferBand } from "@/features/seo/OfferBand";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { linkSection } from "@/features/seo/viz";
import { VizBoard } from "@almash/kit/seo-viz";
import { call } from "@/server/db";
import { earned } from "@/server/earned";
import { siteData } from "@/server/settings";
import { dynamicMeta } from "@/lib/pages";
import { gate, money, PRODUCT_TYPES, shippingFacts, speedDays, type PlaceFacts } from "@/lib/seo-pages";

// ZI6b: /shipping/<place>. Indexable only with a real carrier row for the place (the quality gate).
interface Props { params: Promise<{ place: string }> }
const facts = (slug: string) => (/^[a-z0-9-]{2,60}$/.test(slug) ? call<PlaceFacts | null>("seo_place", slug) : Promise.resolve(null));
const indexable = (place: PlaceFacts) => gate({ facts: 8, hasPrice: true, place, needsPlace: true });

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const place = await facts((await params).place);
  if (!place) return { title: "Page not found", robots: { index: false, follow: false } };
  await siteData();
  const s = shippingFacts();
  return dynamicMeta({ path: `/shipping/${place.slug}`, index: indexable(place) || await earned.has(`/shipping/${place.slug}`), title: `Custom Merch Shipping to ${place.name}`.slice(0, 49),
    description: `Zillions ships custom merch to ${place.name}, ${place.province_name}: ${money(s.flat)} flat, free from ${money(s.freeFrom)}. See delivery times and the ${place.tax_rate_bps / 100}% sales tax.`.slice(0, 160) });
}

export default async function ShippingPlace({ params }: Props) {
  const place = await facts((await params).place);
  if (!place) notFound();
  await siteData();
  const s = shippingFacts();
  const ok = indexable(place);
  const trail = [["Home", "/"], ["Shipping", "/shipping"], [place.name]] as const;
  return (
    <StorefrontLayout>
      <JsonLd path={`/shipping/${place.slug}`} trail={trail} />
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Crumbs trail={trail} />
        <h1 className="font-display text-5xl tracking-widest mb-4">Shipping to {place.name}</h1>
        <VizBoard sections={[
          { id: "ship", heading: `Shipping to ${place.name}`, icon: "truck",
            paras: [`Shipping to ${place.name}, ${place.province_name}: ${money(s.flat)} flat per order, free on orders of ${money(s.freeFrom)} or more.`, `Sales tax: ${place.tax_rate_bps / 100}%.`,
              ...speedDays().map((d) => `${d.label}: ${d.days[0]} to ${d.days[1]} business days from the order to your door.`),
              ...(place.orders_12m >= 3 ? [`${place.orders_12m} orders shipped to ${place.name} in the last 12 months.`] : [])],
            stats: [
              { value: money(s.flat), unit: "flat", label: `Free from ${money(s.freeFrom)}`, key: true, icon: "truck" },
              { value: `${place.tax_rate_bps / 100}%`, label: `Sales tax in ${place.province_name}`, key: true, icon: "receipt" },
              ...(place.carrier ? [{ value: `${place.carrier.days_min} to ${place.carrier.days_max}`, unit: "days", label: `Of that, in transit with ${place.carrier.carrier}`, key: true, icon: "plane" }] : []),
              ...speedDays().map((d) => ({ value: `${d.days[0]} to ${d.days[1]}`, unit: "days", label: `${d.label} delivery`, icon: "clock" })),
              ...(place.orders_12m >= 3 ? [{ value: String(place.orders_12m), label: "Orders shipped here in 12 months", icon: "box" }] : [])
            ] },
          ...(ok ? [linkSection("custom", `Custom merch shipped to ${place.name}`, PRODUCT_TYPES.map((p) => ({ href: `/custom/${p.slug}/${place.slug}`, label: `Custom ${p.plural} in ${place.name}` })))] : [])
        ]} />
        <p className="mt-8"><Link href="/shipping" className="underline underline-offset-2 hover:text-brand-red">Shipping across Canada</Link></p>
        <OfferBand />
      </div>
    </StorefrontLayout>
  );
}
