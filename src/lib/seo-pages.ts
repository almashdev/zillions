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

/** A municipality by the name that tells it apart: the county, township or region of a name a town has too says so ("Hamilton Township"). */
export const municipality = (slug: string, name: string): string => { const kind = /-(county|township|region)$/.exec(slug)?.[1]; return kind && !name.toLowerCase().includes(kind) ? `${name} ${kind[0]!.toUpperCase()}${kind.slice(1)}` : name; };
export const placeNamed = <T extends { slug: string; name: string }>(p: T): T => ({ ...p, name: municipality(p.slug, p.name) });
/** What a title may call a place of the shipping table. */
export const dbPlaceNames = (p: Pick<PlaceFacts, "name" | "province" | "province_name">): string[] => [`${p.name}, ${p.province_name}`, `${p.name}, ${p.province}`];

export const METHOD_NOTES: Record<PrintMethod, { best: string; priced: string; setup: string }> = {
  screen_print: { best: "Screen printing pushes ink through a mesh screen, one screen per colour. It costs least on larger runs of one or two colours, and gives bold, lasting colour on cotton and blends.",
    priced: "The price depends on the number of ink colours and the quantity. Each added colour adds a screen and a pass.", setup: "There is one setup charge per order for each ink colour, for the screens, so the cost per piece falls quickly as the quantity grows." },
  embroidery: { best: "Embroidery stitches your logo into the fabric with thread. It suits hats, polos, jackets and heavier garments.",
    priced: "The price depends on the stitch count of the design and the quantity. Larger or denser logos use more stitches.", setup: "There is a one-time digitizing fee to turn your artwork into a stitch file. Press Order again on a paid order and the file is used again at no charge." },
  dtf: { best: "DTF (direct to film) prints your design on a film and heat-presses it onto the garment. It handles full colour, gradients and small text on cotton, polyester and blends.",
    priced: "The price depends on the print size, the number of colours and the quantity.", setup: "There is no setup fee, which makes it a good fit for small runs and full-colour artwork." },
  dtg: { best: "DTG (direct to garment) prints water-based ink straight onto the fabric, like an inkjet printer for clothing. It gives soft, detailed, full-colour prints on cotton.",
    priced: "The price depends on the print size and whether the garment is light or coloured (dark garments need a white base layer).", setup: "There is no setup fee, so you can order a single piece." }
};
export { METHOD_LABEL, PRODUCT_TYPES, QTY_BANDS };
