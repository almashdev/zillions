import { HubPage } from "@/features/seo/HubPage";
import { staticMeta, STATIC_PAGES } from "@/lib/pages";

export const metadata = staticMeta("/tools");
export default function Tools() {
  return <HubPage path="/tools" h1="Tools for planning an order" trail={[["Home", "/"], ["Tools"]]}
    intro="Work out the price, the method, the size and the file before you order. They are free and need no account."
    groups={[{ title: "Pick a tool", cards: STATIC_PAGES.filter((p) => p.path.startsWith("/tools/")).map((p) => ({ href: p.path, title: p.label, text: p.description, art: ART[p.path] })) }]} />;
}
const ART: Record<string, { product: string; placement?: string; method?: string }> = {
  "/tools/price-calculator": { product: "t-shirt", placement: "center-chest" }, "/tools/method-picker": { product: "hat-snapback", placement: "hat-front", method: "embroidery" },
  "/tools/size-guide": { product: "hoodie", placement: "left-chest" }, "/tools/artwork-checklist": { product: "tote-bag", placement: "tote-front" }
};
