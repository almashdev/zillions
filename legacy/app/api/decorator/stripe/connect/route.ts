import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe/client";
import { createClient } from "@/lib/supabase/server";
import { config } from "@/lib/config";

/**
 * Generates a Stripe Connect OAuth URL to onboard a decorator.
 * Redirects them to Stripe where they set up their payout account.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();

  if (!user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const stripe = getStripe();

  const { data: tenant } = await supabase
    .from("tenants")
    .select("id, slug")
    .eq("owner_user_id", user.id)
    .single();

  if (!tenant) {
    return NextResponse.json({ error: "No tenant found" }, { status: 404 });
  }

  // Create a Stripe Connect account link for standard onboarding
  const account = await stripe.accounts.create({
    type: "standard",
    metadata: { tenant_id: tenant.id, tenant_slug: tenant.slug },
  });

  const accountLink = await stripe.accountLinks.create({
    account: account.id,
    refresh_url: `${config.app.url}/decorator/dashboard?stripe=refresh`,
    return_url: `${config.app.url}/api/decorator/stripe/callback?account=${account.id}&tenant=${tenant.id}`,
    type: "account_onboarding",
  });

  return NextResponse.redirect(accountLink.url);
}
