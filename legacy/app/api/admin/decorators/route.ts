import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceClient } from "@/lib/supabase/server";

export async function POST(request: NextRequest) {
  const cookieStore = await cookies();
  if (cookieStore.get("admin_auth")?.value !== "1") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { businessName, email, password, plan, platformFeePct } = await request.json();

  if (!businessName || !email || !password) {
    return NextResponse.json({ error: "businessName, email, and password are required" }, { status: 400 });
  }

  const supabase = await createServiceClient();

  // Create the auth user via admin API
  const { data: userData, error: userError } = await supabase.auth.admin.createUser({
    email,
    password,
    email_confirm: true, // skip email confirmation for admin-created accounts
    user_metadata: { business_name: businessName },
  });

  if (userError) {
    return NextResponse.json({ error: userError.message }, { status: 500 });
  }

  const slug = businessName
    .toLowerCase()
    .replace(/[^a-z0-9]/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "");

  // Ensure slug uniqueness
  const { data: existing } = await supabase.from("tenants").select("id").eq("slug", slug).maybeSingle();
  const finalSlug = existing ? `${slug}-${Date.now().toString(36)}` : slug;

  const { data: tenant, error: tenantError } = await supabase
    .from("tenants")
    .insert({
      slug: finalSlug,
      name: businessName,
      plan: (plan ?? "free") as "free" | "paid",
      platform_fee_pct: platformFeePct ?? 7,
      is_zillions: false,
      is_active: true,
      owner_user_id: userData.user.id,
      contact_email: email,
      brand_colors: { primary: "#cc0000", secondary: "#0a0a0a" },
      custom_domain: null,
      logo_url: null,
      stripe_account_id: null,
      stripe_customer_id: null,
      stripe_subscription_id: null,
      contact_phone: null,
    })
    .select("id, slug, name")
    .single();

  if (tenantError) {
    // Roll back user creation if tenant creation fails
    await supabase.auth.admin.deleteUser(userData.user.id);
    return NextResponse.json({ error: tenantError.message }, { status: 500 });
  }

  return NextResponse.json({ tenant, userId: userData.user.id });
}
