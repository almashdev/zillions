import Link from "next/link";
import { faq } from "@almash/kit/seo";
import { ContentPage } from "@/features/site/ContentPage";
import { faqItems } from "@/features/site/faq";
import { staticMeta } from "@/lib/pages";

export const metadata = staticMeta("/faq");

export default function Faq() {
  const items = faqItems();
  return (
    <ContentPage offers path="/faq" title="Questions and answers" lead="Minimums, proofs, production times, shipping and payment: the questions people ask before their first order." nodes={[faq(items)]}>
      {items.map((q) => (<section key={q.question}><h2>{q.question}</h2><p>{q.answer}</p></section>))}
      <h2>Still have a question?</h2>
      <p>See who makes what, and what it costs today, in our <Link href="/answers">answers before you order</Link>. <Link href="/contact">Send us a message</Link> or <Link href="/quote">ask for a quote</Link>, and a person on the team replies within one business day.</p>
    </ContentPage>
  );
}
