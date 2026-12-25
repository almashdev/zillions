import { describe, expect, it } from "vitest";
import { edgeOf, editPixels, finish, hasLightBox, type Edit, type Pixels } from "@/lib/artwork-pixels";
import { lineFiles, sideList } from "@/lib/editor/sides";

type Paint = (x: number, y: number) => [number, number, number, number?];
const draw = (width: number, height: number, at: Paint): Pixels => { const data = new Uint8ClampedArray(width * height * 4); for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) { const [r, g, b, a = 255] = at(x, y); data.set([r, g, b, a], (y * width + x) * 4); } return { data, width, height }; };
const px = (p: Pixels, x: number, y: number) => [...p.data.subarray((y * p.width + x) * 4, (y * p.width + x) * 4 + 4)];
const run = (p: Pixels, e: Edit) => { const r = finish(editPixels(p, e)); if (!r.ok) throw new Error(r.why); return r; };
const W: [number, number, number] = [255, 255, 255], RED: [number, number, number] = [200, 0, 0];
const inside = (x: number, y: number, a: number, b: number) => x >= a && x < b && y >= a && y < b;
const logo = draw(40, 40, (x, y) => (inside(x, y, 10, 30) ? RED : W));
/** A black ring with a white hole. */
const ring = draw(40, 40, (x, y) => (inside(x, y, 8, 32) && !inside(x, y, 15, 25) ? [0, 0, 0] : W));
const clear = { amount: 25, inside: false };

describe("remove background", () => {
  it("takes the white box away and leaves the logo and the original alone", () => {
    const before = [...logo.data], { pixels, crop } = run(logo, { clear });
    expect([px(pixels, 0, 0)[3], px(pixels, 9, 20)[3], px(pixels, 39, 39)[3]]).toEqual([0, 0, 0]);
    for (const [x, y] of [[10, 10], [20, 20], [29, 29]] as const) expect(px(pixels, x, y)).toEqual([...RED, 255]);
    expect(crop).toEqual({ x: 0, y: 0, w: 40, h: 40 });
    expect([...logo.data]).toEqual(before);
  });
  it("gives a mixed edge pixel part of its strength, in the colour of the art", () => {
    const soft = draw(40, 40, (x, y) => (inside(x, y, 10, 30) ? [0, 0, 0] : inside(x, y, 9, 31) ? [128, 128, 128] : W));
    const [r, , , a] = px(run(soft, { clear }).pixels, 9, 20);
    expect(r).toBeLessThan(5); expect(a).toBeGreaterThan(110); expect(a).toBeLessThan(140);
  });
  it("copes with the noise of an off-white JPEG", () => {
    const noisy = draw(60, 60, (x, y) => { const n = ((x * 31 + y * 17) % 13) - 6; return inside(x, y, 20, 40) ? [20, 40, 120] : [244 + n, 242 + n, 236 + n]; });
    expect(hasLightBox(noisy)).toBe(true);
    const { pixels } = run(noisy, { clear }); let left = 0;
    for (let n = 3; n < pixels.data.length; n += 4) if (pixels.data[n]) left++;
    expect(left).toBe(400);
  });
  it("leaves an enclosed hole unless it is asked for", () => {
    expect(px(run(ring, { clear }).pixels, 20, 20)).toEqual([...W, 255]);
    expect(px(run(ring, { clear: { ...clear, inside: true } }).pixels, 20, 20)[3]).toBe(0);
  });
  it("takes more with a higher amount", () => {
    const grey = draw(40, 40, (x, y) => (inside(x, y, 5, 35) && !inside(x, y, 10, 30) ? [200, 200, 200] : inside(x, y, 10, 30) ? RED : W));
    expect(px(run(grey, { clear }).pixels, 7, 20)[3]).toBeGreaterThan(0);
    expect(px(run(grey, { clear: { ...clear, amount: 70 } }).pixels, 7, 20)[3]).toBe(0);
  });
  it("refuses a busy background, a clear picture and a blank one", () => {
    const busy = draw(40, 40, (x, y) => [(x * 53) % 256, (y * 91) % 256, (x * y) % 256]), see = draw(40, 40, (x, y) => (inside(x, y, 10, 30) ? RED : [0, 0, 0, 0]));
    expect(edgeOf(busy).kind).toBe("busy");
    expect(finish(editPixels(busy, { clear }))).toEqual({ ok: false, why: "busy" });
    expect(finish(editPixels(busy, { ink: "#ffffff" }))).toEqual({ ok: false, why: "busy" });
    expect(finish(editPixels(see, { clear }))).toEqual({ ok: false, why: "clear" });
    expect(finish(editPixels(draw(20, 20, () => W), { clear }))).toEqual({ ok: false, why: "empty" });
    expect(hasLightBox(see)).toBe(false);
    expect([...run(see, {}).pixels.data]).toEqual([...see.data]);
  });
});

describe("trim", () => {
  const off = draw(50, 40, (x, y) => (x >= 12 && x < 30 && y >= 5 && y < 25 ? RED : W));
  it("cuts an even margin and a clear one to the same part", () => {
    for (const e of [{ trim: true }, { trim: true, clear }]) { const r = run(off, e); expect(r.crop).toEqual({ x: 12, y: 5, w: 18, h: 20 }); expect([r.pixels.width, r.pixels.height, r.full]).toEqual([18, 20, false]); expect(px(r.pixels, 0, 0)).toEqual([...RED, 255]); }
  });
  it("says when there is no margin", () => {
    expect(run(run(off, { trim: true }).pixels, { trim: true }).full).toBe(true);
  });
});

describe("one colour", () => {
  it("keeps how strong each pixel is", () => {
    const fade = draw(30, 30, (x, y) => (inside(x, y, 5, 25) ? [x * 8, y * 8, 90, 40 + x * 8] : [0, 0, 0, 0])), { pixels } = run(fade, { ink: "#1B2A4A" });
    expect(px(pixels, 10, 10)).toEqual([27, 42, 74, 120]); expect(px(pixels, 20, 6)).toEqual([27, 42, 74, 200]); expect(px(pixels, 0, 0)[3]).toBe(0);
  });
  it("never prints the box: it goes first, with the holes", () => {
    const { pixels } = run(ring, { ink: "#ffffff" });
    expect([px(pixels, 0, 0)[3], px(pixels, 20, 20)[3]]).toEqual([0, 0]); expect(px(pixels, 10, 20)).toEqual([255, 255, 255, 255]);
  });
});

describe("the files of a side with a changed picture", () => {
  it("puts the original last and tells staff which is which", () => {
    const files = sideList(["designs/a.png", "designs/print.png"], ["renders/new.png"], ["designs/old.jpg"]);
    expect(files.at(-1)).toBe("designs/old.jpg");
    expect(lineFiles({ sides: [{ location: "front", files, render: null }] }, files[0]).map((f) => [f.which, f.label])).toEqual([["front-1", "Artwork, front 1"], ["front-2", "Artwork, front 2"], ["front-3", "Artwork, front 3"], ["front-4", "Original before edits, do not print, front"]]);
    expect(lineFiles({ sides: [{ location: "back", files: ["renders/new.png", "designs/old.jpg"], render: null }] }, "renders/new.png").map((f) => f.label)).toEqual(["Artwork, back", "Original before edits, do not print, back"]);
  });
});
