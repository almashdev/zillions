// The print sizes a printed side takes, and the one in force: shown, priced and saved with the line. The app's src/design.ts
// holds the same rules (tests/unit/print-size.test.ts compares the two).
import type { PrintSize } from "../pricing/types";
import type { ProductPrintArea } from "../../types/database";

type Area = Pick<ProductPrintArea, "max_width_inches" | "max_height_inches">;
const ALL_SIZES: { value: PrintSize; label: string; desc: string; maxW: number; maxH: number }[] = [
  { value: "small",  label: "Small",  desc: 'up to 4"×4"',   maxW: 4,  maxH: 4  },
  { value: "medium", label: "Medium", desc: 'up to 9"×9"',   maxW: 9,  maxH: 9  },
  { value: "large",  label: "Large",  desc: 'up to 14"×16"', maxW: 14, maxH: 16 },
  { value: "custom", label: "Custom", desc: "contact us",    maxW: 0,  maxH: 0  },
];
/** The sizes a print area takes. The smallest is always there: the front of a hat is less than 4 inches high. */
export const printSizesFor = (area?: Area) => ALL_SIZES.filter((s) => !area || s.value === "custom" || s.value === "small" || (s.maxW <= area.max_width_inches && s.maxH <= area.max_height_inches));
/** The size in force: the chosen one, or the largest the area takes when it does not take that one. */
export const effectiveSize = (value: PrintSize, area?: Area): PrintSize => {
  const sizes = printSizesFor(area);
  return sizes.some((s) => s.value === value) ? value : sizes.findLast((s) => s.value !== "custom")!.value;
};
/** The stitches a logo of that size usually has: set when the shopper picks a size, never by a change of side. */
export const STITCH_BY_SIZE: Partial<Record<PrintSize, number>> = { small: 5000, medium: 8000, large: 12000 };
