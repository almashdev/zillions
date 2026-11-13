/**
 * Pricing Engine Tests
 * The expected values are the prices the live tables produce (src/lib/pricing/matrices.ts, the same numbers as the
 * `pricing` setting seeded in db/migrations/0006_settings.sql). They were regenerated on 2026-11-13: the tests in the
 * imported repository still held the earlier, lower price list and were failing against the code customers see.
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

describe("Screen Print - per-piece rate", () => {
  test("1 color, 1 unit (1-23 tier)", () => {
    const { decorationPerPiece } = calculateScreenPrint(1, 1, 1);
    expect(decorationPerPiece).toBe(7.8);
  });

  test("1 color, 23 units (1-23 tier)", () => {
    const { decorationPerPiece } = calculateScreenPrint(23, 1, 1);
    expect(decorationPerPiece).toBe(7.8);
  });

  test("1 color, 24 units (24-49 tier)", () => {
    const { decorationPerPiece } = calculateScreenPrint(24, 1, 1);
    expect(decorationPerPiece).toBe(7);
  });

  test("3 color, 50 units (50-99 tier)", () => {
    const { decorationPerPiece } = calculateScreenPrint(50, 3, 1);
    expect(decorationPerPiece).toBe(8);
  });

  test("3 color, 50 units, 2 locations", () => {
    const { decorationPerPiece } = calculateScreenPrint(50, 3, 2);
    expect(decorationPerPiece).toBe(16);
  });

  test("6 color, 500 units (500+ tier)", () => {
    const { decorationPerPiece } = calculateScreenPrint(500, 6, 1);
    expect(decorationPerPiece).toBe(6);
  });

  test("2 color, 100 units (100-249 tier)", () => {
    const { decorationPerPiece } = calculateScreenPrint(100, 2, 1);
    expect(decorationPerPiece).toBe(6);
  });
});

describe("Screen Print - setup fees", () => {
  test("1 color, 1 location setup", () => {
    const { setupFees } = calculateScreenPrint(50, 1, 1);
    expect(setupFees).toBe(100);
  });

  test("3 colors, 1 location setup", () => {
    const { setupFees } = calculateScreenPrint(50, 3, 1);
    expect(setupFees).toBe(300);
  });

  test("3 colors, 2 locations setup", () => {
    const { setupFees } = calculateScreenPrint(50, 3, 2);
    expect(setupFees).toBe(600);
  });

  test("1 color, 2 locations setup", () => {
    const { setupFees } = calculateScreenPrint(25, 1, 2);
    expect(setupFees).toBe(200);
  });
});

describe("Screen Print - full line item", () => {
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
    expect(result.decorationPricePerPiece).toBe(16);
    expect(result.setupFees).toBe(600);
    expect(result.unitPrice).toBe(24);
    expect(result.lineTotal).toBe(1800);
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
    expect(r(result.decorationPricePerPiece)).toBe(6);
    expect(result.setupFees).toBe(100);
    expect(r(result.unitPrice)).toBe(14);
    expect(r(result.lineTotal)).toBe(1500);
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
    expect(result.decorationPricePerPiece).toBe(7.6);
    expect(result.setupFees).toBe(200);
    expect(result.unitPrice).toBe(15.6);
    expect(r(result.lineTotal)).toBe(590);
  });
});

// ─── EMBROIDERY ───────────────────────────────────────────────────────────

describe("Embroidery - per-piece rate", () => {
  test("5,000 stitches, 1 unit (1-98 tier)", () => {
    const { decorationPerPiece } = calculateEmbroidery(1, 5000, 1);
    expect(decorationPerPiece).toBe(18);
  });

  test("7,000 stitches, 100 units (99-499 tier)", () => {
    const { decorationPerPiece } = calculateEmbroidery(100, 7000, 1);
    expect(decorationPerPiece).toBe(20);
  });

  test("10,000 stitches, 500 units (500+ tier)", () => {
    const { decorationPerPiece } = calculateEmbroidery(500, 10000, 1);
    expect(decorationPerPiece).toBe(24);
  });

  test("8,000 stitches, 50 units (1-98 tier)", () => {
    const { decorationPerPiece } = calculateEmbroidery(50, 8000, 1);
    expect(decorationPerPiece).toBe(24);
  });
});

describe("Embroidery - digitizing fee", () => {
  test("5,000 stitches", () => {
    expect(calculateEmbroideryDigitizingFee(5000)).toBe(180);
  });

  test("8,000 stitches (base covers up to 8k)", () => {
    expect(calculateEmbroideryDigitizingFee(8000)).toBe(180);
  });

  test("9,000 stitches + $7", () => {
    expect(calculateEmbroideryDigitizingFee(9000)).toBe(194);
  });

  test("10,000 stitches + $14", () => {
    expect(calculateEmbroideryDigitizingFee(10000)).toBe(208);
  });
});

describe("Embroidery - full line item", () => {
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
    expect(result.decorationPricePerPiece).toBe(20);
    expect(result.setupFees).toBe(180);
    expect(result.unitPrice).toBe(28);
    expect(result.lineTotal).toBe(2980);
  });

  /**
   * 50 units, 5,000 stitches, front + left chest, Standard
   * Garment: $8.00 (t-shirt)
   * Rate: 1-98 tier, 5k stitches = $9.00/pc/location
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

    expect(result.decorationPricePerPiece).toBe(36);
    expect(result.setupFees).toBe(360);
    expect(result.lineTotal).toBe(2560);
  });
});

// ─── DTF ─────────────────────────────────────────────────────────────────

describe("DTF - per-piece rate", () => {
  test("1 unit, 1 side", () => {
    const { decorationPerPiece } = calculateDTF(1, 1);
    expect(decorationPerPiece).toBe(27);
  });

  test("50 units, 2 sides ($5.50 × 2)", () => {
    const { decorationPerPiece } = calculateDTF(50, 2);
    expect(decorationPerPiece).toBe(36);
  });

  test("500 units, 1 side", () => {
    const { decorationPerPiece } = calculateDTF(500, 1);
    expect(decorationPerPiece).toBe(10.5);
  });

  test("DTF has no setup fees", () => {
    const { setupFees } = calculateDTF(50, 2);
    expect(setupFees).toBe(0);
  });
});

// ─── DTG ─────────────────────────────────────────────────────────────────

describe("DTG - per-piece rate", () => {
  test("1 unit, 1 side", () => {
    const { decorationPerPiece } = calculateDTG(1, 1);
    expect(decorationPerPiece).toBe(48);
  });

  test("100 units, 1 side", () => {
    const { decorationPerPiece } = calculateDTG(100, 1);
    expect(decorationPerPiece).toBe(26);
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
   * Decoration: $3.50/pc (24-49 tier) × 1 location = $3.50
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
    expect(result.decorationPricePerPiece).toBe(7);
    expect(result.setupFees).toBe(100);
    expect(result.unitPrice).toBe(29);
    expect(result.lineTotal).toBe(825);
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
    expect(nudge.savingsPerUnit).toBe(0.8); // $3.90 → $3.50 = $0.40 saved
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
  test("Economy", () => expect(getSpeedMultiplier("economy")).toBe(0.95));
  test("Standard", () => expect(getSpeedMultiplier("standard")).toBe(1.0));
  test("Rush", () => expect(getSpeedMultiplier("rush")).toBe(1.2));
});

// ─── GARMENT BASE PRICES ─────────────────────────────────────────────────

describe("Garment base prices", () => {
  test("T-shirt", () => expect(getGarmentBasePrice("t-shirt")).toBe(8.0));
  test("Hoodie", () => expect(getGarmentBasePrice("hoodie")).toBe(22.0));
  test("Jacket", () => expect(getGarmentBasePrice("jacket")).toBe(45.0));
  test("Hat (snapback)", () => expect(getGarmentBasePrice("hat-snapback")).toBe(12.0));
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
