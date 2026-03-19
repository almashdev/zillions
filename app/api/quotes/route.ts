import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";
import { getTenantIdFromHeaders } from "@/lib/tenant";
import { calculatePriceRange } from "@/lib/pricing/engine";
import { getTenantPricingRows } from "@/lib/pricing/tenantPricing";
import { sendQuoteConfirmationEmail } from "@/lib/email/sendOrderConfirmation";
import type { PrintMethod, PrintLocation, SpeedTier } from "@/types/database";
import type { DecorationConfig } from "@/lib/pricing/types";

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      name, email, phone, productType, quantity, method,
      locations, colorCount, stitchCount, printSize, speedTier, notes,
    } = body;

    if (!name || !email || !productType || !quantity || !method) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const tenantId = await getTenantIdFromHeaders();
    const tenantPricing = await getTenantPricingRows(tenantId);

    // Calculate price range
    const config: DecorationConfig = (() => {
      const base = {
        locations: (locations as PrintLocation[]) ?? ["front"],
        printSize: printSize ?? "large",
        quantity: Number(quantity),
      };
      if (method === "screen_print") {
        return { ...base, method: "screen_print" as const, colorCount: colorCount ?? 1 };
      }
      if (method === "embroidery") {
        return { ...base, method: "embroidery" as const, stitchCount: stitchCount ?? 8000 };
      }
      if (method === "dtf") {
        return { ...base, method: "dtf" as const };
      }
      return { ...base, method: "dtg" as const };
    })();

    const range = calculatePriceRange(
      productType,
      config,
      (speedTier as SpeedTier) ?? "standard",
      tenantPricing ?? undefined
    );

    const supabase = await createServiceClient();

    // Save quote
    const { data: quote, error } = await supabase
      .from("quotes")
      .insert({
        tenant_id: tenantId,
        name,
        email,
        phone: phone ?? null,
        product_type: productType,
        quantity: Number(quantity),
        method: method as PrintMethod,
        locations: (locations as PrintLocation[]) ?? ["front"],
        color_count: colorCount ?? null,
        stitch_count: stitchCount ?? null,
        print_size: printSize ?? "large",
        speed_tier: (speedTier as SpeedTier) ?? "standard",
        notes: notes ?? null,
        file_url: null,
        estimated_low: range.low,
        estimated_high: range.high,
        status: "new",
      })
      .select("id")
      .single();

    if (error) throw error;

    // Send confirmation email to customer
    // Get tenant contact email
    const { data: tenant } = await supabase
      .from("tenants")
      .select("contact_email")
      .eq("id", tenantId)
      .single();

    await sendQuoteConfirmationEmail({
      name,
      email,
      estimatedLow: range.low,
      estimatedHigh: range.high,
      tenantContactEmail: tenant?.contact_email ?? "info@zillions.ca",
    });

    return NextResponse.json({
      quoteId: quote?.id,
      estimatedLow: range.low,
      estimatedHigh: range.high,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
