import Link from "next/link";
import { faq } from "@almash/kit/seo";
import { ContentPage } from "@/features/site/ContentPage";
import { METHOD } from "@/features/shop/labels";
import { staticMeta } from "@/lib/pages";
import { cached, call } from "@/server/db";

export const metadata = staticMeta("/print-shops");
export const revalidate = 300;
interface Partner { name: string; city: string | null; province: string | null; methods: string[] }

const QA = [
  { question: "Who prints my Zillions order?", answer: "A partner print shop near you or best suited to the decoration, chosen for each item. Every shop works to the same artwork proof, quality checks and shipping rules, and ships straight to you with tracking." },
  { question: "How does a print shop get jobs?", answer: "Each paid order line is matched to an active partner shop that offers the decoration method, ships to your province and has room. The shop sees the job, the blanks arrive from our supplier, and it prints once you approve the proof." },
  { question: "Who supplies the blank garments?", answer: "Zillions orders the blanks from wholesale suppliers and has them delivered to the print shop, so every shop prints on the garment you chose, in the colour and sizes you ordered." },
  { question: "How are partner shops paid?", answer: "At the per-piece rate the shop sets, for every job it ships, sent to its bank through Stripe after a short hold." },
  { question: "Can a print shop sell under its own name?", answer: "Yes. Partners can open their own branded store with our catalogue, editor and checkout, on a free zillions.ink address or, as a monthly add-on, their own domain, at their own prices above ours." },
  { question: "How does my shop join?", answer: "Apply with your equipment, methods and capacity. We reply within two business days; once approved you set your rates, sign the partner agreement online and start receiving jobs." }
];

// The public page about the partner network: how the chain works, who prints where, and how a shop joins. Lists only
// what a shop is happy to show: its name, town and methods.
export default async function PartnerShops() {
  const partners = await cached("partner_shops", 300_000, () => call<Partner[]>("partner_shops_public")).catch(() => [] as Partner[]);
  const byProvince = partners.reduce<Record<string, Partner[]>>((a, p) => { const k = p.province ?? "Canada"; (a[k] ??= []).push(p); return a; }, {});
  return (
    <ContentPage path="/print-shops" title="Partner print shops" lead="Your order is printed by a partner print shop, on blanks we buy and deliver to them, after you approve the proof. Here is how the network works and who is in it." nodes={[faq(QA)]}>
      <h2>How an order is made</h2>
      <ol className="list-decimal pl-5 space-y-2">
        <li>You design and pay online, or approve a quote.</li>
        <li>Each item goes to a partner shop that offers its decoration and ships to your province.</li>
        <li>We order the blank garments from a wholesale supplier and have them delivered to that shop.</li>
        <li>You approve the proof; the shop prints, checks and packs your order.</li>
        <li>The shop ships straight to you with a tracking number, and you get an email at every step.</li>
      </ol>
      <h2>Our partners</h2>
      {partners.length === 0 ? <p>Our partner network is growing. <Link href="/for-print-shops">Apply to join</Link>.</p> : Object.entries(byProvince).map(([prov, list]) => (
        <section key={prov}><h3 className="font-subheading text-xl uppercase tracking-wide mt-4">{prov}</h3>
          <ul>{list.map((p) => <li key={`${p.name}-${p.city}`}><strong>{p.name}</strong>{p.city ? `, ${p.city}` : ""}: {p.methods.map((m) => METHOD[m] ?? m).join(", ")}</li>)}</ul>
        </section>
      ))}
      <h2>Questions</h2>
      {QA.map((q) => <section key={q.question}><h3 className="font-subheading text-xl mt-4">{q.question}</h3><p>{q.answer}</p></section>)}
      <h2>Run a print shop?</h2>
      <p>Get paid jobs with the blanks delivered, and your own branded store. <Link href="/for-print-shops">See the print shop programme and apply</Link>.</p>
      <h2>Run a club, team or audience?</h2>
      <p>Send your people to us with your own link and earn a share of every order. <Link href="/partners">See the Zillions partner programme</Link>.</p>
    </ContentPage>
  );
}
