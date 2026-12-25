// Which sides a design has, in what order, and which are priced. The app's src/design.ts holds the same rules.
import type { CartSide } from "@/lib/cart/cartStore";
import type { PrintLocation, ProductPrintArea } from "@/types/database";

const ORDER: PrintLocation[] = ["front", "left_chest", "right_chest", "back", "left_sleeve", "right_sleeve", "hood", "under_brim"];
/** The places of a product, front first: a polo or a jacket with no full front opens on the chest, not on the back. */
export const orderPlaces = (areas: ProductPrintArea[]): ProductPrintArea[] => [...areas].sort((a, b) => ORDER.indexOf(a.location) - ORDER.indexOf(b.location));
/** The places that carry artwork, in that order: these are printed and priced, no other. */
export const placesWithArt = (areas: ProductPrintArea[], art: Array<{ place: PrintLocation }>): PrintLocation[] => orderPlaces(areas).map((a) => a.location).filter((l) => art.some((x) => x.place === l));
const LUMA = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i;
/** How light a colour is, 0 to 255. Not a colour: 255, as a white garment. */
const light = (hex: string | undefined): number => { const m = LUMA.exec(hex ?? ""); return m ? (parseInt(m[1]!, 16) * 299 + parseInt(m[2]!, 16) * 587 + parseInt(m[3]!, 16) * 114) / 1000 : 255; };
/** An ink that shows on that garment colour: the wanted one when it stands out, else black or white (where new text and clipart start). */
export const inkOn = (garment: string | undefined, wanted?: string): string => (wanted && Math.abs(light(garment) - light(wanted)) > 64 ? wanted : light(garment) < 110 ? "#FFFFFF" : "#000000");

/** The files and the preview of one printed side, by storage key: kept in the specs of the order line (src/server/checkout.ts writes it). */
export interface SideFiles { location: PrintLocation; files: string[]; render: string | null }
export const sideFiles = (specs: Record<string, unknown> | null | undefined): SideFiles[] => (Array.isArray(specs?.sides) ? (specs.sides as SideFiles[]) : []);
/** The files of one side in the order they are kept: what prints as it was sent, then the pictures changed with the picture tools, then the
 *  originals of those. A changed picture is made on the page like a preview, so its key starts with renders/: what follows it is an original. */
export const sideList = (asSent: string[], changed: string[], originals: string[]): string[] => [...new Set([...asSent, ...changed, ...originals])];
const isOriginal = (files: string[], n: number): boolean => { const first = files.findIndex((k) => k.startsWith("renders/")); return first >= 0 && n > first && !files[n]!.startsWith("renders/"); };
/** The same with addresses, as the cart and the pages use them. */
export const cartSides = (specs: Record<string, unknown> | null | undefined): CartSide[] => sideFiles(specs).map((s) => ({ location: s.location, files: s.files.map((k) => `/files/${k}`), render: s.render ? `/files/${s.render}` : null }));
/** The line's file came after the design: the customer sent another one on the order page, so the pictures show the old design. */
export const newArtwork = (sides: SideFiles[], design?: string | null): boolean => !!design && sides.some((s) => s.files.length > 0) && !sides.some((s) => s.files.includes(design));
/** The sides to draw on a customer's order: none once new artwork was sent, because the pictures show the design before it. */
export const drawnSides = (specs: Record<string, unknown> | null | undefined): CartSide[] => (specs?.new_artwork === true ? [] : cartSides(specs));
/** What a picture of an order line needs, for the app. */
export const linePicture = (specs: Record<string, unknown> | null | undefined) => ({ product_type: typeof specs?.product_type === "string" ? specs.product_type : null, hex: typeof specs?.color_hex === "string" ? specs.color_hex : null, sides: drawnSides(specs) });
export interface LineFile { which: string; label: string; key: string }
/** Every file of an order line: the artwork and the mock-up of each printed side. A line from before sides were kept, or artwork added
 *  later, has its one file under `design` or `render`. */
export function lineFiles(specs: Record<string, unknown> | null | undefined, design?: string | null, render?: string | null): LineFile[] {
  // the customer swapped the file on the order page: the files of the sides are the ones before it
  const has = sideFiles(specs), swapped = newArtwork(has, design);
  const sides = has.flatMap((s): LineFile[] => {
    const on = s.location.replaceAll("_", " ");
    const print = s.files.filter((_, n) => !isOriginal(s.files, n)).length, more = s.files.length - print, nr = (n: number, of: number) => (of > 1 ? ` ${n}` : "");
    return [...s.files.map((key, n) => ({ which: `${s.location}-${n + 1}`, key, label: isOriginal(s.files, n) ? `Original before edits, do not print, ${on}${nr(n - print + 1, more)}` : `${swapped ? "Replaced artwork, do not print" : "Artwork"}, ${on}${nr(n + 1, print)}` })), ...(s.render ? [{ which: `${s.location}-render`, label: `${swapped ? "Mock-up before the new artwork" : "Mock-up"}, ${on}`, key: s.render }] : [])];
  });
  const extra = (key: string | null | undefined, which: string, label: string): LineFile[] => (key && !sides.some((f) => f.key === key) ? [{ which, label, key }] : []);
  return [...extra(design, "design", swapped ? "New artwork, use this" : "Artwork file"), ...sides, ...extra(render, "render", "Mock-up")];
}
