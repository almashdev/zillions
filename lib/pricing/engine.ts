/**
 * Zillions Pricing Engine
 *
 * Pure functions — no side effects, no DB calls, no HTTP.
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
  DTF_RATES,
  DTG_RATES,
  GARMENT_BASE_PRICES,
  SPEED_MULTIPLIERS,
  SPEED_BUSINESS_DAYS,
  RUSH_MINIMUM_SURCHARGE,
  FREE_SHIPPING_THRESHOLD,
  FLAT_SHIPPING_RATE,
  QTY_TIER_BOUNDARIES,
} from "./matrices";

import type {
  DecorationConfig,
  PriceBreakdown,
  QtyNudge,
  SpeedTier,
  ProductType,
  TenantPricingRow,
  PrintMethod,
  PrintLocation,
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

  // Setup fee: $50/color/location (customer-facing)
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
 * Calculate total decoration cost for an embroidery order.
 */
export function calculateEmbroidery(
  qty: number,
  stitchCount: number,
  locationCount: number,
  tenantPricing?: TenantPricingRow[]
): { decorationPerPiece: number; setupFees: number } {
  const ratePerLocation = getEmbroideryRatePerPiece(qty, stitchCount, tenantPricing);
  const decorationPerPiece = round2(ratePerLocation * locationCount);
  // Digitizing fee is per location (separate needle for each location)
  const setupFees = round2(
    calculateEmbroideryDigitizingFee(stitchCount, tenantPricing) * locationCount
  );
  return { decorationPerPiece, setupFees };
}

// ─── DTF ─────────────────────────────────────────────────────────────────

export function calculateDTF(
  qty: number,
  locationCount: number,
  tenantPricing?: TenantPricingRow[]
): { decorationPerPiece: number; setupFees: number } {
  let pricePerSide: number;

  if (tenantPricing) {
    const row = tenantPricing.find(
      (r) =>
        r.method === "dtf" &&
        qty >= r.qtyTierMin &&
        (r.qtyTierMax === null || qty <= r.qtyTierMax)
    );
    pricePerSide = row?.pricePerPiece ?? findQtyTier(DTF_RATES, qty).pricePerSide;
  } else {
    pricePerSide = findQtyTier(DTF_RATES, qty).pricePerSide;
  }

  return {
    decorationPerPiece: round2(pricePerSide * locationCount),
    setupFees: 0,
  };
}

// ─── DTG ─────────────────────────────────────────────────────────────────

export function calculateDTG(
  qty: number,
  locationCount: number,
  tenantPricing?: TenantPricingRow[]
): { decorationPerPiece: number; setupFees: number } {
  let pricePerSide: number;

  if (tenantPricing) {
    const row = tenantPricing.find(
      (r) =>
        r.method === "dtg" &&
        qty >= r.qtyTierMin &&
        (r.qtyTierMax === null || qty <= r.qtyTierMax)
    );
    pricePerSide = row?.pricePerPiece ?? findQtyTier(DTG_RATES, qty).pricePerSide;
  } else {
    pricePerSide = findQtyTier(DTG_RATES, qty).pricePerSide;
  }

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
        tenantPricing
      ));
      break;

    case "dtf":
      ({ decorationPerPiece, setupFees } = calculateDTF(qty, locationCount, tenantPricing));
      break;

    case "dtg":
      ({ decorationPerPiece, setupFees } = calculateDTG(qty, locationCount, tenantPricing));
      break;
  }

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

/**
 * Tell the customer how many more units they need to reach the next price tier
 * and how much they'd save per unit.
 */
export function getQtyNudge(
  currentQty: number,
  productType: ProductType,
  config: Omit<DecorationConfig, "quantity">,
  speedTier: SpeedTier,
  tenantPricing?: TenantPricingRow[]
): QtyNudge {
  const nextTierQty =
    (QTY_TIER_BOUNDARIES as ReadonlyArray<number>).find((b) => b > currentQty) ?? null;

  if (!nextTierQty) {
    return { currentQty, nextTierQty: null, savingsPerUnit: 0, totalSavings: 0 };
  }

  const currentBreakdown = calculateLineItemPrice(
    productType,
    { ...config, quantity: currentQty } as DecorationConfig,
    speedTier,
    tenantPricing
  );

  const nextBreakdown = calculateLineItemPrice(
    productType,
    { ...config, quantity: nextTierQty } as DecorationConfig,
    speedTier,
    tenantPricing
  );

  const savingsPerUnit = round2(currentBreakdown.unitPrice - nextBreakdown.unitPrice);
  const totalSavings = round2(savingsPerUnit * nextTierQty);

  return { currentQty, nextTierQty, savingsPerUnit, totalSavings };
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
