import Link from "next/link";
import { ContentPage } from "@/features/site/ContentPage";
import { staticMeta, STATIC_PAGES } from "@/lib/pages";

export const metadata = staticMeta("/guides");

// One index of the guides and price pages, grouped, so each is a click from here and two from home.
const GROUPS: Array<[string, string]> = [["guides", "Price and shipping guides"], ["services", "Decoration methods"]];

export default function Guides() {
  return (
    <ContentPage path="/guides" title="Guides for ordering custom merch" lead="Prices, shipping, decoration methods and ordering tips in one place.">
      <p><Link href="/how-it-works">How ordering works</Link>, <Link href="/blog">the Zillions blog</Link> and <Link href="/faq">common questions</Link> are also good places to start.</p>
      {GROUPS.map(([k, label]) => (
        <section key={k}>
          <h2>{label}</h2>
          <ul>{STATIC_PAGES.filter((p) => p.section === k).map((p) => <li key={p.path}><Link href={p.path}>{p.label}</Link></li>)}</ul>
        </section>
      ))}
    </ContentPage>
  );
}
