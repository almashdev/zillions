/**
 * Zillions customer-facing pricing matrices.
 * All prices in CAD dollars. Customer-facing rates (2× supplier cost).
 */

// ─── SCREEN PRINT ─────────────────────────────────────────────────────────

export let SCREEN_PRINT_RATES: ReadonlyArray<{
  minQty: number;
  maxQty: number | null;
  byColors: Readonly<Record<number, number>>;
}> = [
  {
    minQty: 1,
    maxQty: 23,
    byColors: { 1: 7.8, 2: 9.8, 3: 11.8, 4: 13.8, 5: 15.8, 6: 17.8 },
  },
  {
    minQty: 24,
    maxQty: 49,
    byColors: { 1: 7.0, 2: 8.0, 3: 9.0, 4: 10.0, 5: 11.0, 6: 12.0 },
  },
  {
    minQty: 50,
    maxQty: 99,
    byColors: { 1: 6.0, 2: 7.0, 3: 8.0, 4: 9.0, 5: 10.0, 6: 11.0 },
  },
  {
    minQty: 100,
    maxQty: 249,
    byColors: { 1: 5.0, 2: 6.0, 3: 7.0, 4: 8.0, 5: 9.0, 6: 10.0 },
  },
  {
    minQty: 250,
    maxQty: 499,
    byColors: { 1: 4.0, 2: 5.0, 3: 6.0, 4: 7.0, 5: 8.0, 6: 9.0 },
  },
  {
    minQty: 500,
    maxQty: null,
    byColors: { 1: 3.0, 2: 3.6, 3: 4.2, 4: 4.8, 5: 5.4, 6: 6.0 },
  },
];

/** Setup fee per color per location — customer-facing */
export let SCREEN_PRINT_SETUP_PER_COLOR = 100.0;

// ─── EMBROIDERY ───────────────────────────────────────────────────────────

export let EMBROIDERY_RATES: ReadonlyArray<{
  minQty: number;
  maxQty: number | null;
  byStitches: Readonly<Record<number, number>>;
}> = [
  {
    minQty: 1,
    maxQty: 98,
    byStitches: {
      5000: 18.0,
      6000: 20.0,
      7000: 22.0,
      8000: 24.0,
      9000: 26.0,
      10000: 28.0,
    },
  },
  {
    minQty: 99,
    maxQty: 499,
    byStitches: {
      5000: 16.0,
      6000: 18.0,
      7000: 20.0,
      8000: 22.0,
      9000: 24.0,
      10000: 26.0,
    },
  },
  {
    minQty: 500,
    maxQty: null,
    byStitches: {
      5000: 14.0,
      6000: 16.0,
      7000: 18.0,
      8000: 20.0,
      9000: 22.0,
      10000: 24.0,
    },
  },
];

/** Rate per 1,000 stitches above 10,000 — customer-facing */
export let EMBROIDERY_RATE_PER_1K_ABOVE_10K = 2.8;

/** Digitizing fee up to 8,000 stitches — customer-facing */
export let EMBROIDERY_DIGITIZING_BASE = 180.0;

/** Digitizing per 1,000 stitches above 8,000 — customer-facing */
export let EMBROIDERY_DIGITIZING_PER_1K_ABOVE_8K = 14.0;

/**
 * Thread color surcharge per piece per location.
 * 1-3 colors: no surcharge; 4-5: +$2.00; 6-7: +$3.50; 8+: +$5.00
 */
export let EMBROIDERY_THREAD_COLOR_SURCHARGE: ReadonlyArray<{
  minColors: number;
  maxColors: number | null;
  surchargePerPiecePerLocation: number;
}> = [
  { minColors: 1, maxColors: 3, surchargePerPiecePerLocation: 0.0 },
  { minColors: 4, maxColors: 5, surchargePerPiecePerLocation: 2.0 },
  { minColors: 6, maxColors: 7, surchargePerPiecePerLocation: 3.5 },
  { minColors: 8, maxColors: null, surchargePerPiecePerLocation: 5.0 },
];

// ─── DTF ─────────────────────────────────────────────────────────────────

/**
 * DTF per-side per-piece rates by qty tier and print size.
 * Apply DTF_COLOR_MULTIPLIERS on top of these base rates.
 *
 * Sizes: small (<=5x5), medium (5x5-10x10), large (10x10-14x15), xl (14x15+)
 */
export let DTF_RATES_BY_SIZE: ReadonlyArray<{
  minQty: number;
  maxQty: number | null;
  bySize: Readonly<Record<"small" | "medium" | "large" | "xl", number>>;
}> = [
  {
    minQty: 1,
    maxQty: 23,
    bySize: { small: 10.0, medium: 14.0, large: 18.0, xl: 24.0 },
  },
  {
    minQty: 24,
    maxQty: 49,
    bySize: { small: 8.0, medium: 11.0, large: 15.0, xl: 20.0 },
  },
  {
    minQty: 50,
    maxQty: 99,
    bySize: { small: 7.0, medium: 9.0, large: 12.0, xl: 16.0 },
  },
  {
    minQty: 100,
    maxQty: 249,
    bySize: { small: 6.0, medium: 7.0, large: 10.0, xl: 14.0 },
  },
  {
    minQty: 250,
    maxQty: 499,
    bySize: { small: 5.0, medium: 6.0, large: 8.0, xl: 12.0 },
  },
  {
    minQty: 500,
    maxQty: null,
    bySize: { small: 4.0, medium: 5.0, large: 7.0, xl: 10.0 },
  },
];

/**
 * DTF color count multipliers applied on top of the base size rate.
 */
export let DTF_COLOR_MULTIPLIERS: ReadonlyArray<{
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
 *
 * Sizes: small (<=5x5), medium (5x5-10x10), large (10x10-14x15), xl (14x15+)
 */
export let DTG_RATES_BY_SIZE: Readonly<{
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
      bySize: { small: 24.0, medium: 40.0, large: 48.0, xl: 65.2 },
    },
    {
      minQty: 11,
      maxQty: 23,
      bySize: { small: 20.0, medium: 32.0, large: 38.0, xl: 54.8 },
    },
    {
      minQty: 24,
      maxQty: 47,
      bySize: { small: 16.0, medium: 24.0, large: 30.0, xl: 46.8 },
    },
    {
      minQty: 48,
      maxQty: 144,
      bySize: { small: 14.0, medium: 20.0, large: 26.0, xl: 42.8 },
    },
    {
      minQty: 145,
      maxQty: null,
      bySize: { small: 14.0, medium: 20.0, large: 26.0, xl: 42.8 },
    },
  ],
  colored: [
    {
      minQty: 1,
      maxQty: 10,
      bySize: { small: 38.0, medium: 62.0, large: 70.0, xl: 88.0 },
    },
    {
      minQty: 11,
      maxQty: 23,
      bySize: { small: 30.0, medium: 50.0, large: 60.0, xl: 76.8 },
    },
    {
      minQty: 24,
      maxQty: 47,
      bySize: { small: 28.0, medium: 46.0, large: 50.0, xl: 67.2 },
    },
    {
      minQty: 48,
      maxQty: 144,
      bySize: { small: 26.0, medium: 38.0, large: 42.0, xl: 59.2 },
    },
    {
      minQty: 145,
      maxQty: null,
      bySize: { small: 26.0, medium: 38.0, large: 42.0, xl: 59.2 },
    },
  ],
};

// ─── GARMENT BASE COSTS ───────────────────────────────────────────────────

export let GARMENT_BASE_PRICES: Readonly<Record<string, number>> = {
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
  promo: 10.0,
};

// ─── SPEED MODIFIERS ─────────────────────────────────────────────────────

export let SPEED_MULTIPLIERS: Readonly<Record<string, number>> = {
  economy: 0.95,
  standard: 1.0,
  rush: 1.20,
};

export let RUSH_MINIMUM_SURCHARGE = 50.0;

export let SPEED_BUSINESS_DAYS: Readonly<Record<string, [number, number]>> = {
  economy: [15, 20],
  standard: [12, 15],
  rush: [7, 12],
};

// ─── SHIPPING ─────────────────────────────────────────────────────────────

export let FREE_SHIPPING_THRESHOLD = 500.0;
export let FLAT_SHIPPING_RATE = 25.0;

// ─── QTY TIER BOUNDARIES ─────────────────────────────────────────────────

export let QTY_TIER_BOUNDARIES = [24, 50, 100, 250, 500];

// ─── Settings ───────────────────────────────────────────────────────────────
// The values above are the defaults. The `pricing` setting (db/migrations/0006_settings.sql) holds the same shape and an
// Admin may change it; the server and the editor call applyPricing() with it before any price is computed.
export type PricingSettings = Partial<{
  SCREEN_PRINT_RATES: typeof SCREEN_PRINT_RATES;
  SCREEN_PRINT_SETUP_PER_COLOR: typeof SCREEN_PRINT_SETUP_PER_COLOR;
  EMBROIDERY_RATES: typeof EMBROIDERY_RATES;
  EMBROIDERY_RATE_PER_1K_ABOVE_10K: typeof EMBROIDERY_RATE_PER_1K_ABOVE_10K;
  EMBROIDERY_DIGITIZING_BASE: typeof EMBROIDERY_DIGITIZING_BASE;
  EMBROIDERY_DIGITIZING_PER_1K_ABOVE_8K: typeof EMBROIDERY_DIGITIZING_PER_1K_ABOVE_8K;
  EMBROIDERY_THREAD_COLOR_SURCHARGE: typeof EMBROIDERY_THREAD_COLOR_SURCHARGE;
  DTF_RATES_BY_SIZE: typeof DTF_RATES_BY_SIZE;
  DTF_COLOR_MULTIPLIERS: typeof DTF_COLOR_MULTIPLIERS;
  DTG_RATES_BY_SIZE: typeof DTG_RATES_BY_SIZE;
  GARMENT_BASE_PRICES: typeof GARMENT_BASE_PRICES;
  SPEED_MULTIPLIERS: typeof SPEED_MULTIPLIERS;
  RUSH_MINIMUM_SURCHARGE: typeof RUSH_MINIMUM_SURCHARGE;
  SPEED_BUSINESS_DAYS: typeof SPEED_BUSINESS_DAYS;
  FREE_SHIPPING_THRESHOLD: typeof FREE_SHIPPING_THRESHOLD;
  FLAT_SHIPPING_RATE: typeof FLAT_SHIPPING_RATE;
  QTY_TIER_BOUNDARIES: typeof QTY_TIER_BOUNDARIES;
}>;

export function applyPricing(p: PricingSettings | null | undefined): void {
  if (!p) return;
  if (p.SCREEN_PRINT_RATES !== undefined) SCREEN_PRINT_RATES = p.SCREEN_PRINT_RATES;
  if (p.SCREEN_PRINT_SETUP_PER_COLOR !== undefined) SCREEN_PRINT_SETUP_PER_COLOR = p.SCREEN_PRINT_SETUP_PER_COLOR;
  if (p.EMBROIDERY_RATES !== undefined) EMBROIDERY_RATES = p.EMBROIDERY_RATES;
  if (p.EMBROIDERY_RATE_PER_1K_ABOVE_10K !== undefined) EMBROIDERY_RATE_PER_1K_ABOVE_10K = p.EMBROIDERY_RATE_PER_1K_ABOVE_10K;
  if (p.EMBROIDERY_DIGITIZING_BASE !== undefined) EMBROIDERY_DIGITIZING_BASE = p.EMBROIDERY_DIGITIZING_BASE;
  if (p.EMBROIDERY_DIGITIZING_PER_1K_ABOVE_8K !== undefined) EMBROIDERY_DIGITIZING_PER_1K_ABOVE_8K = p.EMBROIDERY_DIGITIZING_PER_1K_ABOVE_8K;
  if (p.EMBROIDERY_THREAD_COLOR_SURCHARGE !== undefined) EMBROIDERY_THREAD_COLOR_SURCHARGE = p.EMBROIDERY_THREAD_COLOR_SURCHARGE;
  if (p.DTF_RATES_BY_SIZE !== undefined) DTF_RATES_BY_SIZE = p.DTF_RATES_BY_SIZE;
  if (p.DTF_COLOR_MULTIPLIERS !== undefined) DTF_COLOR_MULTIPLIERS = p.DTF_COLOR_MULTIPLIERS;
  if (p.DTG_RATES_BY_SIZE !== undefined) DTG_RATES_BY_SIZE = p.DTG_RATES_BY_SIZE;
  if (p.GARMENT_BASE_PRICES !== undefined) GARMENT_BASE_PRICES = p.GARMENT_BASE_PRICES;
  if (p.SPEED_MULTIPLIERS !== undefined) SPEED_MULTIPLIERS = p.SPEED_MULTIPLIERS;
  if (p.RUSH_MINIMUM_SURCHARGE !== undefined) RUSH_MINIMUM_SURCHARGE = p.RUSH_MINIMUM_SURCHARGE;
  if (p.SPEED_BUSINESS_DAYS !== undefined) SPEED_BUSINESS_DAYS = p.SPEED_BUSINESS_DAYS;
  if (p.FREE_SHIPPING_THRESHOLD !== undefined) FREE_SHIPPING_THRESHOLD = p.FREE_SHIPPING_THRESHOLD;
  if (p.FLAT_SHIPPING_RATE !== undefined) FLAT_SHIPPING_RATE = p.FLAT_SHIPPING_RATE;
  if (p.QTY_TIER_BOUNDARIES !== undefined) QTY_TIER_BOUNDARIES = p.QTY_TIER_BOUNDARIES;
}
