import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createServiceClient } from "@/lib/supabase/server";
import { sendDecoratorApprovedEmail } from "@/lib/email/sendOrderConfirmation";

export async function POST(
  _request: NextRequest,
  { params }: { params: { id: string } }
) {
  const cookieStore = await cookies();
  if (cookieStore.get("admin_auth")?.value !== "1") {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const serviceClient = await createServiceClient();

  // Fetch the application
  const { data: application, error: fetchError } = await serviceClient
    .from("decorator_applications")
    .update({ status: "approved" })
    .eq("id", params.id)
    .select("business_name, email")
    .single();

  if (fetchError || !application) {
    return NextResponse.json({ error: "Application not found" }, { status: 404 });
  }

  // Generate a temporary password and create the auth user
  const tempPassword = Math.random().toString(36).slice(2, 10) + Math.random().toString(36).slice(2, 10);

  const { data: userData, error: userError } = await serviceClient.auth.admin.createUser({
    email: application.email,
    password: tempPassword,
    email_confirm: true,
    user_metadata: { business_name: application.business_name },
  });

  if (userError) {
    // User may already exist (applied twice) — try to look them up
    if (!userError.message.toLowerCase().includes("already")) {
      return NextResponse.json({ error: userError.message }, { status: 500 });
    }
  }

  const userId = userData?.user?.id;

  if (userId) {
    // Create the tenant
    const slug = application.business_name
      .toLowerCase()
      .replace(/[^a-z0-9]/g, "-")
      .replace(/-+/g, "-")
      .replace(/^-|-$/g, "");

    const { data: slugTaken } = await serviceClient
      .from("tenants")
      .select("id")
      .eq("slug", slug)
      .maybeSingle();

    const finalSlug = slugTaken ? `${slug}-${Date.now().toString(36)}` : slug;

    const { error: tenantError } = await serviceClient.from("tenants").insert({
      slug: finalSlug,
      name: application.business_name,
      plan: "free" as const,
      platform_fee_pct: 7,
      is_zillions: false,
      is_active: true,
      owner_user_id: userId,
      contact_email: application.email,
      brand_colors: { primary: "#cc0000", secondary: "#0a0a0a" },
      custom_domain: null,
      logo_url: null,
      stripe_account_id: null,
      stripe_customer_id: null,
      stripe_subscription_id: null,
      contact_phone: null,
    });

    if (tenantError) {
      await serviceClient.auth.admin.deleteUser(userId);
      return NextResponse.json({ error: tenantError.message }, { status: 500 });
    }

    // Send password reset so decorator sets their own password
    await serviceClient.auth.admin.generateLink({
      type: "recovery",
      email: application.email,
      options: { redirectTo: "https://zillions.ca/auth/callback" },
    });
  }

  await sendDecoratorApprovedEmail({
    businessName: application.business_name,
    email: application.email,
  });

  return NextResponse.json({ ok: true });
}
