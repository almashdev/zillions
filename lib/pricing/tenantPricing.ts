import { createServiceClient } from "@/lib/supabase/server";
import type { TenantPricingRow } from "./types";

/**
 * Fetch a decorator's custom pricing from the database.
 * Returns null if the tenant has no custom pricing (fall back to Zillions base rates).
 */
export async function getTenantPricingRows(
  tenantId: string
): Promise<TenantPricingRow[] | null> {
  const supabase = await createServiceClient();

  const { data, error } = await supabase
    .from("tenant_pricing")
    .select("*")
    .eq("tenant_id", tenantId);

  if (error || !data || data.length === 0) {
    return null;
  }

  return data.map((row) => ({
    method: row.method,
    qtyTierMin: row.qty_tier_min,
    qtyTierMax: row.qty_tier_max,
    colorCount: row.color_count,
    stitchCount: row.stitch_count,
    pricePerPiece: Number(row.price_per_piece),
    setupFee: Number(row.setup_fee),
  }));
}
