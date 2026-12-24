// Which sides a design has, in what order, and which are priced. The app's src/design.ts holds the same rules.
import type { CartSide } from "@/lib/cart/cartStore";
import type { PrintLocation, ProductPrintArea } from "@/types/database";

const ORDER: PrintLocation[] = ["front", "left_chest", "right_chest", "back", "left_sleeve", "right_sleeve", "hood", "under_brim"];
/** The places of a product, front first: a polo or a jacket with no full front opens on the chest, not on the back. */
export const orderPlaces = (areas: ProductPrintArea[]): ProductPrintArea[] => [...areas].sort((a, b) => ORDER.indexOf(a.location) - ORDER.indexOf(b.location));
/** The places that carry artwork, in that order: these are printed and priced, no other. */
export const placesWithArt = (areas: ProductPrintArea[], art: Array<{ place: PrintLocation }>): PrintLocation[] => orderPlaces(areas).map((a) => a.location).filter((l) => art.some((x) => x.place === l));
/** Black or white, whichever shows on that garment colour: where new text and clipart start. */
export function inkOn(hex: string | undefined): "#000000" | "#FFFFFF" {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(hex ?? ""); if (!m) return "#000000";
  const [r, g, b] = m.slice(1).map((x) => parseInt(x, 16)) as [number, number, number];
  return (r * 299 + g * 587 + b * 114) / 1000 < 110 ? "#FFFFFF" : "#000000";
}

/** The files and the preview of one printed side, by storage key: kept in the specs of the order line (src/server/checkout.ts writes it). */
export interface SideFiles { location: PrintLocation; files: string[]; render: string | null }
export const sideFiles = (specs: Record<string, unknown> | null | undefined): SideFiles[] => (Array.isArray(specs?.sides) ? (specs.sides as SideFiles[]) : []);
/** The same with addresses, as the cart and the pages use them. */
export const cartSides = (specs: Record<string, unknown> | null | undefined): CartSide[] => sideFiles(specs).map((s) => ({ location: s.location, files: s.files.map((k) => `/files/${k}`), render: s.render ? `/files/${s.render}` : null }));
/** What a picture of an order line needs, for the app. */
export const linePicture = (specs: Record<string, unknown> | null | undefined) => ({ product_type: typeof specs?.product_type === "string" ? specs.product_type : null, hex: typeof specs?.color_hex === "string" ? specs.color_hex : null, sides: cartSides(specs) });
export interface LineFile { which: string; label: string; key: string }
/** Every file of an order line: the artwork and the mock-up of each printed side. A line from before sides were kept, or artwork added
 *  later, has its one file under `design` or `render`. */
export function lineFiles(specs: Record<string, unknown> | null | undefined, design?: string | null, render?: string | null): LineFile[] {
  const sides = sideFiles(specs).flatMap((s): LineFile[] => {
    const on = s.location.replaceAll("_", " ");
    return [...s.files.map((key, n) => ({ which: `${s.location}-${n + 1}`, label: `Artwork, ${on}${s.files.length > 1 ? ` ${n + 1}` : ""}`, key })), ...(s.render ? [{ which: `${s.location}-render`, label: `Mock-up, ${on}`, key: s.render }] : [])];
  });
  const extra = (key: string | null | undefined, which: string, label: string): LineFile[] => (key && !sides.some((f) => f.key === key) ? [{ which, label, key }] : []);
  return [...extra(design, "design", "Artwork file"), ...sides, ...extra(render, "render", "Mock-up")];
}
