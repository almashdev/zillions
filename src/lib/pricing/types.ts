import type { PrintMethod, PrintLocation, SpeedTier, ProductType } from "../../types/database";

export type { PrintMethod, PrintLocation, SpeedTier, ProductType };

export type PrintSize = "small" | "medium" | "large" | "custom";

export interface ScreenPrintConfig {
  method: "screen_print";
  colorCount: number;           // 1 to 6
  locations: PrintLocation[];
  printSize: PrintSize;
  quantity: number;
  setupPaid?: number;           // locations that pay no setup: it was made before
}

export interface EmbroideryConfig {
  method: "embroidery";
  stitchCount: number;          // 5000 to 10000+
  locations: PrintLocation[];
  printSize: PrintSize;
  quantity: number;
  setupPaid?: number;           // locations that pay no setup: it was made before
  threadColors?: number;        // 1 to 8+; affects per-piece surcharge
}

export interface DTFConfig {
  method: "dtf";
  locations: PrintLocation[];
  printSize: PrintSize;
  quantity: number;
  setupPaid?: number;           // locations that pay no setup: it was made before
  colorCount?: number;          // number of ink colors; affects multiplier (default: full color)
}

export interface DTGConfig {
  method: "dtg";
  locations: PrintLocation[];
  printSize: PrintSize;
  quantity: number;
  setupPaid?: number;           // locations that pay no setup: it was made before
  dtgShirtType?: "light" | "colored"; // shirt color type; affects pricing (default: "light")
}

export type DecorationConfig =
  | ScreenPrintConfig
  | EmbroideryConfig
  | DTFConfig
  | DTGConfig;

export interface PriceBreakdown {
  garmentUnitPrice: number;           // per piece, CAD
  decorationPricePerPiece: number;    // per piece, all locations, CAD
  setupFees: number;                  // one-time total, CAD
  unitPrice: number;                  // garment + decoration (no setup)
  lineTotal: number;                  // (unitPrice × qty) + setupFees
  speedMultiplier: number;            // 0.9 / 1.0 / 1.25
  subtotal: number;                   // lineTotal (before shipping)
}

export interface OrderTotal {
  items: Array<{
    productType: ProductType;
    quantity: number;
    breakdown: PriceBreakdown;
  }>;
  subtotal: number;
  shipping: number;
  total: number;
  freeShippingThreshold: number;
  amountUntilFreeShipping: number;
}

export interface QtyNudge {
  currentQty: number;
  nextTierQty: number | null;
  savingsPerUnit: number;
  totalSavings: number;
  /** what the whole line costs at nextTierQty */
  nextTierTotal: number;
  /** how much less the larger order costs in total than this one; 0 when it costs more */
  lessInTotal: number;
}

/** Custom pricing config for a decorator tenant. Overrides base rates. */
export interface TenantPricingRow {
  method: PrintMethod;
  qtyTierMin: number;
  qtyTierMax: number | null;
  colorCount: number | null;
  stitchCount: number | null;
  pricePerPiece: number;
  setupFee: number;
}
