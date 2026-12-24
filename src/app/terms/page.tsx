import type { Metadata } from "next";
import { forStore } from "@/server/store-meta";
import Link from "next/link";
import { ContentPage } from "@/features/site/ContentPage";
import { StoreLegal } from "@/features/site/StoreLegal";
import { currentTenant } from "@/server/tenant";
import { staticMeta } from "@/lib/pages";
import { money, shippingFacts } from "@/lib/seo-pages";

export function generateMetadata(): Promise<Metadata> { return forStore(staticMeta("/terms"), "Terms of sale"); }

export default async function Terms() {
  const tenant = await currentTenant().catch(() => null);
  if (tenant && !tenant.is_platform) return <StoreLegal kind="terms" tenant={tenant} />;
  const ship = shippingFacts();
  return (
    <ContentPage path="/terms" title="Terms of sale and use" lead="Last updated November 15, 2026. These terms apply to every order placed with Zillions, on this site, by quote or by email.">
      <h2>1. Who we are</h2>
      <p>Zillions is a custom merch production house run by Almash Corp, Toronto, Ontario, Canada. &ldquo;We&rdquo; means Zillions; &ldquo;you&rdquo; means the person or organization placing the order.</p>
      <h2>2. Prices and quotes</h2>
      <p>Prices are in Canadian dollars and include the garment, the decoration and any setup shown. Sales tax is added at checkout from the province you ship to. A quote is valid until the expiry date it shows; after that it is checked again before you can approve it.</p>
      <h2>3. Your artwork</h2>
      <p>You confirm you own your artwork or have the right to use it, including any logos, names and trademarks. We may decline artwork that infringes someone else&rsquo;s rights or that is hateful or unlawful. You keep the rights to your artwork; you allow us to use it only to make your order and to show you its proof.</p>
      <h2>4. Proofs</h2>
      <p>Every order gets a digital proof. Please check spelling, colours, size and placement: production follows the proof you approve. Colours on screen can differ slightly from ink and thread on fabric; we match them as closely as the method allows.</p>
      <h2>5. Payment</h2>
      <p>Orders are paid by Interac e-Transfer or by card before production starts. A card payment runs in our payment provider&apos;s secure form: we never see or store your full card number.</p>
      <h2>6. Changes and cancellations</h2>
      <p>You can change or cancel an order without charge until you approve its proof, and a payment already made is refunded in full. Once the proof is approved, the goods are made to your design and the order can no longer be cancelled or returned, except as set out in section 8.</p>
      <h2>7. Production and shipping</h2>
      <p>Production times depend on the speed chosen and start once the proof is approved; see <Link href="/shipping">shipping and production times</Link>. Shipping in Canada is {money(ship.flat)} flat per order and free from {money(ship.freeFrom)}. Delivery dates from carriers are estimates. Risk in the goods passes to you on delivery to the address you gave.</p>
      <h2>8. Our guarantee</h2>
      <p>If an item arrives misprinted, damaged or different from the approved proof, tell us within 14 days of delivery with a photo and we reprint it or refund it, at our cost. Small variations in placement (about 1 cm), garment sizing from the maker and colour within the limits of the method are not defects.</p>
      <h2>9. Responsibility</h2>
      <p>To the extent the law allows, our responsibility for an order is limited to reprinting it or refunding what you paid for it, and we are not responsible for indirect losses such as a missed event. Nothing in these terms limits rights you have under Ontario consumer protection law.</p>
      <h2>10. Print shop storefronts</h2>
      <p>A print shop running its own storefront on Zillions sells under its own terms to its own customers; the partner agreement covers our service to the shop.</p>
      <h2>11. Disagreements and law</h2>
      <p>Please <Link href="/contact">contact us</Link> first; most things are settled quickly. These terms are governed by the laws of Ontario and the federal laws of Canada that apply there.</p>
      <h2>12. Changes</h2>
      <p>We may update these terms; the version shown when you place an order applies to that order. See also our <Link href="/privacy">privacy policy</Link>.</p>
    </ContentPage>
  );
}
