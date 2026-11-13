import { NextRequest, NextResponse } from "next/server";
import { createClient, createServiceClient } from "@/lib/supabase/server";

/**
 * After Stripe Connect onboarding, Stripe redirects here.
 * We store the Stripe account ID on the tenant.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const accountId = searchParams.get("account");
  const tenantId = searchParams.get("tenant");

  if (!accountId || !tenantId) {
    return NextResponse.redirect(new URL("/decorator/dashboard?stripe=error", request.url));
  }

  // Verify the logged-in user owns this tenant
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) {
    return NextResponse.redirect(new URL("/decorator/login", request.url));
  }

  const serviceClient = await createServiceClient();
  const { data: tenant } = await serviceClient
    .from("tenants")
    .select("id")
    .eq("id", tenantId)
    .eq("owner_user_id", user.id)
    .maybeSingle();

  if (!tenant) {
    return NextResponse.redirect(new URL("/decorator/dashboard?stripe=error", request.url));
  }

  await serviceClient
    .from("tenants")
    .update({ stripe_account_id: accountId })
    .eq("id", tenantId);

  return NextResponse.redirect(
    new URL("/decorator/dashboard?stripe=connected", request.url)
  );
}
