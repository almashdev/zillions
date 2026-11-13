import { NextRequest, NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

/**
 * Returns 3–4 random active products (excluding the current one)
 * for the upsell section on the product editor page.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const excludeId = searchParams.get("excludeId");

  const supabase = await createClient();

  let query = supabase
    .from("products")
    .select("id, name, product_type, base_price, variants")
    .eq("is_active", true)
    .limit(8);

  if (excludeId) {
    query = query.neq("id", excludeId);
  }

  const { data: products } = await query;

  // Shuffle and return 4
  const shuffled = (products ?? []).sort(() => Math.random() - 0.5).slice(0, 4);

  return NextResponse.json({ products: shuffled });
}
