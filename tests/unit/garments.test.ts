import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CANVAS, draw, garmentSvg, printBox, sideOf, sidesOf, type Drawn } from "@/lib/garments";
import { PRODUCT_TYPES } from "@/lib/site-seo";
// @ts-expect-error a plain script with no types
import { APP_COPY, appCopy } from "../../scripts/garments-app.mjs";

const TYPES = [...PRODUCT_TYPES.map((p) => p.type), "hat-fitted", "promo"];
const PLACES = ["front", "back", "left_chest", "right_chest", "left_sleeve", "right_sleeve", "hood", "under_brim", "center-chest", "full-front", "left-chest", "upper-back", "lower-hem", "pocket", "neck-label", "sleeve", "full-sleeve", "hat-front", "hat-side", "hat-back", "tote-front"];

/** The outline of a path as points, with every curve cut into small steps. */
function points(d: string): Array<[number, number]> {
  const out: Array<[number, number]> = [];
  for (const m of d.matchAll(/([MLC])([^MLCZ]*)/g)) {
    const n = (m[2]!.match(/-?[\d.]+/g) ?? []).map(Number);
    if (m[1] !== "C") { out.push([n[0]!, n[1]!]); continue; }
    const [x0, y0] = out.at(-1)!;
    for (let i = 1; i <= 24; i++) { const t = i / 24, u = 1 - t, at = (a: number, b: number, c: number, e: number) => u ** 3 * a + 3 * u * u * t * b + 3 * u * t * t * c + t ** 3 * e; out.push([at(x0, n[0]!, n[2]!, n[4]!), at(y0, n[1]!, n[3]!, n[5]!)]); }
  }
  return out;
}
const inside = ([x, y]: [number, number], poly: Array<[number, number]>) => poly.reduce((on, [xi, yi], i) => { const [xj, yj] = poly[(i + poly.length - 1) % poly.length]!; return yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi ? !on : on; }, false);

describe("the garment drawings (REQ-036)", () => {
  it.each(TYPES)("%s has a front and a back that differ in what they show, inside the canvas", (type) => {
    expect(sidesOf(type)).toEqual(expect.arrayContaining(["front", "back"]));
    for (const side of sidesOf(type)) {
      const shapes = draw(type, side, "#CC0000");
      expect(shapes.length, `${type} ${side}`).toBeGreaterThan(6);
      for (const s of shapes.filter((x) => x.fill)) for (const [x, y] of points(s.d)) { expect(x).toBeGreaterThanOrEqual(0); expect(x).toBeLessThanOrEqual(CANVAS); expect(y).toBeGreaterThanOrEqual(0); expect(y).toBeLessThanOrEqual(CANVAS); }
      expect(JSON.stringify(shapes)).not.toContain("NaN");
    }
    if (type !== "tote-bag" && type !== "promo") expect(draw(type, "front", "#CC0000")).not.toEqual(draw(type, "back", "#CC0000"));
  });

  it("keeps every print box on the product", () => {
    for (const type of TYPES) for (const place of PLACES) {
      const b = printBox(type, place); if (!b) continue;
      const cloth = draw(type, sideOf(type, place), "#FFFFFF").filter((s: Drawn) => s.fill).map((s) => points(s.d));
      const a = ((b.turn ?? 0) * Math.PI) / 180, cx = b.x + b.w / 2, cy = b.y + b.h / 2;
      for (const [sx, sy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]] as const) {
        const dx = (sx * b.w) / 2, dy = (sy * b.h) / 2, p: [number, number] = [cx + dx * Math.cos(a) - dy * Math.sin(a), cy + dx * Math.sin(a) + dy * Math.cos(a)];
        expect(cloth.some((c) => inside(p, c)), `${type} ${place} corner ${p.map(Math.round).join(",")}`).toBe(true);
      }
    }
  });

  it("has the wearer's left on the right of the front picture", () => {
    for (const type of ["t-shirt", "hoodie", "polo", "jacket"]) { expect(printBox(type, "left_chest")!.x).toBeGreaterThan(CANVAS / 2 - 1); expect(printBox(type, "right_chest")!.x).toBeLessThan(CANVAS / 2); }
    expect(sideOf("hat-dad", "left_chest")).toBe("left"); expect(sideOf("hoodie", "hood")).toBe("back"); expect(sideOf("t-shirt", "left_chest")).toBe("front");
  });

  it("takes the colour of the garment and leaves room for the folds on black and on white", () => {
    const body = (hex: string) => draw("t-shirt", "front", hex)[0]!.fill;
    expect(body("#CC0000")).toBe("#cc0000"); expect(body("#000000")).not.toBe("#000000"); expect(body("#FFFFFF")).not.toBe("#ffffff");
    expect(garmentSvg("t-shirt", "front", "#1B2A4A")).toContain("#1b2a4a");
  });

  it("is the same file in the app: run node scripts/garments-app.mjs after a change", () => {
    expect(readFileSync(APP_COPY as URL, "utf8")).toBe(appCopy());
  });
});
