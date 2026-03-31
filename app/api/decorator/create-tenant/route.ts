import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  try {
    const { businessName, email, slug, userId } = await request.json();

    if (!businessName || !email || !slug || !userId) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const supabase = await createServiceClient();

    // Idempotent: if tenant already exists for this user, return it
    const { data: existingTenant } = await supabase
      .from("tenants")
      .select("id, slug")
      .eq("owner_user_id", userId)
      .maybeSingle();

    if (existingTenant) {
      return NextResponse.json({ tenantId: existingTenant.id, slug: existingTenant.slug });
    }

    // Check slug uniqueness
    const { data: slugTaken } = await supabase
      .from("tenants")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();

    const finalSlug = slugTaken ? `${slug}-${Date.now().toString(36)}` : slug;

    const { data: tenant, error } = await supabase
      .from("tenants")
      .insert({
        slug: finalSlug,
        name: businessName,
        plan: "free" as const,
        platform_fee_pct: 7,
        is_zillions: false,
        is_active: true,
        owner_user_id: userId,
        contact_email: email,
        brand_colors: { primary: "#cc0000", secondary: "#0a0a0a" },
        custom_domain: null,
        logo_url: null,
        stripe_account_id: null,
        stripe_customer_id: null,
        stripe_subscription_id: null,
        contact_phone: null,
      })
      .select("id, slug")
      .single();

    if (error) throw error;

    return NextResponse.json({ tenantId: tenant?.id, slug: tenant?.slug });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
