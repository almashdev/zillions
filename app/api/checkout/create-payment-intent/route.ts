import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe/client";
import { getTenantFromHeaders } from "@/lib/tenant";
import { createServiceClient } from "@/lib/supabase/server";
import { toCents } from "@/lib/utils";
import { getExpectedDeliveryRange } from "@/lib/pricing/engine";
import type { CartItem } from "@/lib/cart/cartStore";

interface ShippingAddress {
  line1: string;
  line2?: string;
  city: string;
  province: string;
  postal_code: string;
  country: string;
}

interface CreatePaymentIntentRequest {
  items: CartItem[];
  customerEmail: string;
  customerName: string;
  customerPhone?: string;
  shippingAddress?: ShippingAddress;
}

export async function POST(request: NextRequest) {
  try {
    const body: CreatePaymentIntentRequest = await request.json();
    const { items, customerEmail, customerName, customerPhone, shippingAddress } = body;

    if (!items?.length || !customerEmail) {
      return NextResponse.json({ error: "Missing required fields" }, { status: 400 });
    }

    const tenant = await getTenantFromHeaders();

    const subtotal = items.reduce((sum, item) => sum + item.lineTotal, 0);
    const shipping = subtotal >= 500 ? 0 : 25;
    const total = subtotal + shipping;
    const totalCents = toCents(total);

    const stripe = getStripe();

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

    if (tenant.stripe_account_id && !tenant.is_zillions) {
      paymentIntentParams.on_behalf_of = tenant.stripe_account_id;
      paymentIntentParams.transfer_data = { destination: tenant.stripe_account_id };
      if (applicationFeeAmount > 0) {
        paymentIntentParams.application_fee_amount = applicationFeeAmount;
      }
    }

    const paymentIntent = await stripe.paymentIntents.create(paymentIntentParams);

    // ── Create pending order in DB ────────────────────────────────────────
    try {
      const supabase = await createServiceClient();

      // Determine speed tier and expected delivery from first item (all items share same speed)
      const speedTier = items[0]?.speedTier ?? "economy";
      const [minDays, maxDays] = getExpectedDeliveryRange(speedTier);
      const deliveryDays = Math.round((minDays + maxDays) / 2);
      const expectedDelivery = new Date();
      expectedDelivery.setDate(expectedDelivery.getDate() + deliveryDays);

      const setupFeesTotal = items.reduce((sum, it) => sum + it.setupFees, 0);

      const { data: order, error: orderError } = await supabase
        .from("orders")
        .insert({
          tenant_id: tenant.id,
          customer_id: null,
          customer_email: customerEmail,
          customer_name: customerName,
          customer_phone: customerPhone ?? null,
          shipping_address: shippingAddress ?? { line1: "", city: "", province: "ON", postal_code: "", country: "CA" },
          stripe_payment_intent_id: paymentIntent.id,
          status: "pending" as const,
          subtotal_cad: subtotal,
          setup_fees_cad: setupFeesTotal,
          shipping_cad: shipping,
          total_cad: total,
          speed_tier: speedTier as import("@/types/database").SpeedTier,
          expected_delivery_date: expectedDelivery.toISOString().split("T")[0],
          notes: null,
        })
        .select("id")
        .single();

      if (!orderError && order) {
        const orderItems = items.map((item) => ({
          order_id: order.id,
          product_id: item.productId,
          sanmar_style: item.sanmarStyle ?? null,
          product_name: item.productName,
          color: item.color,
          size: Object.entries(item.sizeBreakdown ?? {}).filter(([,q]) => q > 0).map(([s,q]) => `${s}:${q}`).join(", "),
          quantity: item.quantity,
          print_method: item.printMethod,
          locations: item.locations,
          specs: item.specs,
          garment_unit_price: item.garmentUnitPrice,
          decoration_price_per_piece: item.decorationPricePerPiece,
          setup_fees: item.setupFees,
          unit_price: item.unitPrice,
          line_total: item.lineTotal,
          design_file_url: item.designFileUrl ?? null,
          canvas_render_url: item.canvasRenderUrl ?? null,
        }));

        await supabase.from("order_items").insert(orderItems);
      } else if (orderError) {
        console.error("[create-payment-intent] order insert error:", orderError.message);
      }
    } catch (dbErr) {
      // Don't fail the payment intent if DB write fails - log and continue
      console.error("[create-payment-intent] DB error:", dbErr);
    }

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
