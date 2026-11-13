import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe/client";
import { createClient, createServiceClient } from "@/lib/supabase/server";
import { config } from "@/lib/config";

/**
 * Create a Stripe Checkout session for the $100/month paid plan.
 * On success, Stripe webhooks update tenant.plan to 'paid'.
 */
export async function GET(request: NextRequest) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return NextResponse.redirect("/decorator/login");

  const serviceClient = await createServiceClient();
  const { data: tenant } = await serviceClient
    .from("tenants")
    .select("id, stripe_customer_id")
    .eq("owner_user_id", user.id)
    .single();

  if (!tenant) return NextResponse.redirect("/decorator/signup");

  const stripe = getStripe();

  const session = await stripe.checkout.sessions.create({
    mode: "subscription",
    payment_method_types: ["card"],
    customer: tenant.stripe_customer_id ?? undefined,
    customer_email: tenant.stripe_customer_id ? undefined : user.email,
    line_items: [
      {
        price: config.stripe.paidPlanPriceId || "price_placeholder",
        quantity: 1,
      },
    ],
    metadata: { tenant_id: tenant.id },
    success_url: `${config.app.url}/decorator/dashboard?plan=upgraded`,
    cancel_url: `${config.app.url}/decorator/dashboard`,
  });

  return NextResponse.redirect(session.url ?? "/decorator/dashboard");
}
