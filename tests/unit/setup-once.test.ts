import { describe, expect, it } from "vitest";
import { priceLine } from "@/lib/pricing/line";
import { setupDone, setupPlaces } from "@/lib/pricing/setup";

const logo = "designs/2026/12/00000000-0000-4000-8000-000000000001.png", other = "designs/2026/12/00000000-0000-4000-8000-000000000002.png";
const line = (o: object = {}) => ({ color: "Black", sizes: { M: 10 }, printMethod: "embroidery" as const, locations: ["left_chest" as const], printSize: "medium" as const, stitchCount: 8000, threadColors: 2, speedTier: "standard" as const,
  designKey: logo, sides: [{ location: "left_chest" as const, files: [logo], render: null }], ...o });
const polo = { product_type: "polo" as const, variants: [] };

describe("setup is paid once", () => {
  it("a second colour of the same design pays no digitizing", () => expect(setupDone([line(), line({ color: "White" })], [])).toEqual([[], ["left_chest"]]));
  it("another design, size, place or stitch count pays its own", () => {
    for (const o of [{ designKey: other, sides: [{ location: "left_chest", files: [other], render: null }] }, { printSize: "large" }, { stitchCount: 9000 }, { locations: ["back"], sides: [{ location: "back", files: [logo], render: null }] }])
      expect(setupDone([line(), line(o)], [])[1]).toEqual([]);
  });
  it("a repeat order uses the stitch file again, and screens are made again", () => {
    expect(setupDone([line()], setupPlaces(line()))).toEqual([["left_chest"]]);
    const ink = line({ printMethod: "screen_print" as const, colorCount: 2 });
    expect(setupDone([ink], setupPlaces(ink))).toEqual([[]]);
    expect(setupDone([ink, ink], [])[1]).toEqual(["left_chest"]);
  });
  it("a place without artwork pays, and new artwork is not the old design", () => {
    expect(setupPlaces(line({ designKey: null, sides: [] }))).toEqual([]);
    expect(setupPlaces(line({ designKey: other }))[0]?.files).toEqual([other]);
  });
  it("takes off the fee of each place that is done, and nothing else", () => {
    const two = line({ locations: ["left_chest" as const, "back" as const] }), full = priceLine(polo, two), one = priceLine(polo, { ...two, setupPaid: 1 }), none = priceLine(polo, { ...two, setupPaid: 2 });
    expect([full.setupCents, one.setupCents, none.setupCents]).toEqual([36000, 18000, 0]);
    expect(one.unitCents).toBe(full.unitCents);
    expect(none.lineTotalCents).toBe(full.unitCents * 10);
    expect(priceLine(polo, { ...two, setupPaid: 1 }, 25).setupCents).toBe(22500);
    expect(priceLine(polo, { ...two, speedTier: "rush", setupPaid: 2 }).lineTotalCents).toBeGreaterThan(none.lineTotalCents);
  });
});
