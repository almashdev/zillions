/**
 * SanMar Nightly Sync Script
 * Called by /api/cron/sync-sanmar on a daily schedule.
 *
 * Status: Stubbed until API credentials are confirmed.
 */

import { getSanMarProducts, mapSanMarCategory } from "./client";
import { createServiceClient } from "@/lib/supabase/server";

interface SyncResult {
  upserted: number;
  deactivated: number;
  errors: string[];
  durationMs: number;
}

export async function syncSanMarCatalog(): Promise<SyncResult> {
  const startTime = Date.now();
  const errors: string[] = [];

  console.log("[SanMar Sync] Starting catalog sync...");

  const supabase = await createServiceClient();
  let products: Awaited<ReturnType<typeof getSanMarProducts>>;

  try {
    products = await getSanMarProducts();
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    console.error("[SanMar Sync] Failed to fetch catalog:", msg);
    return { upserted: 0, deactivated: 0, errors: [msg], durationMs: Date.now() - startTime };
  }

  if (products.length === 0) {
    console.log("[SanMar Sync] No products returned (stub mode). Skipping.");
    return { upserted: 0, deactivated: 0, errors: [], durationMs: Date.now() - startTime };
  }

  let upserted = 0;
  let deactivated = 0;

  // Upsert all fetched products
  const seenStyles = new Set<string>();

  for (const product of products) {
    seenStyles.add(product.style);

    const { error } = await supabase.from("products").upsert(
      {
        sanmar_style: product.style,
        name: product.name,
        description: product.description,
        brand: product.brand,
        product_type: mapSanMarCategory(product.name),
        available_methods: product.availableMethods,
        variants: product.variants.map((v) => ({
          color: v.color,
          color_hex: v.colorHex,
          sizes: v.sizes,
          images: v.images,
        })),
        base_price: product.basePrice,
        is_active: true,
        synced_at: new Date().toISOString(),
      },
      { onConflict: "sanmar_style" }
    );

    if (error) {
      errors.push(`${product.style}: ${error.message}`);
    } else {
      upserted++;
    }
  }

  // Mark products that weren't in the sync as inactive (discontinued)
  if (seenStyles.size > 0) {
    const stylesArray = Array.from(seenStyles);
    const { data: toDeactivate } = await supabase
      .from("products")
      .select("id, sanmar_style")
      .not("sanmar_style", "in", `(${stylesArray.map((s) => `'${s}'`).join(",")})`)
      .eq("is_active", true)
      .not("sanmar_style", "is", null);

    if (toDeactivate && toDeactivate.length > 0) {
      const { error } = await supabase
        .from("products")
        .update({ is_active: false, synced_at: new Date().toISOString() })
        .in(
          "id",
          toDeactivate.map((p) => p.id)
        );

      if (!error) {
        deactivated = toDeactivate.length;
      }
    }
  }

  const durationMs = Date.now() - startTime;
  console.log(
    `[SanMar Sync] Complete. Upserted: ${upserted}, Deactivated: ${deactivated}, Errors: ${errors.length}, Duration: ${durationMs}ms`
  );

  return { upserted, deactivated, errors, durationMs };
}
