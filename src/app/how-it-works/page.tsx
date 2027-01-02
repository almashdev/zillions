import Link from "next/link";
import { ContentPage } from "@/features/site/ContentPage";
import { staticMeta } from "@/lib/pages";

export const metadata = staticMeta("/how-it-works");

// The steps from idea to delivery, (REQ-068).
const STEPS = [
  ["Pick a product and design it", "Choose a garment, add your logo or artwork and see the price as you type. No account is needed to start."],
  ["Get a quote or order online", "Order online with a payment you trust, or send a quote request and a person confirms it within one business day."],
  ["Approve your proof", "Before anything is printed we send a proof. Approve it or ask for changes. Printing starts only after you approve."],
  ["Your order is made", "It is printed or stitched with the method you picked: screen printing, embroidery, DTF or DTG. If another method suits your artwork better, we tell you before the proof."],
  ["It ships across Canada", "You get tracking by email. Delivery dates come from the production speed you picked."],
  ["Tell us how we did", "When it arrives we email a link to review your order. If something is wrong, reply within 14 days with a photo and we reprint it."]
] as const;

export default function HowItWorks() {
  return (
    <ContentPage offers path="/how-it-works" title="How ordering works" lead="Six steps from your idea to merch at your door. You see the price first and approve a proof before we print.">
      {STEPS.map(([h, t], i) => (<section key={h}><h2>{i + 1}. {h}</h2><p>{t}</p></section>))}
      <h2>Ready to start?</h2>
      <p><Link href="/catalog">Browse the catalogue</Link> or <Link href="/quote">ask for a quote</Link>. Questions first? Read the <Link href="/faq">answers</Link> or <Link href="/contact">send us a message</Link>.</p>
    </ContentPage>
  );
}
