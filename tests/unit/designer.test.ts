import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { CLIPART, FONTS, fontStack } from "@/lib/editor/assets";
import { cartSides, inkOn, lineFiles, linePicture, newArtwork, sideFiles, orderPlaces, placesWithArt } from "@/lib/editor/sides";
import type { ProductPrintArea } from "@/types/database";

import { shopHome, shopJob, shopJobFile } from "@/server/fulfilment";

const db = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock("@/server/db", async (real) => ({ ...(await real<object>()), call: db.call }));

const area = (location: string) => ({ location }) as ProductPrintArea;
const A = "design/2026/12/a.png", P = "design/2026/12/p.png", R = "render/2026/12/r.png", B = "render/2026/12/b.png";
const specs = { product_type: "t-shirt", color_hex: "#1B2A4A", sides: [{ location: "front", files: [A, P], render: R }, { location: "back", files: [], render: B }] };

describe("the sides of a design", () => {
  it("lists the front first and prices only the sides that carry artwork", () => {
    const areas = ["left_sleeve", "back", "front"].map(area);
    expect(orderPlaces(areas).map((a) => a.location)).toEqual(["front", "back", "left_sleeve"]);
    expect(orderPlaces(["back", "left_chest"].map(area))[0]!.location).toBe("left_chest");
    expect(placesWithArt(areas, [])).toEqual([]);
    expect(placesWithArt(areas, [{ place: "back" }, { place: "front" }, { place: "back" }])).toEqual(["front", "back"]);
  });
  it("starts new artwork in the ink that shows", () => {
    expect(inkOn("#0A0A0A")).toBe("#FFFFFF"); expect(inkOn("#FFFFFF")).toBe("#000000"); expect(inkOn(undefined)).toBe("#000000");
  });
  it("gives every file of a line its own link, side by side", () => {
    expect(lineFiles(specs, A, R).map((f) => [f.which, f.label, f.key])).toEqual([["front-1", "Artwork, front 1", A], ["front-2", "Artwork, front 2", P], ["front-render", "Mock-up, front", R], ["back-render", "Mock-up, back", B]]);
    expect([newArtwork(sideFiles(specs), A), newArtwork(sideFiles(specs), "designs/new.png"), newArtwork([], A), newArtwork(sideFiles(specs), null)]).toEqual([false, true, false, false]);
    expect(lineFiles({}, A, null).map((f) => f.which)).toEqual(["design"]);   // a line from before sides were kept
    expect(lineFiles(specs, "design/new.png", R)[0]).toMatchObject({ which: "design", key: "design/new.png" });   // artwork added on the order page
    expect(cartSides(specs)[1]).toEqual({ location: "back", files: [], render: `/files/${B}` });
    expect(linePicture(specs)).toMatchObject({ product_type: "t-shirt", hex: "#1B2A4A" });
    expect(linePicture({ ...specs, new_artwork: true }).sides).toEqual([]);   // the picture shows the design before the new artwork
    expect(linePicture(null)).toEqual({ product_type: null, hex: null, sides: [] });
  });
});

describe("the designer", () => {
  it("places everything by its middle, whatever the library's default is", () => {
    const src = readFileSync("src/features/editor/useDesigner.ts", "utf8");
    expect(src).toContain('MIDDLE = { originX: "center", originY: "center" }');
    expect(src).toContain("o.set({ ...MIDDLE,");
    for (const m of src.match(/new Rect\([^)]*/g) ?? []) expect(m).toContain("...MIDDLE");
  });
  it("serves its fonts from this site", () => {
    const css = readFileSync("src/features/editor/fonts/fonts.css", "utf8");
    expect(css).not.toMatch(/https?:/);
    expect(css.match(/@font-face/g)!.length).toBeGreaterThan(10);
    for (const [, file] of css.matchAll(/url\(["']?\.\/([^"')]+)/g)) expect(readFileSync(`src/features/editor/fonts/${file}`).length).toBeGreaterThan(1000);
    for (const f of FONTS) expect(fontStack(f)).toContain(f);
  });
  it("paints open drawings with a stroke, so none is blank", () => {
    for (const c of CLIPART) if (!/z/i.test(c.path)) expect(c.line, c.id).toBe(true);
  });
});

describe("the print shop", () => {
  const ID = "00000000-0000-0000-0000-000000000001", job = (ready: boolean) => ({ id: ID, number: "ZJ-1", ready_to_print: ready, design_key: ready ? A : null, render_key: ready ? R : null, specs });
  it("gets the files of each side only once the artwork is approved", async () => {
    db.call.mockResolvedValue(job(false));
    expect((await shopJob(ID, ID))!.specs).not.toHaveProperty("sides");
    expect((await shopJobFile(ID, ID, "front-1")).status).toBe(404);
    db.call.mockResolvedValue(job(true));
    expect((await shopJob(ID, ID))!.specs).toHaveProperty("sides");
    expect((await shopJobFile(ID, ID, "hood-1")).status).toBe(404);
    db.call.mockResolvedValue({ jobs: [job(false), job(true)] });
    expect((await shopHome(ID))!.jobs.map((j) => "sides" in (j.specs ?? {}))).toEqual([false, true]);
  });
});
