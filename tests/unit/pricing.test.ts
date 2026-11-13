/**
 * Pricing Engine Tests
 * All expected values verified manually against PROJECT.md Section 6 matrices.
 */

import { describe, test, expect } from "vitest";
import {
  calculateScreenPrint,
  calculateEmbroidery,
  calculateDTF,
  calculateDTG,
  calculateLineItemPrice,
  getQtyNudge,
  getShippingStatus,
  calculateEmbroideryDigitizingFee,
  calculatePriceRange,
  getGarmentBasePrice,
  getSpeedMultiplier,
} from "@/lib/pricing/engine";

// ─── HELPERS ──────────────────────────────────────────────────────────────

function r(n: number): number {
  return Math.round(n * 100) / 100;
}

// ─── SCREEN PRINT ─────────────────────────────────────────────────────────

describe("Screen Print — per-piece rate", () => {
  test("1 color, 1 unit (1–23 tier) = $3.90/pc", () => {
    const { decorationPerPiece } = calculateScreenPrint(1, 1, 1);
    expect(decorationPerPiece).toBe(3.9);
  });

  test("1 color, 23 units (1–23 tier) = $3.90/pc", () => {
    const { decorationPerPiece } = calculateScreenPrint(23, 1, 1);
    expect(decorationPerPiece).toBe(3.9);
  });

  test("1 color, 24 units (24–49 tier) = $3.50/pc", () => {
    const { decorationPerPiece } = calculateScreenPrint(24, 1, 1);
    expect(decorationPerPiece).toBe(3.5);
  });

  test("3 color, 50 units (50–99 tier) = $4.00/pc/location", () => {
    const { decorationPerPiece } = calculateScreenPrint(50, 3, 1);
    expect(decorationPerPiece).toBe(4.0);
  });

  test("3 color, 50 units, 2 locations = $8.00/pc", () => {
    const { decorationPerPiece } = calculateScreenPrint(50, 3, 2);
    expect(decorationPerPiece).toBe(8.0);
  });

  test("6 color, 500 units (500+ tier) = $3.00/pc/location", () => {
    const { decorationPerPiece } = calculateScreenPrint(500, 6, 1);
    expect(decorationPerPiece).toBe(3.0);
  });

  test("2 color, 100 units (100–249 tier) = $3.00/pc/location", () => {
    const { decorationPerPiece } = calculateScreenPrint(100, 2, 1);
    expect(decorationPerPiece).toBe(3.0);
  });
});

describe("Screen Print — setup fees", () => {
  test("1 color, 1 location → $50 setup", () => {
    const { setupFees } = calculateScreenPrint(50, 1, 1);
    expect(setupFees).toBe(50);
  });

  test("3 colors, 1 location → $150 setup", () => {
    const { setupFees } = calculateScreenPrint(50, 3, 1);
    expect(setupFees).toBe(150);
  });

  test("3 colors, 2 locations → $300 setup", () => {
    const { setupFees } = calculateScreenPrint(50, 3, 2);
    expect(setupFees).toBe(300);
  });

  test("1 color, 2 locations → $100 setup", () => {
    const { setupFees } = calculateScreenPrint(25, 1, 2);
    expect(setupFees).toBe(100);
  });
});

describe("Screen Print — full line item", () => {
  /**
   * 50 units, 3-color, front + back, Standard speed
   * Garment: $8.00 (t-shirt)
   * Decoration: $4.00/pc/loc × 2 locations = $8.00/pc
   * Speed: 1.0×
   * Unit: $8 + $8 = $16
   * Setup: $50 × 3 colors × 2 locations = $300
   * Line total: ($16 × 50) + $300 = $800 + $300 = $1,100
   */
  test("50 units, 3-color screen print, front + back, standard speed", () => {
    const result = calculateLineItemPrice(
      "t-shirt",
      {
        method: "screen_print",
        colorCount: 3,
        locations: ["front", "back"],
        printSize: "large",
        quantity: 50,
      },
      "standard"
    );

    expect(result.garmentUnitPrice).toBe(8.0);
    expect(result.decorationPricePerPiece).toBe(8.0);
    expect(result.setupFees).toBe(300);
    expect(result.unitPrice).toBe(16.0);
    expect(result.lineTotal).toBe(1100);
  });

  /**
   * 100 units, 1-color, front only, Rush (+25%)
   * Garment: $8.00
   * Decoration: $2.50/pc (100-249 tier) × 1 location = $2.50
   * Speed: 1.25× → $2.50 × 1.25 = $3.125 → $3.13
   * Unit: $8.00 + $3.13 = $11.13
   * Setup: $50 × 1 color × 1 location = $50
   * Line total: ($11.13 × 100) + $50 = $1,113 + $50 = $1,163
   */
  test("100 units, 1-color, front only, rush speed", () => {
    const result = calculateLineItemPrice(
      "t-shirt",
      {
        method: "screen_print",
        colorCount: 1,
        locations: ["front"],
        printSize: "large",
        quantity: 100,
      },
      "rush"
    );

    expect(result.garmentUnitPrice).toBe(8.0);
    expect(r(result.decorationPricePerPiece)).toBe(3.13);
    expect(result.setupFees).toBe(50);
    expect(r(result.unitPrice)).toBe(11.13);
    expect(r(result.lineTotal)).toBe(1163);
  });

  /**
   * 25 units, 2-color, front only, Economy (-10%)
   * Garment: $8.00
   * Decoration: $4.00/pc (24-49 tier) × 1 loc = $4.00
   * Speed: 0.9× → $4.00 × 0.9 = $3.60
   * Unit: $8.00 + $3.60 = $11.60
   * Setup: $50 × 2 colors × 1 location = $100
   * Line total: ($11.60 × 25) + $100 = $290 + $100 = $390
   */
  test("25 units, 2-color, front only, economy speed", () => {
    const result = calculateLineItemPrice(
      "t-shirt",
      {
        method: "screen_print",
        colorCount: 2,
        locations: ["front"],
        printSize: "medium",
        quantity: 25,
      },
      "economy"
    );

    expect(result.garmentUnitPrice).toBe(8.0);
    expect(result.decorationPricePerPiece).toBe(3.6);
    expect(result.setupFees).toBe(100);
    expect(result.unitPrice).toBe(11.6);
    expect(r(result.lineTotal)).toBe(390);
  });
});

// ─── EMBROIDERY ───────────────────────────────────────────────────────────

describe("Embroidery — per-piece rate", () => {
  test("5,000 stitches, 1 unit (1–98 tier) = $9.00/pc", () => {
    const { decorationPerPiece } = calculateEmbroidery(1, 5000, 1);
    expect(decorationPerPiece).toBe(9.0);
  });

  test("7,000 stitches, 100 units (99–499 tier) = $10.00/pc", () => {
    const { decorationPerPiece } = calculateEmbroidery(100, 7000, 1);
    expect(decorationPerPiece).toBe(10.0);
  });

  test("10,000 stitches, 500 units (500+ tier) = $12.00/pc", () => {
    const { decorationPerPiece } = calculateEmbroidery(500, 10000, 1);
    expect(decorationPerPiece).toBe(12.0);
  });

  test("8,000 stitches, 50 units (1–98 tier) = $12.00/pc", () => {
    const { decorationPerPiece } = calculateEmbroidery(50, 8000, 1);
    expect(decorationPerPiece).toBe(12.0);
  });
});

describe("Embroidery — digitizing fee", () => {
  test("5,000 stitches → $90.00", () => {
    expect(calculateEmbroideryDigitizingFee(5000)).toBe(90.0);
  });

  test("8,000 stitches → $90.00 (base covers up to 8k)", () => {
    expect(calculateEmbroideryDigitizingFee(8000)).toBe(90.0);
  });

  test("9,000 stitches → $90 + $7 = $97.00", () => {
    expect(calculateEmbroideryDigitizingFee(9000)).toBe(97.0);
  });

  test("10,000 stitches → $90 + $14 = $104.00", () => {
    expect(calculateEmbroideryDigitizingFee(10000)).toBe(104.0);
  });
});

describe("Embroidery — full line item", () => {
  /**
   * 100 units, 7,000 stitches, left chest only, Standard
   * Garment: $8.00
   * Decoration: $10.00/pc × 1 location = $10.00
   * Speed: 1.0×
   * Unit: $8 + $10 = $18
   * Digitizing: $90 × 1 location = $90
   * Line total: ($18 × 100) + $90 = $1,800 + $90 = $1,890
   */
  test("100 units, 7k stitches, left chest, standard speed", () => {
    const result = calculateLineItemPrice(
      "t-shirt",
      {
        method: "embroidery",
        stitchCount: 7000,
        locations: ["left_chest"],
        printSize: "small",
        quantity: 100,
      },
      "standard"
    );

    expect(result.garmentUnitPrice).toBe(8.0);
    expect(result.decorationPricePerPiece).toBe(10.0);
    expect(result.setupFees).toBe(90);
    expect(result.unitPrice).toBe(18.0);
    expect(result.lineTotal).toBe(1890);
  });

  /**
   * 50 units, 5,000 stitches, front + left chest, Standard
   * Garment: $8.00 (t-shirt)
   * Rate: 1–98 tier, 5k stitches = $9.00/pc/location
   * Decoration: $9.00 × 2 locations = $18.00/pc
   * Speed: 1.0×
   * Unit: $8 + $18 = $26
   * Digitizing: $90 × 2 locations = $180
   * Line total: ($26 × 50) + $180 = $1,300 + $180 = $1,480
   */
  test("50 units, 5k stitches, 2 locations, standard speed", () => {
    const result = calculateLineItemPrice(
      "t-shirt",
      {
        method: "embroidery",
        stitchCount: 5000,
        locations: ["front", "left_chest"],
        printSize: "medium",
        quantity: 50,
      },
      "standard"
    );

    expect(result.decorationPricePerPiece).toBe(18.0);
    expect(result.setupFees).toBe(180);
    expect(result.lineTotal).toBe(1480);
  });
});

// ─── DTF ─────────────────────────────────────────────────────────────────

describe("DTF — per-piece rate", () => {
  test("1 unit, 1 side = $8.00/pc", () => {
    const { decorationPerPiece } = calculateDTF(1, 1);
    expect(decorationPerPiece).toBe(8.0);
  });

  test("50 units, 2 sides = $11.00/pc ($5.50 × 2)", () => {
    const { decorationPerPiece } = calculateDTF(50, 2);
    expect(decorationPerPiece).toBe(11.0);
  });

  test("500 units, 1 side = $2.50/pc", () => {
    const { decorationPerPiece } = calculateDTF(500, 1);
    expect(decorationPerPiece).toBe(2.5);
  });

  test("DTF has no setup fees", () => {
    const { setupFees } = calculateDTF(50, 2);
    expect(setupFees).toBe(0);
  });
});

// ─── DTG ─────────────────────────────────────────────────────────────────

describe("DTG — per-piece rate", () => {
  test("1 unit, 1 side = $10.00/pc", () => {
    const { decorationPerPiece } = calculateDTG(1, 1);
    expect(decorationPerPiece).toBe(10.0);
  });

  test("100 units, 1 side = $5.50/pc", () => {
    const { decorationPerPiece } = calculateDTG(100, 1);
    expect(decorationPerPiece).toBe(5.5);
  });

  test("DTG has no setup fees", () => {
    const { setupFees } = calculateDTG(50, 1);
    expect(setupFees).toBe(0);
  });
});

// ─── HOODIES ─────────────────────────────────────────────────────────────

describe("Hoodie pricing", () => {
  /**
   * 25 units, 1-color screen print, left chest only, Standard
   * Garment: $22.00 (hoodie)
   * Decoration: $3.50/pc (24–49 tier) × 1 location = $3.50
   * Unit: $22 + $3.50 = $25.50
   * Setup: $50 × 1 color × 1 location = $50
   * Line total: ($25.50 × 25) + $50 = $637.50 + $50 = $687.50
   */
  test("25 hoodies, 1-color, left chest, standard", () => {
    const result = calculateLineItemPrice(
      "hoodie",
      {
        method: "screen_print",
        colorCount: 1,
        locations: ["left_chest"],
        printSize: "small",
        quantity: 25,
      },
      "standard"
    );

    expect(result.garmentUnitPrice).toBe(22.0);
    expect(result.decorationPricePerPiece).toBe(3.5);
    expect(result.setupFees).toBe(50);
    expect(result.unitPrice).toBe(25.5);
    expect(result.lineTotal).toBe(687.5);
  });
});

// ─── SHIPPING ─────────────────────────────────────────────────────────────

describe("Shipping", () => {
  test("Subtotal $499.99 → not free, $0.01 until free", () => {
    const result = getShippingStatus(499.99);
    expect(result.isFreeShipping).toBe(false);
    expect(result.amountUntilFree).toBe(0.01);
  });

  test("Subtotal $500.00 → free shipping", () => {
    const result = getShippingStatus(500.0);
    expect(result.isFreeShipping).toBe(true);
    expect(result.amountUntilFree).toBe(0);
  });

  test("Subtotal $250 → 50% progress", () => {
    const result = getShippingStatus(250);
    expect(result.progressPct).toBe(50);
  });
});

// ─── QTY NUDGE ────────────────────────────────────────────────────────────

describe("Quantity nudge", () => {
  test("At 20 units → nudge to 24, saving $0.40/pc (1-color, front)", () => {
    const nudge = getQtyNudge(
      20,
      "t-shirt",
      { method: "screen_print", colorCount: 1, locations: ["front"], printSize: "large" },
      "standard"
    );
    expect(nudge.nextTierQty).toBe(24);
    expect(nudge.savingsPerUnit).toBe(0.4); // $3.90 → $3.50 = $0.40 saved
  });

  test("At 500 units → no next tier", () => {
    const nudge = getQtyNudge(
      500,
      "t-shirt",
      { method: "screen_print", colorCount: 1, locations: ["front"], printSize: "large" },
      "standard"
    );
    expect(nudge.nextTierQty).toBeNull();
    expect(nudge.savingsPerUnit).toBe(0);
  });
});

// ─── SPEED MODIFIERS ─────────────────────────────────────────────────────

describe("Speed modifiers", () => {
  test("Economy = 0.9×", () => expect(getSpeedMultiplier("economy")).toBe(0.9));
  test("Standard = 1.0×", () => expect(getSpeedMultiplier("standard")).toBe(1.0));
  test("Rush = 1.25×", () => expect(getSpeedMultiplier("rush")).toBe(1.25));
});

// ─── GARMENT BASE PRICES ─────────────────────────────────────────────────

describe("Garment base prices", () => {
  test("T-shirt = $8.00", () => expect(getGarmentBasePrice("t-shirt")).toBe(8.0));
  test("Hoodie = $22.00", () => expect(getGarmentBasePrice("hoodie")).toBe(22.0));
  test("Jacket = $45.00", () => expect(getGarmentBasePrice("jacket")).toBe(45.0));
  test("Hat (snapback) = $12.00", () => expect(getGarmentBasePrice("hat-snapback")).toBe(12.0));
});

// ─── PRICE RANGE ─────────────────────────────────────────────────────────

describe("Price range (quote page ±15%)", () => {
  test("Range is ±15% of midpoint", () => {
    const range = calculatePriceRange(
      "t-shirt",
      {
        method: "screen_print",
        colorCount: 1,
        locations: ["front"],
        printSize: "large",
        quantity: 50,
      },
      "standard"
    );
    expect(range.low).toBe(Math.round(range.midpoint * 0.85 * 100) / 100);
    expect(range.high).toBe(Math.round(range.midpoint * 1.15 * 100) / 100);
  });
});
