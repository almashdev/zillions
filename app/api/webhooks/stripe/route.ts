import { NextRequest, NextResponse } from "next/server";
import { getStripe } from "@/lib/stripe/client";
import { createServiceClient } from "@/lib/supabase/server";
import {
  sendOrderConfirmationEmail,
  sendOrderRefundedEmail,
  sendPaymentFailedEmail,
  sendNewStorefrontOrderEmail,
  sendSubscriptionUpgradedEmail,
  sendSubscriptionCancelledEmail,
} from "@/lib/email/sendOrderConfirmation";
import type Stripe from "stripe";

export async function POST(request: NextRequest) {
  const body = await request.text();
  const signature = request.headers.get("stripe-signature");
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET;

  if (!signature || !webhookSecret) {
    return NextResponse.json({ error: "Missing signature or secret" }, { status: 400 });
  }

  let event: Stripe.Event;

  try {
    const stripe = getStripe();
    event = stripe.webhooks.constructEvent(body, signature, webhookSecret);
  } catch (err) {
    const message = err instanceof Error ? err.message : "Webhook verification failed";
    console.error("[stripe-webhook] Verification failed:", message);
    return NextResponse.json({ error: message }, { status: 400 });
  }

  const supabase = await createServiceClient();

  switch (event.type) {
    case "payment_intent.succeeded": {
      const pi = event.data.object as Stripe.PaymentIntent;
      await handlePaymentSucceeded(supabase, pi);
      break;
    }

    case "payment_intent.payment_failed": {
      const pi = event.data.object as Stripe.PaymentIntent;
      await supabase
        .from("orders")
        .update({ status: "cancelled" })
        .eq("stripe_payment_intent_id", pi.id);
      const customerEmail = pi.metadata?.customer_email;
      const customerName = pi.metadata?.customer_name;
      const tenantId = pi.metadata?.tenant_id;
      if (customerEmail && tenantId) {
        const { data: failTenant } = await supabase
          .from("tenants")
          .select("name")
          .eq("id", tenantId)
          .maybeSingle();
        await sendPaymentFailedEmail({
          customerEmail,
          customerName: customerName ?? customerEmail,
          storeName: failTenant?.name ?? "Zillions",
        });
      }
      break;
    }

    case "charge.refunded": {
      const charge = event.data.object as Stripe.Charge;
      if (charge.payment_intent) {
        const { data: refundedOrder } = await supabase
          .from("orders")
          .update({ status: "refunded" })
          .eq("stripe_payment_intent_id", charge.payment_intent as string)
          .select("id, customer_email, customer_name, tenant_id")
          .maybeSingle();
        if (refundedOrder) {
          const { data: refundTenant } = await supabase
            .from("tenants")
            .select("name")
            .eq("id", refundedOrder.tenant_id)
            .maybeSingle();
          await sendOrderRefundedEmail({
            orderId: refundedOrder.id,
            customerEmail: refundedOrder.customer_email,
            customerName: refundedOrder.customer_name ?? refundedOrder.customer_email,
            storeName: refundTenant?.name ?? "Zillions",
          });
        }
      }
      break;
    }

    case "customer.subscription.updated": {
      const sub = event.data.object as Stripe.Subscription;
      await handleSubscriptionUpdated(supabase, sub);
      break;
    }

    case "customer.subscription.deleted": {
      const sub = event.data.object as Stripe.Subscription;
      const { data: cancelledTenant } = await supabase
        .from("tenants")
        .update({ plan: "free", platform_fee_pct: 7, stripe_subscription_id: null })
        .eq("stripe_subscription_id", sub.id)
        .select("name, contact_email")
        .maybeSingle();
      if (cancelledTenant?.contact_email) {
        await sendSubscriptionCancelledEmail({
          email: cancelledTenant.contact_email,
          businessName: cancelledTenant.name,
        });
      }
      break;
    }

    default:
      break;
  }

  return NextResponse.json({ received: true });
}

async function handlePaymentSucceeded(
  supabase: Awaited<ReturnType<typeof createServiceClient>>,
  pi: Stripe.PaymentIntent
) {
  const tenantId = pi.metadata?.tenant_id;
  const customerEmail = pi.metadata?.customer_email;
  const customerName = pi.metadata?.customer_name;

  if (!tenantId || !customerEmail) return;

  // Update order status to confirmed
  const { data: order } = await supabase
    .from("orders")
    .update({ status: "confirmed" })
    .eq("stripe_payment_intent_id", pi.id)
    .select("*")
    .single();

  if (order) {
    // Email to customer
    try {
      await sendOrderConfirmationEmail({
        orderId: order.id,
        customerEmail,
        customerName: customerName ?? customerEmail,
        orderTotal: Number(order.total_cad),
        expectedDeliveryDate: order.expected_delivery_date,
        tenantId,
      });
    } catch (err) {
      console.error("[stripe-webhook] Failed to send customer confirmation email:", err);
    }

    // Email to decorator (if not Zillions itself)
    try {
      const { data: tenant } = await supabase
        .from("tenants")
        .select("name, contact_email, is_zillions")
        .eq("id", tenantId)
        .maybeSingle();
      if (tenant && !tenant.is_zillions && tenant.contact_email) {
        await sendNewStorefrontOrderEmail({
          decoratorEmail: tenant.contact_email,
          decoratorBusinessName: tenant.name,
          orderId: order.id,
          customerEmail,
          customerName: customerName ?? customerEmail,
          orderTotal: Number(order.total_cad),
        });
      }
    } catch (err) {
      console.error("[stripe-webhook] Failed to send decorator order notification:", err);
    }
  }
}

async function handleSubscriptionUpdated(
  supabase: Awaited<ReturnType<typeof createServiceClient>>,
  sub: Stripe.Subscription
) {
  const status = sub.status;
  const plan = status === "active" ? "paid" : "free";
  const platformFee = plan === "paid" ? 3 : 7;

  const { data: tenant } = await supabase
    .from("tenants")
    .update({
      plan,
      platform_fee_pct: platformFee,
      stripe_subscription_id: plan === "paid" ? sub.id : null,
    })
    .eq("stripe_subscription_id", sub.id)
    .select("name, contact_email")
    .maybeSingle();

  if (plan === "paid" && tenant?.contact_email) {
    await sendSubscriptionUpgradedEmail({
      email: tenant.contact_email,
      businessName: tenant.name,
    });
  }
}
