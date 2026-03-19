import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe/client";
import { getTenantFromHeaders } from "@/lib/tenant";
import { toCents } from "@/lib/utils";
import type { CartItem } from "@/lib/cart/cartStore";

interface CreatePaymentIntentRequest {
  items: CartItem[];
  customerEmail: string;
  customerName: string;
}

export async function POST(request: NextRequest) {
  try {
    const body: CreatePaymentIntentRequest = await request.json();
    const { items, customerEmail, customerName } = body;

    if (!items?.length || !customerEmail) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const tenant = await getTenantFromHeaders();

    const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
    const shipping = subtotal >= 500 ? 0 : 25;
    const total = subtotal + shipping;
    const totalCents = toCents(total);

    const stripe = getStripe();

    // Platform fee (only deducted if decorator has Stripe account connected)
    const applicationFeeAmount =
      tenant.stripe_account_id && !tenant.is_zillions
        ? Math.round(totalCents * (tenant.platform_fee_pct / 100))
        : 0;

    const paymentIntentParams: Parameters<typeof stripe.paymentIntents.create>[0] = {
      amount: totalCents,
      currency: "cad",
      automatic_payment_methods: { enabled: true },
      metadata: {
        tenant_id: tenant.id,
        tenant_slug: tenant.slug,
        customer_email: customerEmail,
        customer_name: customerName,
        item_count: String(items.length),
        subtotal_cad: String(subtotal),
        shipping_cad: String(shipping),
      },
      receipt_email: customerEmail,
    };

    // Route to decorator's Stripe account if they have one connected
    if (tenant.stripe_account_id && !tenant.is_zillions) {
      paymentIntentParams.on_behalf_of = tenant.stripe_account_id;
      paymentIntentParams.transfer_data = {
        destination: tenant.stripe_account_id,
      };
      if (applicationFeeAmount > 0) {
        paymentIntentParams.application_fee_amount = applicationFeeAmount;
      }
    }

    const paymentIntent = await stripe.paymentIntents.create(paymentIntentParams);

    return NextResponse.json({
      clientSecret: paymentIntent.client_secret,
      paymentIntentId: paymentIntent.id,
      total,
      subtotal,
      shipping,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : "Unknown error";
    console.error("[create-payment-intent]", message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
