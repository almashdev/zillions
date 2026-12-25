import { describe, expect, test } from "vitest";
import { effectiveSize } from "@/lib/editor/print-size";
import { lineFiles } from "@/lib/editor/sides";

const area = (w: number, h: number) => ({ max_width_inches: w, max_height_inches: h });
const chest = area(4, 4), hat = area(4, 3), front = area(14, 16);
describe("print size", () => {
  test("the size in force is what the side takes, so what is shown is what is charged", () => {
    expect(effectiveSize("large", chest)).toBe("small");
    expect(effectiveSize("large", hat)).toBe("small");   // never the custom size, which costs the most
    expect(effectiveSize("large", front)).toBe("large");
    expect(effectiveSize("custom", chest)).toBe("custom");
  });
  test("a file swapped on the order page is named as the one to print, and the old ones as replaced", () => {
    const specs = { sides: [{ location: "front", files: ["designs/old.png"], render: "designs/mock.png" }] };
    expect(lineFiles(specs, "designs/old.png").map((f) => f.label)).toEqual(["Artwork, front", "Mock-up, front"]);
    expect(lineFiles(specs, "designs/new.png").map((f) => f.label)).toEqual(["New artwork, use this", "Replaced artwork, do not print, front", "Mock-up before the new artwork, front"]);
  });
});
