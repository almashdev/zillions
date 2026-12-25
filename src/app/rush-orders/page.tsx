import { faq as faqLd } from "@almash/kit/seo";
import { VizBoard, VizFaq } from "@almash/kit/seo-viz";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { JsonLd, Crumbs } from "@/features/seo/JsonLd";
import { OfferBand } from "@/features/seo/OfferBand";
import { gridSection } from "@/features/seo/viz";
import { siteData } from "@/server/settings";
import { staticMeta } from "@/lib/pages";
import { RUSH_MINIMUM_SURCHARGE, SPEED_MULTIPLIERS } from "@/lib/pricing/matrices";
import { fromPrice, METHOD_LABEL, money, priceAt, PRODUCT_TYPES, speedDays } from "@/lib/seo-pages";

export const metadata = staticMeta("/rush-orders");
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const QTY = 24;

// Every figure is the settings' own: the days, the share added to the decoration and the smallest rush charge.
export default async function RushOrders() {
  await siteData();
  const days = speedDays(), rush = days.find((d) => d.tier === "rush")!.days, standard = days.find((d) => d.tier === "standard")!.days;
  const percent = Math.round((SPEED_MULTIPLIERS.rush! - 1) * 100), least = money(RUSH_MINIMUM_SURCHARGE);
  const cost = `Rush adds ${percent}% to the decoration part of the price, and at least ${least} for each product in the order. The garment, the setup and the shipping stay the same.`;
  const faqs = [
    { question: "How fast is a rush order?", answer: `${rush[0]} to ${rush[1]} business days from the order to your door. Standard speed takes ${standard[0]} to ${standard[1]}.` },
    { question: "What does rush cost?", answer: cost },
    { question: "Can I get custom shirts the same day?", answer: `No. Every order gets a proof that you approve before anything is made, then it is printed or stitched and shipped. The fastest speed we sell is ${rush[0]} to ${rush[1]} business days.` },
    { question: "How do I keep my date?", answer: "Send artwork that is ready to print, answer the proof the day it arrives, and write your date on the order or the quote request. The team tells you if the date cannot be met." }
  ];
  const trail = [["Home", "/"], ["Rush orders"]] as const;
  return (
    <StorefrontLayout>
      <JsonLd path="/rush-orders" trail={trail} nodes={[faqLd(faqs)]} />
      <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <Crumbs trail={trail} />
        <h1 className="font-display text-4xl sm:text-5xl tracking-wide leading-none mb-4">Rush custom shirts, hoodies and hats</h1>
        <p className="font-body text-lg max-w-3xl">Need it soon? A rush order arrives in <strong>{rush[0]} to {rush[1]} business days</strong>, in place of {standard[0]} to {standard[1]}. {cost}</p>
        <p className="my-8 flex flex-wrap gap-3">
          <a data-bm="primary" href="/catalog" className="inline-flex min-h-12 items-center px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark">Start a design</a>
          <a href="/quote" className="inline-flex min-h-12 items-center px-6 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-sm hover:border-brand-red hover:text-brand-red">Ask about my date</a>
        </p>
        <VizBoard sections={[
          { id: "days", heading: "Three speeds", icon: "clock", paras: ["Business days, counted from the order to your door. Pick the speed in the designer, under Production Speed."], stats: days.map((d) => ({ value: `${d.days[0]} to ${d.days[1]}`, unit: "days", label: d.label, key: d.tier === "rush", icon: "clock" })) },
          gridSection("price", { caption: `What rush adds to ${QTY} pieces`, head: ["Product", "Method", "Standard", "Rush"], rows: PRODUCT_TYPES.map((p) => { const f = fromPrice(p, QTY); return [cap(p.plural), cap(METHOD_LABEL[f.method]!), money(f.total), money(priceAt(p.type, f.method, QTY, "rush").total)]; }) })
        ]} />
        <div className="mt-8"><VizFaq items={faqs} /></div>
        <OfferBand />
      </div>
    </StorefrontLayout>
  );
}
