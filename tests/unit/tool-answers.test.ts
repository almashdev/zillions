import { describe, expect, it } from "vitest";
import { compareMethods, defaultSpec, FULL_COLOUR } from "@/lib/price-options";
import { dollars, liveAnswer, liveColour, liveProducts, pickAnswer, PRICE_FORM, priceAnswer, readPick, readSpec } from "@/lib/tool-answers";
// @ts-expect-error a plain script with no types
import { emptyWords } from "../../scripts/app-words.mjs";

describe("the answers of the tools, for the site and the app (REQ-035)", () => {
  it("gives the figures of the price options for every product, colour count and place", () => {
    for (const p of PRICE_FORM.products) for (const c of PRICE_FORM.colours) for (const n of PRICE_FORM.places) {
      const spec = { ...defaultSpec(p.value, "screen_print", 60), colours: c.value, places: n.value as 1 | 2 | 3 };
      const all = compareMethods(spec), a = priceAnswer(spec, "screen_print"), cur = all.find((r) => r.method === a.method)!;
      expect(a.rows.map((r) => r.each)).toEqual(all.map((r) => dollars(r.each)));
      expect([a.each, a.total]).toEqual([dollars(cur.each), dollars(cur.total)]);
      for (const w of [`${a.what}: ${a.total} before tax${a.setup}.`, a.delivery, a.next ?? ""]) expect(emptyWords(w), w).toBeNull();
    }
  });
  it("reads choices from outside and turns anything it does not offer into the opening choice", () => {
    expect(readSpec({ type: "sofa", method: "magic", quantity: "many", colours: 99, size: "huge", places: 9, dark: "yes", speed: "now" })).toEqual({ method: "screen_print", brand: undefined, spec: { ...defaultSpec("t-shirt", "screen_print", 1) } });
    expect(readSpec({ quantity: 5_000_000 }).spec.quantity).toBeLessThanOrEqual(10_000);
    expect(readSpec({ colours: FULL_COLOUR, brand: "<b>Gildan" }).brand).toBe("bGildan");
    expect(readPick({ garment: "x", art: "y" })).toEqual(pickAnswer("cotton", "flat", 50));
  });
  it("leaves screen printing out above six colours and says so", () => {
    const a = priceAnswer({ ...defaultSpec("t-shirt", "screen_print", 50), colours: FULL_COLOUR }, "screen_print");
    expect(a.method).not.toBe("screen_print"); expect(a.left_out).toContain("6 ink colours");
  });
  it("opens the home page's price on a colour the product has", () => {
    const [p] = liveProducts([{ slug: "tee", type: "t-shirt", methods: ["screen_print"], colours: [{ color: "Black", color_hex: "#000000" }, { color: "Red", color_hex: "#CC0000" }] }]);
    expect(liveColour(p, "Blue")).toBe("Red");
    const a = liveAnswer(p!, "Red", 50);
    expect(a.href).toBe("/product/tee?color=Red&qty=50&method=screen_print"); expect(emptyWords(a.line)).toBeNull();
  });
});

describe("words with an empty value in them", () => {
  it("are found, and real sentences are not", () => {
    for (const s of ["ON 4, null 1", "No provider lists Tote in . Add it", "[]", "3 x Tote (), dtf", "due undefined", "NaN pieces", "a  b", "Host Press:", "Dec 31, 1969"]) expect(emptyWords(s), s).not.toBeNull();
    for (const s of ["Every lead is dealt with.", "One of these, within one business day, and more:", "Amount ($)", "(MYR) 5", "$25.00 flat, free from $500.00.", "Wait ... then go"]) expect(emptyWords(s), s).toBeNull();
  });
});
