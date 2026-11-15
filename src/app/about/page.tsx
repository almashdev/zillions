import Link from "next/link";
import { organization } from "@almash/kit/seo";
import { ContentPage } from "@/features/site/ContentPage";
import { staticMeta } from "@/lib/pages";
import { ORG, SITE } from "@/lib/site-seo";

export const metadata = staticMeta("/about");

export default function About() {
  return (
    <ContentPage path="/about" title="About Zillions" lead="Zillions is a custom merch production house in Toronto. We print and embroider T-shirts, hoodies, hats, totes and more for teams, brands, events and print shops across Canada."
      nodes={[{ ...organization(SITE, { description: ORG.description, email: ORG.email, address: ORG.address }), "@type": "Organization" }]}>
      <h2>What we make</h2>
      <p>We decorate apparel and promo products four ways: <Link href="/services/screen-printing">screen printing</Link> for bold colours at volume, <Link href="/services/embroidery">embroidery</Link> for logos that last on hats, polos and jackets, <Link href="/services/dtf">DTF transfers</Link> for full-colour art on any fabric, and <Link href="/services/dtg">DTG printing</Link> for detailed designs from a single piece. Not sure which fits? <Link href="/services">Compare the methods</Link>.</p>
      <h2>How ordering works</h2>
      <ul>
        <li>Pick a product from the <Link href="/catalog">catalogue</Link>, add your artwork and see the price for your quantity as you design.</li>
        <li>For a bigger or mixed order, <Link href="/quote">ask for a quote</Link>: a person on the team sends it within one business day.</li>
        <li>Before anything is printed you get a proof to approve. Nothing goes into production until you say yes.</li>
        <li>We ship across Canada, with free shipping over a set order value. See <Link href="/shipping">shipping and production times</Link>.</li>
      </ul>
      <h2>Prices you can see</h2>
      <p>Every price on the site comes from the same pricing our checkout uses: the garment, the decoration, any setup and the quantity break. Our <Link href="/cost">price guides</Link> show what common orders cost from 12 to 1,000 pieces, so you can plan a budget before you ask.</p>
      <h2>For print shops</h2>
      <p>Print shops can run their own branded storefront on Zillions with their own pricing, online ordering and payments. Read about the <Link href="/for-print-shops">partner programme</Link>.</p>
      <h2>Who we are</h2>
      <p>Zillions is part of Almash Corp, a Toronto company. Questions about an order, artwork or a large run? <Link href="/contact">Send us a message</Link> and a person replies within one business day. Answers to common questions are on the <Link href="/faq">FAQ</Link>.</p>
    </ContentPage>
  );
}
