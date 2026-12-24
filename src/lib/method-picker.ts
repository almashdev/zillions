// The method picker: three answers (garment, artwork, quantity) to one decoration method, its reason and its price.
// Which methods can do the job comes from the garment and the artwork; between two that can, the cheaper one wins.
import { compareMethods, defaultSpec, FULL_COLOUR, type Quote, type Spec } from "@/lib/price-options";
import type { PrintMethod } from "@/types/database";

export type Garment = "cotton" | "poly" | "polo" | "hat" | "tote";
export type Art = "flat" | "many" | "photo" | "stitched";
export const GARMENTS: Array<{ key: Garment; label: string; note: string; type: string; plural: string }> = [
  { key: "cotton", label: "T-shirt, hoodie or crewneck", note: "Cotton or a cotton blend", type: "t-shirt", plural: "T-shirts" },
  { key: "poly", label: "Performance top", note: "Polyester or stretch fabric", type: "t-shirt", plural: "tops" },
  { key: "polo", label: "Polo or jacket", note: "Staff wear and outerwear", type: "polo", plural: "polo shirts" },
  { key: "hat", label: "Hat", note: "Snapback or dad hat", type: "hat-snapback", plural: "snapback hats" },
  { key: "tote", label: "Tote bag", note: "Cotton canvas", type: "tote-bag", plural: "tote bags" }
];
export const ARTS: Array<{ key: Art; label: string; note: string }> = [
  { key: "flat", label: "One to three flat colours", note: "Text, a simple logo, bold shapes" },
  { key: "many", label: "Many colours or gradients", note: "A detailed logo or an illustration" },
  { key: "photo", label: "A photo, with the softest feel", note: "Ink you can hardly feel on cotton" },
  { key: "stitched", label: "A small logo that looks stitched", note: "Raised thread on the chest or the cap" }
];
const spec = (g: Garment, a: Art, quantity: number): Spec => {
  const type = GARMENTS.find((x) => x.key === g)!.type;
  return { ...defaultSpec(type, "screen_print", quantity), colours: a === "flat" ? 2 : a === "stitched" || g === "hat" ? 1 : FULL_COLOUR, size: a === "stitched" || g === "hat" || g === "polo" ? "small" : "medium" };
};
const CAN: Record<Garment, Record<Art, PrintMethod[]>> = {
  cotton: { flat: ["screen_print", "dtf"], many: ["dtf"], photo: ["dtg"], stitched: ["embroidery"] },
  poly: { flat: ["dtf"], many: ["dtf"], photo: ["dtf"], stitched: ["dtf"] },
  polo: { flat: ["embroidery"], many: ["dtf"], photo: ["dtf"], stitched: ["embroidery"] },
  hat: { flat: ["embroidery"], many: ["embroidery"], photo: ["embroidery"], stitched: ["embroidery"] },
  tote: { flat: ["screen_print", "dtf"], many: ["dtf"], photo: ["dtf"], stitched: ["embroidery"] }
};
const WHY: Record<PrintMethod, string> = {
  screen_print: "Flat colours are what screens do best, and at this quantity the screen charge is spread thin enough to beat every other print.",
  dtf: "A printed film holds every colour and sticks to cotton, blends and polyester, with no setup fee.",
  dtg: "Ink sprayed into cotton gives the softest full-colour print and the finest detail.",
  embroidery: "Thread gives a small logo a raised, lasting finish that suits this garment."
};
export interface Pick { method: PrintMethod; why: string; price: Quote; other: { price: Quote; note: string } | null }
export function pickMethod(g: Garment, a: Art, quantity: number): Pick {
  const s = spec(g, a, quantity); const all = compareMethods(s); const can = CAN[g][a];
  const best = all.find((q) => can.includes(q.method))!;
  let why = WHY[best.method];
  if (g === "hat" && a !== "stitched") why = "Hats are stitched. Artwork with fine detail or many colours needs simplifying first, and we show you how it looks on the proof.";
  else if (g === "poly") why = "Polyester can bleed dye into screen ink and does not hold DTG ink. A DTF film bonds to it and stretches with the fabric.";
  else if (best.method === "dtf" && a === "flat") why = "With flat colours at this quantity, DTF costs less than paying for a screen per colour.";
  const second = all.find((q) => q.method !== best.method && (can.includes(q.method) || (g === "cotton" && a === "photo" && q.method === "dtf") || (g === "cotton" && a === "many" && q.method === "dtg") || (best.method === "embroidery" && g !== "hat" && q.method === "dtf")));
  const note = !second ? "" : best.method === "embroidery" ? "Printed flat, with no digitizing fee." : second.method === "dtg" ? "Softer on cotton, and it costs more." : a === "photo" ? "Costs less, with a thin film you can feel." : second.method === "screen_print" ? "Costs less once the order grows." : "No screens to pay for, so it wins on smaller orders.";
  return { method: best.method, why, price: best, other: second ? { price: second, note } : null };
}
