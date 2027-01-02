import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { GiftBuy } from "@/features/gifts/GiftBuy";
import { GiftCode } from "@/features/gifts/GiftCode";
import { GIFT_KEEPS } from "@/lib/gift-cards";
import { torontoDay } from "@/lib/clock";
import { privateMeta } from "@/lib/pages";
import { call } from "@/server/db";
import { giftShop } from "@/server/gift-cards";
import { currentCustomer } from "@/server/session";

export const metadata: Metadata = privateMeta("Gift cards");

// Gift cards (0239). Not there at all until an Admin switches them on. Once one was sold, its balance can always be checked here.
export default async function GiftCards() {
  const [shop, me] = await Promise.all([giftShop(), currentCustomer()]);
  if (!shop) notFound();
  const known = me ? await call<{ name: string | null; email: string } | null>("customer_profile", me.id) : null;
  return (
    <StorefrontLayout>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <h1 className="font-display text-5xl tracking-widest mb-3">Gift cards</h1>
        <p className="font-body mb-8">{GIFT_KEEPS}</p>
        {shop.enabled ? <GiftBuy shop={shop} today={torontoDay()} last={torontoDay(365)} known={known ? { name: known.name ?? "", email: known.email } : null} /> : <p className="font-body">New gift cards are not sold right now. A card you have keeps working.</p>}
        <section aria-labelledby="balance-h" className="mt-12 border-t border-brand-grey-dark pt-8">
          <h2 id="balance-h" className="font-display text-3xl tracking-widest mb-2">You have a gift card</h2>
          <p className="font-body mb-4">Place your order as usual. On the page of your order, type the code under Pay with a gift card. Here you see what is left on it.</p>
          <GiftCode />
        </section>
      </div>
    </StorefrontLayout>
  );
}
