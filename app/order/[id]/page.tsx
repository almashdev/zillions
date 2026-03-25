import { StorefrontLayout } from "@/components/layout/StorefrontLayout";
import { createServiceClient } from "@/lib/supabase/server";
import { CurrencyPrice } from "@/components/ui/CurrencyPrice";
import { format } from "date-fns";
import { CheckCircle } from "lucide-react";
import Link from "next/link";

interface OrderPageProps {
  params: { id: string };
}

export default async function OrderPage({ params }: OrderPageProps) {
  const supabase = await createServiceClient();

  // Look up order by ID or by Stripe payment intent ID
  const { data: order } = await supabase
    .from("orders")
    .select("*, order_items(*)")
    .or(`id.eq.${params.id},stripe_payment_intent_id.eq.${params.id}`)
    .single();

  return (
    <StorefrontLayout>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-16 text-center">
        <CheckCircle className="w-16 h-16 text-green-600 mx-auto mb-6" />

        <p className="label-red mb-3">Order Confirmed</p>
        <h1 className="font-display text-6xl tracking-widest mb-4">
          Thank You!
        </h1>

        {order ? (
          <>
            <p className="font-body text-brand-black/60 mb-2">
              Order #{order.id.slice(0, 8).toUpperCase()}
            </p>
            <p className="font-body text-brand-black/60 mb-8">
              A confirmation email has been sent to{" "}
              <span className="font-semibold text-brand-black">{order.customer_email}</span>
            </p>

            <div className="text-left border border-brand-grey-dark p-6 bg-brand-grey mb-8">
              <h2 className="font-subheading text-sm font-semibold uppercase tracking-widest mb-4">
                Order Details
              </h2>
              <div className="grid grid-cols-2 gap-4 font-body text-sm">
                <div>
                  <p className="text-brand-black/40">Status</p>
                  <p className="font-semibold capitalize">{order.status.replace("_", " ")}</p>
                </div>
                <div>
                  <p className="text-brand-black/40">Total</p>
                  <p className="font-semibold"><CurrencyPrice amount={Number(order.total_cad)} /></p>
                </div>
                <div>
                  <p className="text-brand-black/40">Speed</p>
                  <p className="font-semibold capitalize">{order.speed_tier}</p>
                </div>
                <div>
                  <p className="text-brand-black/40">Expected Delivery</p>
                  <p className="font-semibold">
                    {format(new Date(order.expected_delivery_date), "MMMM d, yyyy")}
                  </p>
                </div>
              </div>
            </div>
          </>
        ) : (
          <p className="font-body text-brand-black/60 mb-8">
            Your order has been placed. Check your email for confirmation.
          </p>
        )}

        <Link
          href="/catalog"
          className="inline-flex items-center gap-2 px-8 py-4 bg-brand-black text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red transition-colors"
        >
          Continue Shopping
        </Link>
      </div>
    </StorefrontLayout>
  );
}
