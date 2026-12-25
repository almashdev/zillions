// The designer's rules, copied word for word from the site's editor (src/features/editor/*): option lists, defaults and
// the print sizes a print area allows. Prices are never worked out here: the server does it (POST /shop/price).
import type { PrintArea, PrintMethod, PrintSize, SpeedTier, Variant } from './shop-api.ts';

export const METHOD_LABELS: Record<PrintMethod, { label: string; desc: string }> = {
  screen_print: { label: 'Screen Print', desc: 'Best for 24+ units' }, embroidery: { label: 'Embroidery', desc: 'Thread stitched' }, dtf: { label: 'DTF', desc: 'No minimums' }, dtg: { label: 'DTG', desc: 'Photo quality' }
};
export const SPEEDS: Array<{ value: SpeedTier; label: string; modifier: string }> = [
  { value: 'economy', label: 'Economy', modifier: '-5%' }, { value: 'standard', label: 'Standard', modifier: 'Base price' }, { value: 'rush', label: 'Rush', modifier: '+20%' }
];
export const STITCH_OPTIONS = [5000, 6000, 7000, 8000, 9000, 10000, 12000, 15000, 18000, 20000];
export const STITCH_BY_SIZE: Partial<Record<PrintSize, number>> = { small: 5000, medium: 8000, large: 12000 };
const ALL_SIZES: Array<{ value: PrintSize; label: string; desc: string; maxW: number; maxH: number }> = [
  { value: 'small', label: 'Small', desc: 'up to 4"x4"', maxW: 4, maxH: 4 }, { value: 'medium', label: 'Medium', desc: 'up to 9"x9"', maxW: 9, maxH: 9 },
  { value: 'large', label: 'Large', desc: 'up to 14"x16"', maxW: 14, maxH: 16 }, { value: 'custom', label: 'Custom', desc: 'contact us', maxW: 0, maxH: 0 }
];
/** The print sizes a print area allows (the site's src/lib/editor/print-size.ts). */
export function printSizesFor(area?: Pick<PrintArea, 'max_width_inches' | 'max_height_inches'>) {
  if (!area) return ALL_SIZES;
  return ALL_SIZES.filter((s) => s.value === 'custom' || s.value === 'small' || (s.maxW <= area.max_width_inches && s.maxH <= area.max_height_inches));
}
/** The size in force: the chosen one, or the largest allowed one when the area does not take it. */
export function effectiveSize(value: PrintSize, area?: Pick<PrintArea, 'max_width_inches' | 'max_height_inches'>): PrintSize {
  const sizes = printSizesFor(area);
  if (sizes.some((s) => s.value === value)) return value;
  return [...sizes].reverse().find((s) => s.value !== 'custom')!.value;
}
/** 24 pieces in the second size, as the editor starts. */
export function initialBreakdown(variant?: Pick<Variant, 'sizes'>, quantity?: number): Record<string, number> {
  const n = quantity && Number.isInteger(quantity) && quantity >= 1 && quantity <= 10_000 ? quantity : 24;
  const out: Record<string, number> = {};
  const sizes = variant?.sizes ?? [];
  sizes.forEach((s, i) => { out[s] = i === Math.min(1, sizes.length - 1) ? n : 0; });   // the second size (M usually), or the only one, as on the site
  return out;
}
/** Sizes of the newly chosen colour keep the quantities typed for sizes both colours have. */
export function carrySizes(prev: Record<string, number>, variant?: Pick<Variant, 'sizes'>): Record<string, number> {
  const out: Record<string, number> = {};
  (variant?.sizes ?? []).forEach((s) => { out[s] = prev[s] ?? 0; });
  return out;
}
const SIDE_ORDER = ['front', 'left_chest', 'right_chest', 'back', 'left_sleeve', 'right_sleeve', 'hood', 'under_brim'];
const rank = (l: string) => { const i = SIDE_ORDER.indexOf(l); return i < 0 ? SIDE_ORDER.length : i; };
/** The sides of a product, front first: with no full front, the chest, not the back. */
export const orderSides = <T extends { location: string }>(areas: T[]): T[] => [...areas].sort((x, y) => rank(x.location) - rank(y.location));
/** The sides that carry artwork, in the same order: these are printed and priced, no other. */
export const sidesWithArt = (areas: Array<{ location: string }>, layers: Array<{ side: string; kind?: string; text?: string }>): string[] => orderSides(areas).map((a) => a.location).filter((l) => layers.some((x) => x.side === l && !noWords(x)));
/** A text whose words were all deleted: it prints nothing, so its side is not priced. */
export const noWords = (x: { kind?: string; text?: string }): boolean => x.kind === 'text' && !x.text?.trim();
/** The line the server prices and the cart keeps. */
export function lineOf(o: { productId: string; color: string; sizeBreakdown: Record<string, number>; printMethod: PrintMethod; locations: string[]; colorCount: number; stitchCount: number; threadColors: number; printSize: PrintSize; speedTier: SpeedTier; designFileUrl?: string | null; canvasRenderUrl?: string | null }) {
  const positive = Object.fromEntries(Object.entries(o.sizeBreakdown).filter(([, n]) => n > 0));
  return { productId: o.productId, color: o.color, sizeBreakdown: positive, printMethod: o.printMethod, locations: o.locations, speedTier: o.speedTier, designFileUrl: o.designFileUrl ?? null, canvasRenderUrl: o.canvasRenderUrl ?? null,
    specs: { color_count: o.printMethod === 'screen_print' ? o.colorCount : undefined, stitch_count: o.printMethod === 'embroidery' ? o.stitchCount : undefined, thread_colors: o.printMethod === 'embroidery' ? o.threadColors : undefined, print_size: o.printSize } };
}
/** Where the artwork sits on the preview: the print area's box, as fractions of the picture (the site's getPrintAreaBounds). */
export const areaBox = (a: Pick<PrintArea, 'canvas_x_pct' | 'canvas_y_pct' | 'canvas_width_pct' | 'canvas_height_pct'>) => ({ left: a.canvas_x_pct / 100, top: a.canvas_y_pct / 100, width: a.canvas_width_pct / 100, height: a.canvas_height_pct / 100 });
/** Ink colours, printed on the product. */
export const BLACK_INK = '#000000', WHITE_INK = '#FFFFFF';   // style-allow: ink on a product, not a colour of the app
/** Black or white, whichever shows on that garment colour: where new text and clipart start. */
export function inkOn(hex: string | undefined): typeof BLACK_INK | typeof WHITE_INK {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex ?? ''); if (!m) return BLACK_INK;
  const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16)) as [number, number, number];
  return (r * 299 + g * 587 + b * 114) / 1000 < 110 ? WHITE_INK : BLACK_INK;
}
