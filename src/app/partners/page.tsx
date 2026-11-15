import { faq } from "@almash/kit/seo";
import { ContentPage } from "@/features/site/ContentPage";
import { PartnerApply } from "@/features/site/PartnerApply";
import { staticMeta } from "@/lib/pages";
import { setting } from "@/server/settings";

export const metadata = staticMeta("/partners");
export const revalidate = 300;


// The referral partner programme: what a partner gets, how the link and payments work, and the application form
// (a lead for Finance, who adds the partner and emails the link and private page).
export default async function Partners() {
  const p = await setting<{ commission_pct?: number; cookie_days?: number; approve_days_after_delivery?: number; min_payout_cents?: number }>("partners").catch(() => null);
  const pct = Number(p?.commission_pct ?? 10), days = Number(p?.cookie_days ?? 30), approve = Number(p?.approve_days_after_delivery ?? 30), min = Number(p?.min_payout_cents ?? 2500) / 100;
  const QA = [
  { question: "Who can be a Zillions partner?", answer: "Clubs, schools, leagues, event organisers, agencies, creators and anyone whose people need custom shirts, hoodies, hats or bags. You do not buy or hold stock: you share your link and we make and ship every order." },
  { question: "How much do partners earn?", answer: `A share of every order placed through your link, on the order before tax and shipping. Most partners start at ${pct} percent. The share is set in your welcome email and shown on your private partner page.` },
  { question: "When are partners paid?", answer: `A commission is approved ${approve} days after the order is delivered, so returns and reprints are settled first. We pay approved commissions by bank transfer or e-transfer once they reach $${min}, and email you each time.` },
  { question: "What happens if an order is refunded?", answer: "A partial refund lowers the commission in proportion. A full refund or a cancelled order earns no commission." },
];
  return (
    <ContentPage path="/partners" title="Become a Zillions partner" nodes={[faq(QA)]}
      lead="Send your club, team, school or audience to Zillions with your own link and earn a share of every order. We help with the design, then print, pack and ship; you share the link.">
      <h2>How it works</h2>
      <ol className="list-decimal pl-5 space-y-2">
        <li>Apply below. We reply within two business days.</li>
        <li>You get your own link, like zillions.ink/r/yourclub, and a private page with your clicks, orders and earnings.</li>
        <li>Anyone who orders within {days} days of clicking your link earns you {pct}% of the order before tax and shipping.</li>
        <li>Commissions are approved {approve} days after delivery and paid by bank transfer or e-transfer once they reach ${min}.</li>
      </ol>
      <h2>Why partners like it</h2>
      <ul>
        <li>No stock, no minimums for your members: each person orders and pays on their own.</li>
        <li>Live design editor, artwork proofs before printing, and tracking on every order.</li>
        <li>Printed by partner print shops across Canada and shipped straight to the customer.</li>
      </ul>
      <h2>Questions</h2>
      {QA.map((q) => <section key={q.question}><h3 className="font-subheading text-xl mt-4">{q.question}</h3><p>{q.answer}</p></section>)}
      <h2 id="apply">Apply</h2>
      <PartnerApply />
    </ContentPage>
  );
}
