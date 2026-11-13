// The programmatic page families of the launch set (docs/handoff/SEO_PAGES.md): the facts each page shows and the
// quality gate that decides whether it may be indexed. Every figure is computed for that page by the pricing engine or
// read from the database; a missing fact drops its sentence and never becomes a filler line.
import { calculateLineItemPrice, getExpectedDeliveryRange } from "./pricing/engine";
import { FLAT_SHIPPING_RATE, FREE_SHIPPING_THRESHOLD } from "./pricing/matrices";
import type { DecorationConfig } from "./pricing/types";
import { METHOD_LABEL, PRODUCT_TYPES, QTY_BANDS } from "./site-seo";
import type { PrintMethod, ProductType, SpeedTier } from "@/types/database";

export type ProductTerm = (typeof PRODUCT_TYPES)[number];
export const productBySlug = (slug: string): ProductTerm | undefined => PRODUCT_TYPES.find((p) => p.slug === slug);
export const money = (dollars: number) => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(dollars);
/** The address under /cost, /custom and /shipping is lower case with hyphens; "custom-t-shirts" is the cost term. */
export const costSlug = (p: ProductTerm) => `custom-${p.slug}`;

function config(method: PrintMethod, quantity: number): DecorationConfig {
  const base = { locations: ["front" as const], printSize: "medium" as const, quantity };
  if (method === "screen_print") return { ...base, method, colorCount: 1 };
  if (method === "embroidery") return { ...base, method, stitchCount: 5000, threadColors: 1 };
  return { ...base, method };
}
export const ASSUMPTION: Record<PrintMethod, string> = {
  screen_print: "one ink colour, one print location (front)",
  embroidery: "a 5,000 stitch logo in one thread colour, one location",
  dtf: "a medium full-colour transfer, one print location (front)",
  dtg: "a medium full-colour print on a light garment, one location (front)"
};

export interface Priced { quantity: number; unit: number; setup: number; total: number; perPieceAllIn: number; garment: number; decoration: number }
export function priceAt(type: string, method: PrintMethod, quantity: number, speed: SpeedTier = "standard"): Priced {
  const b = calculateLineItemPrice(type as ProductType, config(method, quantity), speed);
  return { quantity, unit: b.unitPrice, setup: Math.round((b.lineTotal - b.unitPrice * quantity) * 100) / 100, total: b.lineTotal, perPieceAllIn: Math.round((b.lineTotal / quantity) * 100) / 100, garment: b.garmentUnitPrice, decoration: b.decorationPricePerPiece };
}
export const bandTable = (type: string, method: PrintMethod): Priced[] => QTY_BANDS.map((q) => priceAt(type, method, q));
/** The cheapest method for a product at a quantity, with its all-in price per piece. */
export function fromPrice(p: ProductTerm, quantity: number): { method: PrintMethod; perPiece: number; total: number } {
  return p.methods.map((m) => { const x = priceAt(p.type, m, quantity); return { method: m, perPiece: x.perPieceAllIn, total: x.total }; }).sort((a, b) => a.total - b.total)[0]!;
}
export const speedDays = (): Array<{ tier: SpeedTier; label: string; days: [number, number] }> =>
  (["economy", "standard", "rush"] as const).map((tier) => ({ tier, label: tier === "economy" ? "Economy" : tier === "standard" ? "Standard" : "Rush", days: getExpectedDeliveryRange(tier) }));
export const shippingFacts = () => ({ flat: FLAT_SHIPPING_RATE, freeFrom: FREE_SHIPPING_THRESHOLD });

export interface PlaceFacts { slug: string; name: string; province: string; province_name: string; tax_rate_bps: number; carrier: { carrier: string; days_min: number; days_max: number } | null; orders_12m: number; has_facts?: boolean; official_name?: string; area?: string; population?: number | null }

/** The quality gate (SEO_PAGES.md section 3): at least 8 page-specific facts including a real price; a place page also
 *  needs the delivery time to that place from a real carrier row and the place's facts. Below the gate the page is noindex, follow, has no
 *  canonical, is in no sitemap and is linked from no indexed page. */
export function gate(o: { facts: number; hasPrice: boolean; place?: PlaceFacts | null; needsPlace?: boolean }): boolean {
  if (!o.hasPrice || o.facts < 8) return false;
  // a place page also needs the place's own facts (population and coordinates from a named source, kit places hasFacts)
  if (o.needsPlace && (!o.place?.carrier || !o.place.has_facts)) return false;
  return true;
}

export const METHOD_NOTES: Record<PrintMethod, { best: string; priced: string; setup: string }> = {
  screen_print: { best: "Screen printing pushes ink through a mesh screen, one screen per colour. It is the lowest cost per piece on larger runs and gives bold, durable colour on cotton and blends.",
    priced: "The price depends on the number of ink colours and the quantity. Each added colour adds a screen and a pass.", setup: "There is a one-time setup charge per ink colour for the screens, so the cost per piece falls quickly as the quantity grows." },
  embroidery: { best: "Embroidery stitches your logo into the fabric with thread. It suits hats, polos, jackets and heavier garments.",
    priced: "The price depends on the stitch count of the design and the quantity. Larger or denser logos use more stitches.", setup: "There is a one-time digitizing fee to turn your artwork into a stitch file. A repeat order of the same logo reuses that file." },
  dtf: { best: "DTF (direct to film) prints your design on a film and heat-presses it onto the garment. It handles full colour, gradients and small text on cotton, polyester and blends.",
    priced: "The price depends on the print size and the quantity, not on the number of colours.", setup: "There is no setup fee, which makes it a good fit for small runs and many-colour artwork." },
  dtg: { best: "DTG (direct to garment) prints water-based ink straight onto the fabric, like an inkjet printer for clothing. It gives soft, detailed, full-colour prints on cotton.",
    priced: "The price depends on the print size and whether the garment is light or coloured (dark garments need a white base layer).", setup: "There is no setup fee, so a single piece costs the same per piece to print as a short run." }
};
export { METHOD_LABEL, PRODUCT_TYPES, QTY_BANDS };
