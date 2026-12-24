// The price calculator of the public pages (cost, services, product, brand and tool pages): one spec of the design,
// priced with every method that works on the garment, by the same engine the checkout uses.
import { calculateLineItemPrice, getExpectedDeliveryRange } from "@/lib/pricing/engine";
import { FLAT_SHIPPING_RATE, FREE_SHIPPING_THRESHOLD } from "@/lib/pricing/matrices";
import type { DecorationConfig } from "@/lib/pricing/types";
import { PRODUCT_TYPES, QTY_BANDS } from "@/lib/site-seo";
import type { PrintLocation, PrintMethod, ProductType, SpeedTier } from "@/types/database";

export const FULL_COLOUR = 7;
export type DesignSize = "small" | "medium" | "large";
export interface Spec { type: string; quantity: number; colours: number; size: DesignSize; places: 1 | 2 | 3; dark: boolean; speed: SpeedTier }
export const MAX_QTY = 10_000;
export const clampQty = (n: number) => (Number.isFinite(n) ? Math.min(MAX_QTY, Math.max(1, Math.round(n))) : 1);
/** Stitches we price for a logo of each size. */
export const STITCHES: Record<DesignSize, number> = { small: 5000, medium: 8000, large: 12000 };
export const SIZE_TEXT: Record<DesignSize, string> = { small: "Up to 5 in", medium: "Up to 10 in", large: "Up to 15 in" };

/** The spec the price tables of a method assume, so the calculator opens on the figure the page prints. */
export function defaultSpec(type: string, method: PrintMethod, quantity = 50): Spec {
  return { type, quantity, colours: method === "dtf" || method === "dtg" ? FULL_COLOUR : 1, size: method === "embroidery" ? "small" : "medium", places: 1, dark: false, speed: "standard" };
}
const PLACES: PrintLocation[] = ["front", "back", "left_sleeve"];
/** Null when the method cannot make the design (screen printing goes to 6 colours). */
export function configFor(s: Spec, method: PrintMethod): DecorationConfig | null {
  const base = { locations: PLACES.slice(0, s.places), printSize: s.size, quantity: s.quantity };
  if (method === "screen_print") return s.colours > 6 ? null : { ...base, method, colorCount: s.colours };
  if (method === "embroidery") return { ...base, method, stitchCount: STITCHES[s.size], threadColors: Math.min(8, s.colours >= FULL_COLOUR ? 8 : s.colours) };
  if (method === "dtf") return { ...base, method, colorCount: s.colours };
  return { ...base, method, dtgShirtType: s.dark ? "colored" : "light" };
}
export interface Quote { method: PrintMethod; quantity: number; each: number; total: number; setup: number }
export function quoteFor(s: Spec, method: PrintMethod): Quote | null {
  const cfg = configFor(s, method); if (!cfg) return null;
  const b = calculateLineItemPrice(s.type as ProductType, cfg, s.speed);
  return { method, quantity: s.quantity, each: Math.round((b.lineTotal / s.quantity) * 100) / 100, total: b.lineTotal, setup: b.setupFees };
}
export const methodsOf = (type: string): PrintMethod[] => PRODUCT_TYPES.find((p) => p.type === type)?.methods ?? ["screen_print", "embroidery", "dtf", "dtg"];
/** Every method that works, cheapest first. */
export const compareMethods = (s: Spec): Quote[] => methodsOf(s.type).map((m) => quoteFor(s, m)).filter((q): q is Quote => !!q).sort((a, b) => a.total - b.total);
/** The next quantity where a piece costs less, with its price. */
export function nextBreak(s: Spec, method: PrintMethod): Quote | null {
  const now = quoteFor(s, method); if (!now) return null;
  for (const q of QTY_BANDS) if (q > s.quantity) { const n = quoteFor({ ...s, quantity: q }, method); if (n && n.each < now.each) return n; }
  return null;
}
/** The smallest order at which screen printing costs less than DTF for a design of so many colours, up to 1,000 pieces. */
export function screenBeatsDtf(type: string, colours: number, size: DesignSize = "medium"): number | null {
  const less = (q: number) => { const s = { ...defaultSpec(type, "screen_print", q), colours, size }; const a = quoteFor(s, "screen_print"), b = quoteFor(s, "dtf"); return !!a && !!b && a.total < b.total; };
  let from: number | null = null;
  for (let q = 1; q <= 1000; q++) { if (less(q)) from ??= q; else from = null; }
  return from;
}
export const deliveryDays = (speed: SpeedTier) => getExpectedDeliveryRange(speed);
export const shippingFor = (total: number) => (total >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING_RATE);
