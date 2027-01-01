/**
 * Zillions Pricing Engine
 *
 * Pure functions, no side effects, no DB calls, no HTTP.
 * All inputs in plain numbers (CAD dollars). All outputs in CAD dollars.
 * Tested exhaustively in __tests__/pricing.test.ts.
 */

import {
  SCREEN_PRINT_RATES,
  SCREEN_PRINT_SETUP_PER_COLOR,
  EMBROIDERY_RATES,
  EMBROIDERY_RATE_PER_1K_ABOVE_10K,
  EMBROIDERY_DIGITIZING_BASE,
  EMBROIDERY_DIGITIZING_PER_1K_ABOVE_8K,
  EMBROIDERY_THREAD_COLOR_SURCHARGE,
  DTF_RATES_BY_SIZE,
  DTF_COLOR_MULTIPLIERS,
  DTG_RATES_BY_SIZE,
  GARMENT_BASE_PRICES,
  SPEED_MULTIPLIERS,
  SPEED_BUSINESS_DAYS,
  RUSH_MINIMUM_SURCHARGE,
  FREE_SHIPPING_THRESHOLD,
  FLAT_SHIPPING_RATE,
} from "./matrices";

import type {
  DecorationConfig,
  PriceBreakdown,
  QtyNudge,
  SpeedTier,
  ProductType,
  TenantPricingRow,
  PrintSize,
} from "./types";

// ─── INTERNAL HELPERS ─────────────────────────────────────────────────────

function round2(n: number): number {
  return Math.round(n * 100) / 100;
}

function findQtyTier<T extends { minQty: number; maxQty: number | null }>(
  tiers: ReadonlyArray<T>,
  qty: number
): T {
  const tier = tiers.find(
    (t) => qty >= t.minQty && (t.maxQty === null || qty <= t.maxQty)
  );
  if (!tier) {
    // Fallback: use the last tier (highest volume)
    return tiers[tiers.length - 1];
  }
  return tier;
}

/**
 * Maps PrintSize to the DTG/DTF internal size key.
 * "custom" is treated as "xl" (largest/most expensive fallback).
 */
function printSizeToKey(printSize: PrintSize): "small" | "medium" | "large" | "xl" {
  switch (printSize) {
    case "small":  return "small";
    case "medium": return "medium";
    case "large":  return "large";
    case "custom": return "xl";
  }
}

// ─── SCREEN PRINT ─────────────────────────────────────────────────────────

/**
 * Get the screen print per-piece rate for a given qty and color count.
 * Uses Zillions base rates unless overridden by tenantPricing.
 */
export function getScreenPrintRatePerPiece(
  qty: number,
  colorCount: number,
  tenantPricing?: TenantPricingRow[]
): number {
  const clampedColors = Math.min(Math.max(colorCount, 1), 6);

  if (tenantPricing) {
    const row = tenantPricing.find(
      (r) =>
        r.method === "screen_print" &&
        r.colorCount === clampedColors &&
        qty >= r.qtyTierMin &&
        (r.qtyTierMax === null || qty <= r.qtyTierMax)
    );
    if (row) return row.pricePerPiece;
  }

  const tier = findQtyTier(SCREEN_PRINT_RATES, qty);
  return tier.byColors[clampedColors] ?? tier.byColors[6];
}

/**
 * Calculate total decoration cost for a screen print order.
 * Returns: { decorationPerPiece, setupFees }
 */
export function calculateScreenPrint(
  qty: number,
  colorCount: number,
  locationCount: number,
  tenantPricing?: TenantPricingRow[]
): { decorationPerPiece: number; setupFees: number } {
  const ratePerPiecePerLocation = getScreenPrintRatePerPiece(
    qty,
    colorCount,
    tenantPricing
  );

  const decorationPerPiece = round2(ratePerPiecePerLocation * locationCount);

  // Setup fee per ink colour and location (SCREEN_PRINT_SETUP_PER_COLOR), charged once
  const setupFeePerLocation = tenantPricing
    ? (tenantPricing.find(
        (r) => r.method === "screen_print" && r.colorCount === colorCount
      )?.setupFee ?? SCREEN_PRINT_SETUP_PER_COLOR)
    : SCREEN_PRINT_SETUP_PER_COLOR;

  const setupFees = round2(setupFeePerLocation * colorCount * locationCount);

  return { decorationPerPiece, setupFees };
}

// ─── EMBROIDERY ───────────────────────────────────────────────────────────

/**
 * Get the embroidery per-piece rate for a given qty and stitch count.
 * Supported stitch counts: 5000, 6000, 7000, 8000, 9000, 10000, 10000+
 */
export function getEmbroideryRatePerPiece(
  qty: number,
  stitchCount: number,
  tenantPricing?: TenantPricingRow[]
): number {
  if (tenantPricing) {
    const row = tenantPricing.find(
      (r) =>
        r.method === "embroidery" &&
        r.stitchCount === stitchCount &&
        qty >= r.qtyTierMin &&
        (r.qtyTierMax === null || qty <= r.qtyTierMax)
    );
    if (row) return row.pricePerPiece;
  }

  const tier = findQtyTier(EMBROIDERY_RATES, qty);

  // Snap to nearest 1,000 stitch increment for base lookup
  const baseStitch = Math.min(Math.max(Math.round(stitchCount / 1000) * 1000, 5000), 10000);
  const baseRate = tier.byStitches[baseStitch] ?? tier.byStitches[10000];

  // Add overage for stitches above 10,000
  if (stitchCount > 10000) {
    const extra1kBlocks = Math.ceil((stitchCount - 10000) / 1000);
    return round2(baseRate + extra1kBlocks * EMBROIDERY_RATE_PER_1K_ABOVE_10K);
  }

  return baseRate;
}

/**
 * Calculate total digitizing fee for an embroidery order (one-time, not per piece).
 */
export function calculateEmbroideryDigitizingFee(
  stitchCount: number,
  tenantPricing?: TenantPricingRow[]
): number {
  if (tenantPricing) {
    const row = tenantPricing.find(
      (r) => r.method === "embroidery" && r.stitchCount === null
    );
    if (row) return row.setupFee;
  }

  if (stitchCount <= 8000) {
    return EMBROIDERY_DIGITIZING_BASE;
  }

  const extra1kBlocks = Math.ceil((stitchCount - 8000) / 1000);
  return round2(
    EMBROIDERY_DIGITIZING_BASE + extra1kBlocks * EMBROIDERY_DIGITIZING_PER_1K_ABOVE_8K
  );
}

/**
 * Get the thread color surcharge per piece per location.
 * 1-3 colors: $0; 4-5: $1.00; 6-7: $1.75; 8+: $2.50
 */
export function getThreadColorSurcharge(threadColors: number): number {
  const entry = EMBROIDERY_THREAD_COLOR_SURCHARGE.find(
    (s) =>
      threadColors >= s.minColors &&
      (s.maxColors === null || threadColors <= s.maxColors)
  );
  return entry?.surchargePerPiecePerLocation ?? 0;
}

/**
 * Calculate total decoration cost for an embroidery order.
 * @param threadColors - number of thread colors (1 to 8+); defaults to 1 (no surcharge)
 */
export function calculateEmbroidery(
  qty: number,
  stitchCount: number,
  locationCount: number,
  tenantPricing?: TenantPricingRow[],
  threadColors = 1
): { decorationPerPiece: number; setupFees: number } {
  const ratePerLocation = getEmbroideryRatePerPiece(qty, stitchCount, tenantPricing);
  const surchargePerLocation = getThreadColorSurcharge(threadColors);
  const decorationPerPiece = round2((ratePerLocation + surchargePerLocation) * locationCount);
  // Digitizing fee is per location (separate needle for each location)
  const setupFees = round2(
    calculateEmbroideryDigitizingFee(stitchCount, tenantPricing) * locationCount
  );
  return { decorationPerPiece, setupFees };
}

// ─── DTF ─────────────────────────────────────────────────────────────────

/**
 * Calculate total decoration cost for a DTF order.
 * @param printSize  - Size of the print area; defaults to "large"
 * @param colorCount - Number of ink colors; defaults to 7 (full color, 1.5× multiplier)
 */
export function calculateDTF(
  qty: number,
  locationCount: number,
  tenantPricing?: TenantPricingRow[],
  printSize: PrintSize = "large",
  colorCount = 7
): { decorationPerPiece: number; setupFees: number } {

  if (tenantPricing) {
    const row = tenantPricing.find(
      (r) =>
        r.method === "dtf" &&
        qty >= r.qtyTierMin &&
        (r.qtyTierMax === null || qty <= r.qtyTierMax)
    );
    if (row) {
      // Tenant override: use flat rate (no size/color adjustment from tenant rows)
      return {
        decorationPerPiece: round2(row.pricePerPiece * locationCount),
        setupFees: 0,
      };
    }
  }

  const sizeKey = printSizeToKey(printSize);
  const tier = findQtyTier(DTF_RATES_BY_SIZE, qty);
  const pricePerSide = tier.bySize[sizeKey];

  // Apply color multiplier
  const colorEntry = DTF_COLOR_MULTIPLIERS.find(
    (c) =>
      colorCount >= c.minColors &&
      (c.maxColors === null || colorCount <= c.maxColors)
  );
  const multiplier = colorEntry?.multiplier ?? 1.5; // default full color

  return {
    decorationPerPiece: round2(pricePerSide * multiplier * locationCount),
    setupFees: 0,
  };
}

// ─── DTG ─────────────────────────────────────────────────────────────────

/**
 * Calculate total decoration cost for a DTG order.
 * @param printSize  - Size of the print area; defaults to "large"
 * @param shirtType  - "light" (white/light) or "colored"; defaults to "light"
 */
export function calculateDTG(
  qty: number,
  locationCount: number,
  tenantPricing?: TenantPricingRow[],
  printSize: PrintSize = "large",
  shirtType: "light" | "colored" = "light"
): { decorationPerPiece: number; setupFees: number } {
  if (tenantPricing) {
    const row = tenantPricing.find(
      (r) =>
        r.method === "dtg" &&
        qty >= r.qtyTierMin &&
        (r.qtyTierMax === null || qty <= r.qtyTierMax)
    );
    if (row) {
      // Tenant override: use flat rate
      return {
        decorationPerPiece: round2(row.pricePerPiece * locationCount),
        setupFees: 0,
      };
    }
  }

  const sizeKey = printSizeToKey(printSize);
  const tiers = DTG_RATES_BY_SIZE[shirtType];
  const tier = findQtyTier(tiers, qty);
  const pricePerSide = tier.bySize[sizeKey];

  return {
    decorationPerPiece: round2(pricePerSide * locationCount),
    setupFees: 0,
  };
}

// ─── GARMENT COST ─────────────────────────────────────────────────────────

export function getGarmentBasePrice(productType: ProductType): number {
  return GARMENT_BASE_PRICES[productType] ?? GARMENT_BASE_PRICES["t-shirt"];
}

// ─── SPEED MODIFIER ───────────────────────────────────────────────────────

export function getSpeedMultiplier(speedTier: SpeedTier): number {
  return SPEED_MULTIPLIERS[speedTier] ?? 1.0;
}

export function getExpectedDeliveryRange(speedTier: SpeedTier): [number, number] {
  return SPEED_BUSINESS_DAYS[speedTier] ?? [7, 12];
}

// ─── FULL PRICE BREAKDOWN ─────────────────────────────────────────────────

/**
 * Calculate the complete price breakdown for a single line item.
 *
 * @param productType  - Product type, used for garment base price
 * @param config       - Decoration config (method, colors/stitches, locations, qty)
 * @param speedTier    - Economy / Standard / Rush
 * @param tenantPricing - Optional decorator custom pricing rows
 */
export function calculateLineItemPrice(
  productType: ProductType,
  config: DecorationConfig,
  speedTier: SpeedTier,
  tenantPricing?: TenantPricingRow[]
): PriceBreakdown {
  const garmentUnitPrice = getGarmentBasePrice(productType);
  const locationCount = config.locations.length;
  const qty = config.quantity;
  const speedMultiplier = getSpeedMultiplier(speedTier);

  let decorationPerPiece: number;
  let setupFees: number;

  switch (config.method) {
    case "screen_print":
      ({ decorationPerPiece, setupFees } = calculateScreenPrint(
        qty,
        config.colorCount,
        locationCount,
        tenantPricing
      ));
      break;

    case "embroidery":
      ({ decorationPerPiece, setupFees } = calculateEmbroidery(
        qty,
        config.stitchCount,
        locationCount,
        tenantPricing,
        config.threadColors
      ));
      break;

    case "dtf":
      ({ decorationPerPiece, setupFees } = calculateDTF(
        qty,
        locationCount,
        tenantPricing,
        config.printSize,
        config.colorCount
      ));
      break;

    case "dtg":
      ({ decorationPerPiece, setupFees } = calculateDTG(
        qty,
        locationCount,
        tenantPricing,
        config.printSize,
        config.dtgShirtType
      ));
      break;
  }

  // Setup is charged for each location: one whose stitch file or screens were made before is free
  if (config.setupPaid) setupFees = round2((setupFees * Math.max(0, locationCount - config.setupPaid)) / locationCount);

  // Speed modifier applies to decoration cost only (not setup fees, not garment)
  const decorationAdjusted = round2(decorationPerPiece * speedMultiplier);

  // Rush: ensure minimum $50 surcharge; shown as "+20%" in UI
  let rushSurchargeAdj = 0;
  if (speedTier === "rush") {
    const rushPremiumTotal = round2((decorationAdjusted - decorationPerPiece) * qty);
    if (rushPremiumTotal < RUSH_MINIMUM_SURCHARGE) {
      rushSurchargeAdj = round2(RUSH_MINIMUM_SURCHARGE - rushPremiumTotal);
    }
  }

  const unitPrice = round2(garmentUnitPrice + decorationAdjusted);
  const lineTotal = round2(unitPrice * qty + setupFees + rushSurchargeAdj);

  return {
    garmentUnitPrice,
    decorationPricePerPiece: decorationAdjusted,
    setupFees,
    unitPrice,
    lineTotal,
    speedMultiplier,
    subtotal: lineTotal,
  };
}

// ─── SHIPPING ─────────────────────────────────────────────────────────────

export function calculateShipping(subtotal: number): number {
  return subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING_RATE;
}

export function getShippingStatus(subtotal: number): {
  isFreeShipping: boolean;
  amountUntilFree: number;
  progressPct: number;
} {
  const isFreeShipping = subtotal >= FREE_SHIPPING_THRESHOLD;
  const amountUntilFree = isFreeShipping
    ? 0
    : round2(FREE_SHIPPING_THRESHOLD - subtotal);
  const progressPct = Math.min(
    round2((subtotal / FREE_SHIPPING_THRESHOLD) * 100),
    100
  );
  return { isFreeShipping, amountUntilFree, progressPct };
}

// ─── QTY NUDGE ────────────────────────────────────────────────────────────

/** Omit that keeps each member of a union (plain Omit collapses DecorationConfig to its shared fields). */
type DistributiveOmit<T, K extends PropertyKey> = T extends unknown ? Omit<T, K> : never;

/** The quantities where the price per piece changes, from the price table of this print method (each method has its own). */
export function qtyBreaks(config: Pick<DecorationConfig, "method"> & { dtgShirtType?: "light" | "colored" }): number[] {
  const rows: ReadonlyArray<{ minQty: number }> = config.method === "screen_print" ? SCREEN_PRINT_RATES : config.method === "embroidery" ? EMBROIDERY_RATES
    : config.method === "dtf" ? DTF_RATES_BY_SIZE : DTG_RATES_BY_SIZE[config.dtgShirtType ?? "light"];
  return rows.map((r) => r.minQty).sort((a, b) => a - b);
}

/** The next quantity with a lower price per piece, what it saves, and whether the larger order costs less in total (just
 *  under a break it can: the buyer is told). `sell` turns a price into the store's price (a print shop store's markup). */
export function getQtyNudge(
  currentQty: number,
  productType: ProductType,
  config: DistributiveOmit<DecorationConfig, "quantity">,
  speedTier: SpeedTier,
  tenantPricing?: TenantPricingRow[],
  sell: (b: PriceBreakdown, quantity: number) => PriceBreakdown = (b) => b
): QtyNudge {
  const at = (quantity: number) => sell(calculateLineItemPrice(productType, { ...config, quantity } as DecorationConfig, speedTier, tenantPricing), quantity);
  const now = at(currentQty);
  for (const nextTierQty of qtyBreaks(config).filter((b) => b > currentQty)) {
    const next = at(nextTierQty);
    const savingsPerUnit = round2(now.unitPrice - next.unitPrice);
    if (savingsPerUnit <= 0) continue;
    return { currentQty, nextTierQty, savingsPerUnit, totalSavings: round2(savingsPerUnit * nextTierQty), nextTierTotal: next.lineTotal, lessInTotal: Math.max(0, round2(now.lineTotal - next.lineTotal)) };
  }
  return { currentQty, nextTierQty: null, savingsPerUnit: 0, totalSavings: 0, nextTierTotal: 0, lessInTotal: 0 };
}

// ─── PRICE RANGE (quote page) ─────────────────────────────────────────────

/**
 * Returns a ±15% price range for the quote page.
 */
export function calculatePriceRange(
  productType: ProductType,
  config: DecorationConfig,
  speedTier: SpeedTier,
  tenantPricing?: TenantPricingRow[]
): { low: number; high: number; midpoint: number } {
  const breakdown = calculateLineItemPrice(
    productType,
    config,
    speedTier,
    tenantPricing
  );

  const midpoint = breakdown.lineTotal;
  return {
    low: round2(midpoint * 0.85),
    high: round2(midpoint * 1.15),
    midpoint,
  };
}
