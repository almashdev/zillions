import { describe, expect, test } from "vitest";
import { calculateLineItemPrice, getQtyNudge, qtyBreaks } from "@/lib/pricing/engine";
import { decorationConfig, priceLine, withMarkup, type LineInput } from "@/lib/pricing/line";
import { itemEstimate, BUNDLE_PREFILLS } from "@/lib/quote-form";
import type { PrintMethod, Product } from "@/types/database";
import { readFileSync } from "node:fs";

// The price a buyer sees is the price the server charges, and a quantity break never surprises.
const product = { product_type: "t-shirt", variants: [{ color: "Black", color_hex: "#000000" }, { color: "White", color_hex: "#ffffff" }] } as unknown as Pick<Product, "variants" | "product_type">;
const line = (printMethod: PrintMethod, qty: number, x: Partial<LineInput> = {}): LineInput => ({ color: "Black", sizes: { M: qty }, printMethod, locations: ["front"], printSize: "large", speedTier: "standard", ...x });
const METHODS: PrintMethod[] = ["screen_print", "embroidery", "dtf", "dtg"];

describe("one price everywhere", () => {
  test("the panel beside the canvas and the cart agree to the cent, for every method, speed, markup and size of order", () => {
    for (const m of METHODS) for (const speedTier of ["economy", "standard", "rush"] as const) for (const markup of [0, 17.5]) for (const q of [1, 11, 23, 24, 48, 50, 99, 145, 500, 10_000]) {
      const l = line(m, q, { speedTier, colorCount: m === "screen_print" ? 3 : undefined, stitchCount: 9000, threadColors: 4, locations: ["front", "back"] });
      const panel = withMarkup(calculateLineItemPrice("t-shirt", decorationConfig(product, l, q), speedTier), markup, q), cart = priceLine(product, l, markup);
      expect(Math.abs(Math.round(panel.lineTotal * 100) - cart.lineTotalCents), `${m} ${speedTier} ${markup} ${q}`).toBe(0);
      expect(cart.setupCents, "the setup fee is in it").toBeGreaterThanOrEqual(m === "screen_print" ? 60000 : 0);
      expect(cart.unitCents * q + cart.setupCents).toBe(cart.lineTotalCents);
    }
  });
  test("the editor builds its price with the server's function, so a DTF print is never shown cheaper than it is charged", () => {
    const src = readFileSync("src/features/editor/CanvasEditor.tsx", "utf8");
    expect(src).toContain("decorationConfig(product,");
    expect(src).not.toMatch(/method: "dtf"/);
  });
  test("no fee is typed into the editor or the app: they are read from the price tables", () => {
    for (const f of ["src/features/editor/ColorCountSelector.tsx", "src/features/editor/StitchCountSelector.tsx", "apps/zillions-native/src/screens/Product.tsx"]) expect(readFileSync(f, "utf8"), f).not.toMatch(/fee[^\n]*\$\d/i);
  });
  test("nothing chosen costs nothing", () => { expect(priceLine(product, line("dtg", 0))).toMatchObject({ quantity: 0, lineTotalCents: 0 }); });
  test("a quote estimate counts the thread colours", () => {
    const it = { productType: "polo", quantity: 50, method: "embroidery" as const, locations: ["front" as const], colorCount: 1, stitchCount: 8000, printSize: "large" as const, speedTier: "standard" as const };
    expect(itemEstimate({ ...it, threadColors: 8 })!.low).toBeGreaterThan(itemEstimate({ ...it, threadColors: 1 })!.low);
  });
});

describe("quantity breaks", () => {
  test("each method names its own next break, and the price per piece never goes up with quantity", () => {
    for (const m of METHODS) {
      const cfg = (q: number) => decorationConfig(product, line(m, q, { colorCount: 2, stitchCount: 8000 }), q);
      const breaks = qtyBreaks(cfg(1));
      let last = Infinity;
      for (const b of breaks) { const u = calculateLineItemPrice("t-shirt", cfg(b), "standard").unitPrice; expect(u, `${m} ${b}`).toBeLessThanOrEqual(last); last = u; }
      const n = getQtyNudge(1, "t-shirt", cfg(1), "standard");
      expect(breaks, m).toContain(n.nextTierQty);
      expect(calculateLineItemPrice("t-shirt", cfg(n.nextTierQty! - 1), "standard").unitPrice, `${m}: the price changes at the break, not before`).toBeGreaterThan(calculateLineItemPrice("t-shirt", cfg(n.nextTierQty!), "standard").unitPrice);
    }
  });
  test("when more pieces cost less in total, the buyer is told", () => {
    const cfg = decorationConfig(product, line("screen_print", 23, { colorCount: 6 }), 23);
    const a = calculateLineItemPrice("t-shirt", cfg, "standard").lineTotal, b = calculateLineItemPrice("t-shirt", { ...cfg, quantity: 24 }, "standard").lineTotal;
    const n = getQtyNudge(23, "t-shirt", cfg, "standard");
    expect(b).toBeLessThan(a);
    expect(n).toMatchObject({ nextTierQty: 24, nextTierTotal: b });
    expect(n.lessInTotal).toBeCloseTo(a - b, 2);
    expect(getQtyNudge(1, "t-shirt", cfg, "standard").lessInTotal).toBe(0);
  });
});

test("every bundle can be priced by the engine", () => {
  for (const [id, items] of Object.entries(BUNDLE_PREFILLS)) for (const i of items) expect(itemEstimate({ colorCount: 1, stitchCount: 8000, printSize: "medium", speedTier: "standard", ...i }), id).not.toBeNull();
});
