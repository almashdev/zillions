// The bundles: names, words and pictures. What is in each one is the quote form's pre-fill (one list, src/lib/quote-form.ts),
// and the price is the bundles setting; the price here is used when the setting has none.
import { inkOn } from "@/lib/editor/sides";
import { calculateLineItemPrice } from "@/lib/pricing/engine";
import type { DecorationConfig } from "@/lib/pricing/types";
import { BUNDLE_PREFILLS, type Prefill } from "@/lib/quote-form";
import { METHOD_LABEL, PRODUCT_TYPES } from "@/lib/site-seo";
import type { ProductType } from "@/types/database";

interface BundleWords { id: string; name: string; tagline: string; priceCAD: number; colours: Record<string, string>; ink: string }
const WORDS: BundleWords[] = [
  { id: "starter-team", name: "Starter Team Pack", tagline: "For small teams, clubs and new businesses getting branded.", priceCAD: 1075, colours: { "t-shirt": "#CC0000", "hat-snapback": "#0A0A0A" }, ink: "#FFFFFF" },
  { id: "full-team", name: "Full Team Kit", tagline: "Shirt, hoodie and hat for sports teams, company events and staff.", priceCAD: 1949, colours: { "t-shirt": "#FFFFFF", hoodie: "#1B2A4A", "hat-snapback": "#1B2A4A" }, ink: "#F2B632" },
  { id: "event-pack", name: "Event Pack", tagline: "Staff and volunteer shirts and hats for festivals, markets and events.", priceCAD: 1679, colours: { "t-shirt": "#F2B632", "hat-snapback": "#0A0A0A" }, ink: "#0A0A0A" },
  { id: "merch-drop", name: "Merch Drop", tagline: "Launch a merch line with shirts, hoodies and hats.", priceCAD: 2275, colours: { "t-shirt": "#0A0A0A", hoodie: "#C8C8C0", "hat-snapback": "#CC0000" }, ink: "#CC0000" },
  { id: "corporate-gift", name: "Corporate Gift Set", tagline: "Embroidery on every piece. A gift clients keep wearing.", priceCAD: 1369, colours: { polo: "#1B2A4A", "hat-snapback": "#C8C8C0" }, ink: "#FFFFFF" },
  { id: "all-in", name: "All-In Package", tagline: "Fifty of each: the whole team dressed in one order.", priceCAD: 3339, colours: { "t-shirt": "#FFFFFF", hoodie: "#0A0A0A", "hat-snapback": "#CC0000" }, ink: "#CC0000" },
];

export interface BundleItem { type: string; quantity: number; name: string; detail: string; place: string; colour: string; ink: string; stitched: boolean }
export interface Bundle { id: string; name: string; tagline: string; items: BundleItem[]; pieces: number; price: number; perPiece: number; apart: number; best: boolean }

const PLACE_WORDS: Record<string, string> = { front: "front", left_chest: "left chest" };
const HAT_PLACE: Record<string, string> = { front: "front", left_chest: "left side" };

function item(p: Prefill, w: BundleWords): BundleItem {
  const type = p.productType, hat = type.startsWith("hat"), product = PRODUCT_TYPES.find((x) => x.type === type)!, colours = p.colorCount ?? p.threadColors ?? 1, place = p.locations[0]!;
  const colour = w.colours[type] ?? "#FFFFFF";
  return { type, quantity: p.quantity, name: hat ? "hats" : product.plural, detail: `${METHOD_LABEL[p.method]}, ${colours} ${colours === 1 ? "colour" : "colours"}, ${(hat ? HAT_PLACE : PLACE_WORDS)[place] ?? "front"}`, place, colour, ink: inkOn(colour, w.ink), stitched: p.method === "embroidery" };
}
/** The same items bought one by one at the standard speed, from the engine the checkout uses. */
const apartPrice = (id: string) => BUNDLE_PREFILLS[id]!.reduce((sum, p) => sum + calculateLineItemPrice(p.productType as ProductType,
  { method: p.method, locations: p.locations, printSize: "medium", quantity: p.quantity, colorCount: p.colorCount, stitchCount: p.stitchCount, threadColors: p.threadColors } as DecorationConfig, "standard").lineTotal, 0);

/** Every bundle with its price from settings (cents, by id). `best` marks the lowest price a piece, and nothing else is ever claimed. */
export function bundleList(cents: Record<string, number> = {}): Bundle[] {
  const all = WORDS.map((w) => {
    const items = BUNDLE_PREFILLS[w.id]!.map((p) => item(p, w)), pieces = items.reduce((n, i) => n + i.quantity, 0), price = cents[w.id] ? cents[w.id]! / 100 : w.priceCAD;
    return { id: w.id, name: w.name, tagline: w.tagline, items, pieces, price, perPiece: price / pieces, apart: apartPrice(w.id), best: false };
  });
  const low = Math.min(...all.map((b) => b.perPiece));
  return all.map((b) => ({ ...b, best: b.perPiece === low }));
}
