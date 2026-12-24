// The quote form's product types, print locations and bundle pre-fills: the site's quote page and the native app read the same lists.
// Bundle pre-fill configs matching bundles page IDs
import { calculatePriceRange } from "@/lib/pricing/engine";
import type { DecorationConfig, PrintSize } from "@/lib/pricing/types";
import type { PrintLocation, PrintMethod, ProductType, SpeedTier } from "@/types/database";

export interface Prefill { productType: string; productStyle: string; quantity: number; method: PrintMethod; colorCount?: number; stitchCount?: number; threadColors?: number; locations: PrintLocation[] }
export const BUNDLE_PREFILLS: Record<string, Prefill[]> = {
  "starter-team": [
    { productType: "t-shirt", productStyle: "25 T-Shirts", quantity: 25, method: "screen_print", colorCount: 2, locations: ["front"] },
    { productType: "hat-snapback", productStyle: "25 Hats", quantity: 25, method: "embroidery", stitchCount: 8000, threadColors: 2, locations: ["left_chest"] },
  ],
  "full-team": [
    { productType: "t-shirt", productStyle: "25 T-Shirts", quantity: 25, method: "screen_print", colorCount: 2, locations: ["front"] },
    { productType: "hat-snapback", productStyle: "25 Hats", quantity: 25, method: "embroidery", stitchCount: 8000, threadColors: 2, locations: ["left_chest"] },
    { productType: "hoodie", productStyle: "25 Hoodies", quantity: 25, method: "embroidery", stitchCount: 8000, threadColors: 2, locations: ["left_chest"] },
  ],
  "event-pack": [
    { productType: "t-shirt", productStyle: "50 T-Shirts", quantity: 50, method: "screen_print", colorCount: 1, locations: ["front"] },
    { productType: "hat-snapback", productStyle: "50 Hats", quantity: 50, method: "embroidery", stitchCount: 5000, threadColors: 1, locations: ["front"] },
  ],
  "merch-drop": [
    { productType: "t-shirt", productStyle: "50 T-Shirts", quantity: 50, method: "screen_print", colorCount: 3, locations: ["front"] },
    { productType: "hoodie", productStyle: "25 Hoodies", quantity: 25, method: "screen_print", colorCount: 3, locations: ["front"] },
    { productType: "hat-snapback", productStyle: "25 Hats", quantity: 25, method: "embroidery", stitchCount: 8000, threadColors: 3, locations: ["front"] },
  ],
  "corporate-gift": [
    { productType: "polo", productStyle: "25 Polo Shirts", quantity: 25, method: "embroidery", stitchCount: 8000, threadColors: 2, locations: ["left_chest"] },
    { productType: "hat-snapback", productStyle: "25 Hats", quantity: 25, method: "embroidery", stitchCount: 8000, threadColors: 2, locations: ["left_chest"] },
  ],
  "all-in": [
    { productType: "t-shirt", productStyle: "50 T-Shirts", quantity: 50, method: "screen_print", colorCount: 2, locations: ["front"] },
    { productType: "hoodie", productStyle: "50 Hoodies", quantity: 50, method: "screen_print", colorCount: 2, locations: ["front"] },
    { productType: "hat-snapback", productStyle: "50 Hats", quantity: 50, method: "embroidery", stitchCount: 8000, threadColors: 2, locations: ["left_chest"] },
  ],
};

export const PRODUCT_TYPES = [
  { value: "t-shirt", label: "T-Shirt" },
  { value: "hoodie", label: "Hoodie" },
  { value: "crewneck", label: "Crewneck" },
  { value: "hat-snapback", label: "Hat (Snapback)" },
  { value: "hat-fitted", label: "Hat (Fitted)" },
  { value: "hat-dad", label: "Hat (Dad Hat)" },
  { value: "tote-bag", label: "Tote Bag" },
  { value: "long-sleeve", label: "Long Sleeve" },
  { value: "polo", label: "Polo" },
  { value: "jacket", label: "Jacket" },
  { value: "promo", label: "Promo Product" },
];

export const LOCATIONS: { value: PrintLocation; label: string }[] = [
  { value: "front", label: "Front" },
  { value: "back", label: "Back" },
  { value: "left_chest", label: "Left Chest" },
  { value: "right_chest", label: "Right Chest" },
  { value: "left_sleeve", label: "Left Sleeve" },
  { value: "right_sleeve", label: "Right Sleeve" },
];

export interface EstimateItem { productType: string; quantity: number; method: PrintMethod; locations: PrintLocation[]; colorCount: number; stitchCount: number; threadColors?: number; printSize: PrintSize; speedTier: SpeedTier }
/** The price range of one quote item in CAD dollars (the same figure the quote page shows), or null when it cannot be priced. */
export function itemEstimate(item: EstimateItem): { low: number; high: number } | null {
  try {
    const base = { locations: item.locations, printSize: item.printSize, quantity: item.quantity };
    let config: DecorationConfig;
    if (item.method === "screen_print") config = { ...base, method: "screen_print", colorCount: item.colorCount };
    else if (item.method === "embroidery") config = { ...base, method: "embroidery", stitchCount: item.stitchCount, threadColors: item.threadColors };
    else if (item.method === "dtf") config = { ...base, method: "dtf" };
    else config = { ...base, method: "dtg" };
    return calculatePriceRange(item.productType as ProductType, config, item.speedTier);
  } catch {
    return null;
  }
}
