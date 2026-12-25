import { RUSH_MINIMUM_SURCHARGE, SPEED_MULTIPLIERS } from "@/lib/pricing/matrices";
import { money, shippingFacts, speedDays } from "@/lib/seo-pages";

/** The storefront FAQ: one list for the page and its FAQPage JSON-LD, built from the same facts the checkout uses. */
export function faqItems(): Array<{ question: string; answer: string }> {
  const ship = shippingFacts();
  const speeds = speedDays().map((s) => `${s.label}: ${s.days[0]} to ${s.days[1]} business days`).join("; ");
  return [
    { question: "Is there a minimum order?", answer: "No. Every method starts from a single piece. Screen printing has a setup cost and embroidery a one-time digitizing fee, both shown before you order, so the price per piece drops as the quantity grows. The product page shows the price for any quantity you enter." },
    { question: "Which decoration method should I choose?", answer: "Screen printing suits bold designs with a few colours at volume. Embroidery suits logos on hats, polos and jackets. DTF suits full-colour designs on cotton, polyester and blends. DTG suits detailed artwork on cotton in small runs. Our method picker asks three questions and names the one that fits." },
    { question: "How long does an order take?", answer: `It depends on the production speed you choose in the designer. ${speeds}, counted from the day you order. Approve your proof as soon as it arrives: we print only after you approve it.` },
    { question: "How much is shipping?", answer: `Shipping anywhere in Canada is ${money(ship.flat)} flat per order, and free on orders of ${money(ship.freeFrom)} or more. Sales tax is worked out at checkout from the province you ship to.` },
    { question: "Will I see a proof before you print?", answer: "Yes. Every order gets a digital proof showing the artwork, its size and where it sits on the garment. You approve it or ask for changes from the link in the email. Nothing is printed until you approve." },
    { question: "What artwork files work best?", answer: "Vector files (AI, EPS, SVG or PDF) are best for screen printing and embroidery. For DTF and DTG, a PNG with a transparent background at 300 DPI at the printed size works well. If your file needs work, our team tells you before the proof." },
    { question: "How do I pay?", answer: "By Interac e-Transfer or by card, in Canadian dollars. Your order page shows the ways to pay that are open. For a quote, you approve it with your shipping address and pay from the same link. Card details never touch our servers." },
    { question: "Can I change or cancel my order?", answer: "You can change or cancel without charge until you approve the proof. After approval the order is made to your design, so it can no longer be cancelled. If we make a mistake, we reprint it at no cost." },
    { question: "How long is a quote valid?", answer: "A quote shows its expiry date, usually 14 days from when we send it. After that the prices are checked again and a fresh quote is sent on request." },
    { question: "Do you do rush orders?", answer: `Yes. Rush takes ${speedDays()[2]!.days.join(" to ")} business days and adds ${Math.round((SPEED_MULTIPLIERS.rush! - 1) * 100)}% to the decoration, at least ${money(RUSH_MINIMUM_SURCHARGE)} for each product. Choose it in the designer, or give your date in a quote request and the team tells you if it can be met.` }
  ];
}
