/**
 * Zillions customer-facing pricing matrices.
 * Source: PROJECT.md Section 6.2
 * All prices in CAD dollars.
 */

// ─── SCREEN PRINT ─────────────────────────────────────────────────────────

/**
 * Screen print per-piece rates by qty tier and color count.
 * Customer-facing (2× supplier cost).
 */
export const SCREEN_PRINT_RATES: ReadonlyArray<{
  minQty: number;
  maxQty: number | null;
  byColors: Readonly<Record<number, number>>;
}> = [
  {
    minQty: 1,
    maxQty: 23,
    byColors: { 1: 3.9, 2: 4.9, 3: 5.9, 4: 6.9, 5: 7.9, 6: 8.9 },
  },
  {
    minQty: 24,
    maxQty: 49,
    byColors: { 1: 3.5, 2: 4.0, 3: 4.5, 4: 5.0, 5: 5.5, 6: 6.0 },
  },
  {
    minQty: 50,
    maxQty: 99,
    byColors: { 1: 3.0, 2: 3.5, 3: 4.0, 4: 4.5, 5: 5.0, 6: 5.5 },
  },
  {
    minQty: 100,
    maxQty: 249,
    byColors: { 1: 2.5, 2: 3.0, 3: 3.5, 4: 4.0, 5: 4.5, 6: 5.0 },
  },
  {
    minQty: 250,
    maxQty: 499,
    byColors: { 1: 2.0, 2: 2.5, 3: 3.0, 4: 3.5, 5: 4.0, 6: 4.5 },
  },
  {
    minQty: 500,
    maxQty: null,
    byColors: { 1: 1.5, 2: 1.8, 3: 2.1, 4: 2.4, 5: 2.7, 6: 3.0 },
  },
];

/** Setup fee per color per location — customer-facing */
export const SCREEN_PRINT_SETUP_PER_COLOR = 50.0;

// ─── EMBROIDERY ───────────────────────────────────────────────────────────

/**
 * Embroidery per-piece rates by qty tier and stitch count.
 * Customer-facing.
 */
export const EMBROIDERY_RATES: ReadonlyArray<{
  minQty: number;
  maxQty: number | null;
  byStitches: Readonly<Record<number, number>>;
}> = [
  {
    minQty: 1,
    maxQty: 98,
    byStitches: {
      5000: 9.0,
      6000: 10.0,
      7000: 11.0,
      8000: 12.0,
      9000: 13.0,
      10000: 14.0,
    },
  },
  {
    minQty: 99,
    maxQty: 499,
    byStitches: {
      5000: 8.0,
      6000: 9.0,
      7000: 10.0,
      8000: 11.0,
      9000: 12.0,
      10000: 13.0,
    },
  },
  {
    minQty: 500,
    maxQty: null,
    byStitches: {
      5000: 7.0,
      6000: 8.0,
      7000: 9.0,
      8000: 10.0,
      9000: 11.0,
      10000: 12.0,
    },
  },
];

/** Rate per 1,000 stitches above 10,000 — customer-facing */
export const EMBROIDERY_RATE_PER_1K_ABOVE_10K = 1.4; // 2× supplier's $0.60 per 1k

/** Digitizing fee up to 8,000 stitches — customer-facing */
export const EMBROIDERY_DIGITIZING_BASE = 90.0;

/** Digitizing per 1,000 stitches above 8,000 — customer-facing */
export const EMBROIDERY_DIGITIZING_PER_1K_ABOVE_8K = 7.0;

/**
 * Thread color surcharge per piece per location.
 * Applied in addition to the base embroidery rate.
 * 1-3 colors: no surcharge; 4-5: +$1.00; 6-7: +$1.75; 8+: +$2.50
 */
export const EMBROIDERY_THREAD_COLOR_SURCHARGE: ReadonlyArray<{
  minColors: number;
  maxColors: number | null;
  surchargePerPiecePerLocation: number;
}> = [
  { minColors: 1, maxColors: 3, surchargePerPiecePerLocation: 0.0 },
  { minColors: 4, maxColors: 5, surchargePerPiecePerLocation: 1.0 },
  { minColors: 6, maxColors: 7, surchargePerPiecePerLocation: 1.75 },
  { minColors: 8, maxColors: null, surchargePerPiecePerLocation: 2.5 },
];

// ─── DTF ─────────────────────────────────────────────────────────────────

/**
 * DTF per-side per-piece rates by qty tier and print size.
 * Customer-facing. Apply DTF_COLOR_MULTIPLIERS on top of these base rates.
 *
 * Sizes: small (≤5×5), medium (5×5–10×10), large (10×10–14×15), xl (14×15+)
 * "custom" maps to "xl" as the largest size fallback.
 */
export const DTF_RATES_BY_SIZE: ReadonlyArray<{
  minQty: number;
  maxQty: number | null;
  bySize: Readonly<Record<"small" | "medium" | "large" | "xl", number>>;
}> = [
  {
    minQty: 1,
    maxQty: 23,
    bySize: { small: 5.0, medium: 7.0, large: 9.0, xl: 12.0 },
  },
  {
    minQty: 24,
    maxQty: 49,
    bySize: { small: 4.0, medium: 5.5, large: 7.5, xl: 10.0 },
  },
  {
    minQty: 50,
    maxQty: 99,
    bySize: { small: 3.5, medium: 4.5, large: 6.0, xl: 8.0 },
  },
  {
    minQty: 100,
    maxQty: 249,
    bySize: { small: 3.0, medium: 3.5, large: 5.0, xl: 7.0 },
  },
  {
    minQty: 250,
    maxQty: 499,
    bySize: { small: 2.5, medium: 3.0, large: 4.0, xl: 6.0 },
  },
  {
    minQty: 500,
    maxQty: null,
    bySize: { small: 2.0, medium: 2.5, large: 3.5, xl: 5.0 },
  },
];

/**
 * DTF color count multipliers applied on top of the base size rate.
 * colorCount thresholds: 1, 2-3, 4-6, 7+ (full color)
 */
export const DTF_COLOR_MULTIPLIERS: ReadonlyArray<{
  minColors: number;
  maxColors: number | null;
  multiplier: number;
}> = [
  { minColors: 1, maxColors: 1, multiplier: 1.0 },
  { minColors: 2, maxColors: 3, multiplier: 1.15 },
  { minColors: 4, maxColors: 6, multiplier: 1.3 },
  { minColors: 7, maxColors: null, multiplier: 1.5 }, // full color
];

// ─── DTG ─────────────────────────────────────────────────────────────────

/**
 * DTG per-side per-piece rates by qty tier, print size, and shirt type.
 * Customer-facing (2× Zillions 2021 sheet).
 *
 * Sizes: small (≤5×5), medium (5×5–10×10), large (10×10–14×15), xl (14×15+)
 * "custom" maps to "xl" as the largest size fallback.
 */
export const DTG_RATES_BY_SIZE: Readonly<{
  light: ReadonlyArray<{
    minQty: number;
    maxQty: number | null;
    bySize: Readonly<Record<"small" | "medium" | "large" | "xl", number>>;
  }>;
  colored: ReadonlyArray<{
    minQty: number;
    maxQty: number | null;
    bySize: Readonly<Record<"small" | "medium" | "large" | "xl", number>>;
  }>;
}> = {
  light: [
    {
      minQty: 1,
      maxQty: 10,
      bySize: { small: 12.0, medium: 20.0, large: 24.0, xl: 32.6 },
    },
    {
      minQty: 11,
      maxQty: 23,
      bySize: { small: 10.0, medium: 16.0, large: 19.0, xl: 27.4 },
    },
    {
      minQty: 24,
      maxQty: 47,
      bySize: { small: 8.0, medium: 12.0, large: 15.0, xl: 23.4 },
    },
    {
      minQty: 48,
      maxQty: 144,
      bySize: { small: 7.0, medium: 10.0, large: 13.0, xl: 21.4 },
    },
    {
      // 145+ → use 48-144 rates as fallback
      minQty: 145,
      maxQty: null,
      bySize: { small: 7.0, medium: 10.0, large: 13.0, xl: 21.4 },
    },
  ],
  colored: [
    {
      minQty: 1,
      maxQty: 10,
      bySize: { small: 19.0, medium: 31.0, large: 35.0, xl: 44.0 },
    },
    {
      minQty: 11,
      maxQty: 23,
      bySize: { small: 15.0, medium: 25.0, large: 30.0, xl: 38.4 },
    },
    {
      minQty: 24,
      maxQty: 47,
      bySize: { small: 14.0, medium: 23.0, large: 25.0, xl: 33.6 },
    },
    {
      minQty: 48,
      maxQty: 144,
      bySize: { small: 13.0, medium: 19.0, large: 21.0, xl: 29.6 },
    },
    {
      // 145+ → use 48-144 rates as fallback
      minQty: 145,
      maxQty: null,
      bySize: { small: 13.0, medium: 19.0, large: 21.0, xl: 29.6 },
    },
  ],
};

// ─── GARMENT BASE COSTS ───────────────────────────────────────────────────
// Placeholder until SanMar API pricing is connected.

export const GARMENT_BASE_PRICES: Readonly<Record<string, number>> = {
  "t-shirt": 8.0,
  hoodie: 22.0,
  crewneck: 18.0,
  "hat-snapback": 12.0,
  "hat-fitted": 14.0,
  "hat-dad": 10.0,
  "tote-bag": 8.0,
  "long-sleeve": 14.0,
  polo: 20.0,
  jacket: 45.0,
  promo: 10.0, // generic placeholder
};

// ─── SPEED MODIFIERS ─────────────────────────────────────────────────────

export const SPEED_MULTIPLIERS: Readonly<Record<string, number>> = {
  economy: 0.95,
  standard: 1.0,
  rush: 1.20,
};

/** Minimum rush surcharge in CAD — if 20% of decoration total < this, we charge this instead */
export const RUSH_MINIMUM_SURCHARGE = 50.0;

/** Business days for each speed tier */
export const SPEED_BUSINESS_DAYS: Readonly<Record<string, [number, number]>> = {
  economy: [15, 20],
  standard: [12, 15],
  rush: [7, 12],
};

// ─── SHIPPING ─────────────────────────────────────────────────────────────

export const FREE_SHIPPING_THRESHOLD = 500.0; // CAD
export const FLAT_SHIPPING_RATE = 25.0; // CAD — charged when below threshold

// ─── QTY TIER BOUNDARIES ─────────────────────────────────────────────────
// Used for qty nudge display.

export const QTY_TIER_BOUNDARIES = [24, 50, 100, 250, 500] as const;
