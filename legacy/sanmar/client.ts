/**
 * SanMar Canada PromoStandards API Client
 *
 * Status: STUBBED — awaiting SanMar Canada API credentials.
 * Contact: edi@sanmarcanada.com
 *
 * PromoStandards v2.0.0 spec: https://promostandards.org
 *
 * When credentials arrive:
 * 1. Set SANMAR_API_USER and SANMAR_API_PASSWORD in .env.local
 * 2. Confirm whether SanMar Canada uses SOAP or REST endpoints
 * 3. Implement getProducts(), getInventory(), getPricing() below
 * 4. Run: npm run sync:sanmar to do initial import
 */

import { config } from "@/lib/config";
import type { ProductType, PrintMethod } from "@/types/database";

export interface SanMarProduct {
  style: string;
  name: string;
  description: string;
  brand: string;
  productType: ProductType;
  availableMethods: PrintMethod[];
  variants: Array<{
    color: string;
    colorHex: string;
    sizes: string[];
    images: string[];
  }>;
  basePrice: number; // CAD wholesale
}

export interface SanMarInventoryRecord {
  style: string;
  color: string;
  size: string;
  qtyAvailable: number;
  warehouseCode: string;
}

/**
 * Fetch the full SanMar Canada product catalog.
 * Returns an empty array until API credentials are configured.
 */
export async function getSanMarProducts(): Promise<SanMarProduct[]> {
  if (!config.sanmar.apiUser || !config.sanmar.apiPassword) {
    console.warn(
      "[SanMar] API credentials not configured — returning empty catalog. " +
        "Set SANMAR_API_USER and SANMAR_API_PASSWORD in .env.local"
    );
    return [];
  }

  // TODO: Implement PromoStandards ProductData service call
  // Endpoint: ProductDataService v2.0.0
  // Method: getProduct (with empty filter = full catalog)
  throw new Error(
    "[SanMar] API client not yet implemented. Awaiting credential confirmation."
  );
}

/**
 * Fetch inventory levels for a list of styles.
 */
export async function getSanMarInventory(
  styles: string[]
): Promise<SanMarInventoryRecord[]> {
  if (!config.sanmar.apiUser || !config.sanmar.apiPassword) {
    return [];
  }

  // TODO: Implement PromoStandards Inventory service call
  // Endpoint: InventoryService v2.0.0
  // Method: getFilteredInventoryLevels
  throw new Error("[SanMar] Inventory client not yet implemented.");
}

/**
 * Map a SanMar product category string to a Zillions ProductType.
 */
export function mapSanMarCategory(category: string): ProductType {
  const lower = category.toLowerCase();
  if (lower.includes("hoodie") || lower.includes("pullover")) return "hoodie";
  if (lower.includes("crewneck") || lower.includes("crew")) return "crewneck";
  if (lower.includes("long sleeve")) return "long-sleeve";
  if (lower.includes("polo")) return "polo";
  if (lower.includes("jacket") || lower.includes("fleece zip")) return "jacket";
  if (lower.includes("snapback")) return "hat-snapback";
  if (lower.includes("dad hat") || lower.includes("unstructured")) return "hat-dad";
  if (lower.includes("fitted") || lower.includes("flexfit")) return "hat-fitted";
  if (lower.includes("hat") || lower.includes("cap")) return "hat-snapback";
  if (lower.includes("tote") || lower.includes("bag")) return "tote-bag";
  if (lower.includes("t-shirt") || lower.includes("tee")) return "t-shirt";
  return "promo"; // catch-all for promotional products
}
