import { HubPage } from "@/features/seo/HubPage";
import { staticMeta, STATIC_PAGES } from "@/lib/pages";

export const metadata = staticMeta("/guides");
const card = (path: string) => { const p = STATIC_PAGES.find((x) => x.path === path)!; return { href: p.path, title: p.label, text: p.description }; };

// Every guide and tool is a click from here and two from home, under the question it answers.
export default function Guides() {
  return <HubPage path="/guides" h1="Guides for ordering custom merch" trail={[["Home", "/"], ["Guides"]]}
    intro="Start with your question: what it costs, which method, how large, or when it arrives."
    groups={[
      { title: "What does it cost?", cards: ["/tools/price-calculator", "/cost", "/bundles"].map(card) },
      { title: "Which method should I pick?", cards: ["/tools/method-picker", "/services", "/compare", "/decoration"].map(card) },
      { title: "Where does the design go, and is my file good?", cards: ["/tools/size-guide", "/placement", "/tools/artwork-checklist"].map(card) },
      { title: "What should I order?", cards: ["/for", "/brands", "/catalog"].map(card).concat([{ href: "/custom", title: "Custom merch by product", text: "Each product with its methods and its price at 12, 50 and 100 pieces." }]) },
      { title: "How does it work, and when does it arrive?", cards: ["/how-it-works", "/shipping", "/in", "/faq"].map(card) },
      { title: "Read more", cards: ["/blog", "/reviews"].map(card) }
    ]} />;
}
