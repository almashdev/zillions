"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { loadStripe } from "@stripe/stripe-js";
import {
  Elements,
  PaymentElement,
  useStripe,
  useElements,
} from "@stripe/react-stripe-js";
import { useCartStore } from "@/lib/cart/cartStore";
import { StorefrontLayout } from "@/components/layout/StorefrontLayout";
import { useCurrency } from "@/lib/currency/context";
import { getShippingStatus } from "@/lib/pricing/engine";
import toast from "react-hot-toast";

const stripePromise = loadStripe(
  process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY ?? ""
);

interface CustomerForm {
  name: string;
  email: string;
  phone: string;
  addressLine1: string;
  addressLine2: string;
  city: string;
  province: string;
  postalCode: string;
}

function CheckoutForm({
  clientSecret,
  customerForm,
  onSuccess,
}: {
  clientSecret: string;
  customerForm: CustomerForm;
  onSuccess: (paymentIntentId: string) => void;
}) {
  const stripe = useStripe();
  const elements = useElements();
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!stripe || !elements) return;

    setSubmitting(true);
    try {
      const { error, paymentIntent } = await stripe.confirmPayment({
        elements,
        confirmParams: {
          payment_method_data: {
            billing_details: {
              name: customerForm.name,
              email: customerForm.email,
              phone: customerForm.phone,
              address: {
                line1: customerForm.addressLine1,
                line2: customerForm.addressLine2,
                city: customerForm.city,
                state: customerForm.province,
                postal_code: customerForm.postalCode,
                country: "CA",
              },
            },
          },
          return_url: `${window.location.origin}/order/success`,
        },
        redirect: "if_required",
      });

      if (error) {
        toast.error(error.message ?? "Payment failed");
      } else if (paymentIntent?.status === "succeeded") {
        onSuccess(paymentIntent.id);
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit}>
      <PaymentElement />
      <button
        type="submit"
        disabled={submitting || !stripe}
        className="mt-6 w-full py-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {submitting ? "Processing..." : "Place Order"}
      </button>
    </form>
  );
}

export default function CheckoutPage() {
  const router = useRouter();
  const { items, subtotal, clearCart } = useCartStore();
  const sub = subtotal();
  const { isFreeShipping } = getShippingStatus(sub);
  const shipping = isFreeShipping ? 0 : 25;
  const total = sub + shipping;

  const { formatPrice } = useCurrency();
  const [clientSecret, setClientSecret] = useState<string | null>(null);
  const [creatingIntent, setCreatingIntent] = useState(false);
  const [form, setForm] = useState<CustomerForm>({
    name: "",
    email: "",
    phone: "",
    addressLine1: "",
    addressLine2: "",
    city: "",
    province: "ON",
    postalCode: "",
  });

  const handleFieldChange = (field: keyof CustomerForm, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleCreatePaymentIntent = async () => {
    if (!form.name || !form.email || !form.addressLine1) {
      toast.error("Please fill in all required fields.");
      return;
    }

    setCreatingIntent(true);
    try {
      const res = await fetch("/api/checkout/create-payment-intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          items,
          customerEmail: form.email,
          customerName: form.name,
          customerPhone: form.phone,
          shippingAddress: {
            line1: form.addressLine1,
            line2: form.addressLine2 || undefined,
            city: form.city,
            province: form.province,
            postal_code: form.postalCode,
            country: "CA",
          },
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error);
      setClientSecret(data.clientSecret);
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to initialize payment");
    } finally {
      setCreatingIntent(false);
    }
  };

  const handlePaymentSuccess = async (paymentIntentId: string) => {
    clearCart();
    router.push(`/order/${paymentIntentId}`);
  };

  if (items.length === 0) {
    router.push("/cart");
    return null;
  }

  return (
    <StorefrontLayout>
      <div className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="mb-8">
          <p className="label-red mb-2">Final Step</p>
          <h1 className="font-display text-5xl tracking-widest">Checkout</h1>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-10">
          {/* Left: customer form */}
          <div>
            {/* Sign-in prompt */}
            <div className="mb-6 p-4 border border-brand-grey-dark bg-brand-grey flex items-center justify-between gap-4">
              <p className="font-body text-sm text-brand-black/70">
                Have an account? Sign in to autofill your details.
              </p>
              <a
                href="/account/login?redirect=/checkout"
                className="flex-shrink-0 px-4 py-2 border border-brand-black font-subheading text-xs font-semibold uppercase tracking-widest hover:border-brand-red hover:text-brand-red transition-colors"
              >
                Sign In
              </a>
            </div>

            <h2 className="font-subheading text-sm font-semibold uppercase tracking-widest mb-5">
              Your Information
            </h2>

            <div className="flex flex-col gap-4">
              {[
                { label: "Full Name *", field: "name", type: "text", placeholder: "Jane Smith" },
                { label: "Email *", field: "email", type: "email", placeholder: "jane@brand.com" },
                { label: "Phone", field: "phone", type: "tel", placeholder: "+1 (416) 555-0000" },
                { label: "Address Line 1 *", field: "addressLine1", type: "text", placeholder: "123 Queen St W" },
                { label: "Address Line 2", field: "addressLine2", type: "text", placeholder: "Suite 200" },
                { label: "City *", field: "city", type: "text", placeholder: "Toronto" },
                { label: "Province", field: "province", type: "text", placeholder: "ON" },
                { label: "Postal Code *", field: "postalCode", type: "text", placeholder: "M5V 0A1" },
              ].map((f) => (
                <div key={f.field}>
                  <label className="block font-subheading text-xs font-semibold uppercase tracking-widest text-brand-black/40 mb-1.5">
                    {f.label}
                  </label>
                  <input
                    type={f.type}
                    placeholder={f.placeholder}
                    value={form[f.field as keyof CustomerForm]}
                    onChange={(e) => handleFieldChange(f.field as keyof CustomerForm, e.target.value)}
                    className="w-full h-11 px-3 border border-brand-grey-dark font-body text-sm focus:outline-none focus:border-brand-black"
                  />
                </div>
              ))}

              {!clientSecret && (
                <button
                  onClick={handleCreatePaymentIntent}
                  disabled={creatingIntent}
                  className="mt-2 w-full py-4 bg-brand-black text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red transition-colors disabled:opacity-50"
                >
                  {creatingIntent ? "Loading..." : "Continue to Payment"}
                </button>
              )}
            </div>

            {/* Stripe payment form */}
            {clientSecret && (
              <div className="mt-8">
                <h2 className="font-subheading text-sm font-semibold uppercase tracking-widest mb-5">
                  Payment
                </h2>
                <Elements
                  stripe={stripePromise}
                  options={{ clientSecret, appearance: { theme: "flat" } }}
                >
                  <CheckoutForm
                    clientSecret={clientSecret}
                    customerForm={form}
                    onSuccess={handlePaymentSuccess}
                  />
                </Elements>
              </div>
            )}
          </div>

          {/* Right: order summary */}
          <div>
            <div className="border border-brand-grey-dark p-6 bg-brand-grey sticky top-24">
              <h2 className="font-subheading text-sm font-semibold uppercase tracking-widest mb-4">
                Order Summary
              </h2>
              <div className="flex flex-col gap-3">
                {items.map((item) => (
                  <div key={item.id} className="flex justify-between text-sm font-body">
                    <span className="text-brand-black/70">
                      {item.productName} × {item.quantity}
                    </span>
                    <span className="font-semibold">{formatPrice(item.lineTotal)}</span>
                  </div>
                ))}
              </div>
              <div className="mt-4 pt-4 border-t border-brand-grey-dark space-y-2 text-sm font-body">
                <div className="flex justify-between">
                  <span className="text-brand-black/60">Subtotal</span>
                  <span className="font-semibold">{formatPrice(sub)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-brand-black/60">Shipping</span>
                  <span className={isFreeShipping ? "text-green-700 font-semibold" : "font-semibold"}>
                    {isFreeShipping ? "Free" : formatPrice(shipping)}
                  </span>
                </div>
                <div className="flex justify-between pt-2 border-t border-brand-grey-dark">
                  <span className="font-subheading font-semibold uppercase tracking-wide text-xs">
                    Total
                  </span>
                  <span className="font-subheading font-semibold text-lg">
                    {formatPrice(total)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </StorefrontLayout>
  );
}
