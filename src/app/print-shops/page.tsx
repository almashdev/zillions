import Link from "next/link";
import { faq } from "@almash/kit/seo";
import { ContentPage } from "@/features/site/ContentPage";
import { METHOD } from "@/features/shop/labels";
import { staticMeta } from "@/lib/pages";
import { cached, call } from "@/server/db";
import { siteData } from "@/server/settings";

export const metadata = staticMeta("/print-shops");
export const revalidate = 300;
interface Partner { name: string; city: string | null; province: string | null; methods: string[] }

const QA = [
  { question: "What standard does a job have to meet?", answer: "Every shop works to the same approved proof, quality checks and shipping rules, and ships straight to the customer with tracking." },
  { question: "How does a print shop get jobs?", answer: "Each paid order line is matched to an active partner shop that offers the decoration method, ships to the customer's province and has room. The shop sees the job, the blanks arrive from our supplier, and it prints once the customer approves the proof." },
  { question: "Who supplies the blank garments?", answer: "Zillions orders the blanks from wholesale suppliers and has them delivered to the print shop, so every shop prints on the garment, colour and sizes the customer ordered." },
  { question: "How are partner shops paid?", answer: "At the per-piece rate the shop sets, for every job it ships, sent by Interac e-Transfer after a short hold." },
  { question: "Can a print shop sell under its own name?", answer: "Yes. Partners can open their own branded store with our catalogue, editor and checkout, on a free zillions.ink address or, as a monthly add-on, their own domain, at their own prices above ours." },
  { question: "How does my shop join?", answer: "Apply with your equipment, methods and capacity. We reply within two business days; once approved you set your rates, sign the partner agreement online and start receiving jobs." }
];

// The public page about the partner network: how the chain works, who prints where, and how a shop joins. Lists only
// what a shop is happy to show: its name, town and methods.
export default async function PartnerShops() {
  const [data, partners] = await Promise.all([siteData().catch(() => null), cached("partner_shops", 300_000, () => call<Partner[]>("partner_shops_public")).catch(() => [] as Partner[])]);
  const byProvince = partners.reduce<Record<string, Partner[]>>((a, p) => { const k = data?.tax.find((x) => x.province === p.province)?.name ?? "Elsewhere in Canada"; (a[k] ??= []).push(p); return a; }, {});
  return (
    <ContentPage path="/print-shops" title="Print for Zillions" lead="For print shops. We send you paid jobs with the blank garments delivered to your door. You print, pack and ship. Here is how a job moves, how you are paid and who is in the network." nodes={[faq(QA)]}>
      <h2>How a job moves</h2>
      <ol className="list-decimal pl-5 space-y-2">
        <li>A customer designs and pays online, or approves a quote.</li>
        <li>Each item goes to a shop that offers its decoration and ships to that province.</li>
        <li>We order the blank garments from a wholesale supplier and have them delivered to your shop.</li>
        <li>The customer approves the proof. You print, check and pack the job.</li>
        <li>You ship straight to the customer with a tracking number, and we pay you your rate.</li>
      </ol>
      <h2>Shops in the network</h2>
      {partners.length === 0 ? <p>Our partner network is growing. <Link href="/for-print-shops">Apply to join</Link>.</p> : Object.entries(byProvince).map(([prov, list]) => (
        <section key={prov}><h3 className="font-subheading text-xl uppercase tracking-wide mt-4">{prov}</h3>
          <ul>{list.map((p) => <li key={`${p.name}-${p.city}`}><strong>{p.name}</strong>{p.city ? `, ${p.city}` : ""}{p.methods.length ? `: ${p.methods.map((m) => METHOD[m] ?? m).join(", ")}` : ""}</li>)}</ul>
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
