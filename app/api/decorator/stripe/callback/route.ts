import { NextRequest, NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase/server";

/**
 * After Stripe Connect onboarding, Stripe redirects here.
 * We store the Stripe account ID on the tenant.
 */
export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const accountId = searchParams.get("account");
  const tenantId = searchParams.get("tenant");

  if (!accountId || !tenantId) {
    return NextResponse.redirect("/decorator/dashboard?stripe=error");
  }

  const supabase = await createServiceClient();

  await supabase
    .from("tenants")
    .update({ stripe_account_id: accountId })
    .eq("id", tenantId);

  return NextResponse.redirect(
    new URL("/decorator/dashboard?stripe=connected", request.url)
  );
}
