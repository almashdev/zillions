// One implementation of "a cart line to a price": the editor shows it and the server charges it. Money leaves here in
// integer cents. The rush minimum of the engine and the extra for 2XL and larger are carried in setupCents, so lineTotal = unit x quantity + setup always holds.
import { isoDay } from '@almash/kit/time';
import { calculateLineItemPrice, getExpectedDeliveryRange } from "./engine";
import { BIG_SIZE_EXTRA } from "./matrices";
import type { DecorationConfig, PrintSize } from "./types";
import { bigPieces } from "@/lib/sizes";
import type { PrintLocation, PrintMethod, Product, SpeedTier } from "@/types/database";

export interface LineInput {
  color: string;
  sizes: Record<string, number>;
  printMethod: PrintMethod;
  locations: PrintLocation[];
  printSize: PrintSize;
  colorCount?: number;
  stitchCount?: number;
  threadColors?: number;
  speedTier: SpeedTier;
  /** how many of the locations pay no setup, because it was made before (setup.ts); the server sets it, never the browser */
  setupPaid?: number;
}
export interface PricedLine { quantity: number; garmentUnitCents: number; decorationUnitCents: number; unitCents: number; setupCents: number; sizeExtraCents: number; lineTotalCents: number }

/** What the designer opens with. The home page's live price is for the same choices, so the two figures are one. */
export const DESIGN_START = { printSize: "large", colorCount: 1, stitchCount: 8000, threadColors: 2, speedTier: "economy" } as const satisfies Partial<LineInput>;
/** The opening size: stitching opens at the medium logo its 8,000 stitches are for, a print at the large one. */
export const startSize = (method: string) => (method === "embroidery" ? "medium" : DESIGN_START.printSize);

const cents = (dollars: number) => Math.round(dollars * 100);

/** What one piece of 2XL or larger adds, in dollars; a store's markup raises it like every other part of the price. */
export const bigSizeExtra = (markupPct = 0): number => cents(BIG_SIZE_EXTRA * (1 + (markupPct > 0 ? markupPct : 0) / 100)) / 100;
/** The extra of a whole line, in cents. */
export const sizeExtraCents = (sizes: Record<string, number>, markupPct = 0): number => bigPieces(sizes) * cents(bigSizeExtra(markupPct));

/** Light or coloured garment for DTG, from the variant colour (relative luminance above 0.4 is light). */
export function dtgShirtType(hex: string | undefined): "light" | "colored" {
  const h = (hex ?? "#ffffff").replace("#", "");
  const r = parseInt(h.slice(0, 2), 16) / 255, g = parseInt(h.slice(2, 4), 16) / 255, b = parseInt(h.slice(4, 6), 16) / 255;
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.4 ? "light" : "colored";
}

export function decorationConfig(product: Pick<Product, "variants">, l: LineInput, quantity: number): DecorationConfig {
  const base = { locations: l.locations, printSize: l.printSize, quantity, setupPaid: l.setupPaid };
  if (l.printMethod === "screen_print") return { ...base, method: "screen_print", colorCount: l.colorCount ?? 1 };
  if (l.printMethod === "embroidery") return { ...base, method: "embroidery", stitchCount: l.stitchCount ?? 5000, threadColors: l.threadColors };
  if (l.printMethod === "dtf") return { ...base, method: "dtf", colorCount: l.colorCount };
  return { ...base, method: "dtg", dtgShirtType: dtgShirtType(product.variants.find((v) => v.color === l.color)?.color_hex) };
}

export function priceLine(product: Pick<Product, "variants" | "product_type">, l: LineInput, markupPct = 0): PricedLine {
  const quantity = Object.values(l.sizes).reduce((a, n) => a + (Number.isInteger(n) && n > 0 ? n : 0), 0);
  const b = withMarkup(calculateLineItemPrice(product.product_type, decorationConfig(product, l, quantity), l.speedTier), markupPct, quantity);
  const garmentUnitCents = cents(b.garmentUnitPrice), decorationUnitCents = cents(b.decorationPricePerPiece);
  const unitCents = garmentUnitCents + decorationUnitCents;
  const extra = sizeExtraCents(l.sizes, markupPct), lineTotalCents = Math.max(cents(b.lineTotal), unitCents * quantity) + extra;
  return { quantity, garmentUnitCents, decorationUnitCents, unitCents, setupCents: lineTotalCents - unitCents * quantity, sizeExtraCents: extra, lineTotalCents };
}

/** A print shop store's price: the Zillions price (the floor) raised by the store's markup, every part in whole cents.
 *  A markup below zero is treated as zero, so a store never sells under the Zillions price. The editor shows the same
 *  numbers the server charges because both call this. */
export function withMarkup<T extends { garmentUnitPrice: number; decorationPricePerPiece: number; setupFees: number; unitPrice: number; subtotal: number; lineTotal: number }>(b: T, markupPct: number, quantity: number): T {
  const m = Number.isFinite(markupPct) && markupPct > 0 ? markupPct : 0;
  if (m === 0) return b;
  const up = (d: number) => Math.round(d * 100 * (1 + m / 100)) / 100;
  const garmentUnitPrice = up(b.garmentUnitPrice), decorationPricePerPiece = up(b.decorationPricePerPiece), unitPrice = Math.round((garmentUnitPrice + decorationPricePerPiece) * 100) / 100;
  // the total is built from the rounded parts: raising the total by itself drifted from the pieces on a large order
  const once = up(Math.round((b.lineTotal - b.unitPrice * quantity) * 100) / 100), lineTotal = Math.round((unitPrice * quantity + once) * 100) / 100;
  return { ...b, garmentUnitPrice, decorationPricePerPiece, unitPrice, setupFees: up(b.setupFees), lineTotal, subtotal: lineTotal };
}
/** Business days from today in Toronto, skipping weekends: an order of the evening does not count from tomorrow. */
export function addBusinessDays(from: Date, days: number): Date {
  const d = new Date(`${isoDay(from)}T12:00:00Z`);
  for (let left = days; left > 0;) { d.setUTCDate(d.getUTCDate() + 1); const w = d.getUTCDay(); if (w !== 0 && w !== 6) left--; }
  return d;
}
export function expectedWindow(speedTier: SpeedTier, from = new Date()): { from: string; to: string } {
  const [min, max] = getExpectedDeliveryRange(speedTier);
  return { from: addBusinessDays(from, min).toISOString().slice(0, 10), to: addBusinessDays(from, max).toISOString().slice(0, 10) };
}

/** The method a product opens with: caps, polos and jackets are stitched, the rest take the first method they are offered with. */
export const usualMethod = (type: string, methods: readonly PrintMethod[]): PrintMethod =>
  (/^(hat-|polo$|jacket$)/.test(type) && methods.includes("embroidery") ? "embroidery" : methods[0] ?? "screen_print");

/** The price of one piece at 24 pieces as the designer opens on it: the "from" figure of the product page and the app. */
export function fromPriceCents(p: Pick<Product, "variants" | "product_type" | "available_methods">, markupPct = 0): number {
  const method = usualMethod(p.product_type, p.available_methods);
  const l = priceLine(p, { ...DESIGN_START, printSize: startSize(method), color: p.variants[0]?.color ?? "", sizes: { M: 24 }, printMethod: method, locations: ["front"] }, markupPct);
  return Math.round(l.lineTotalCents / 24);
}
