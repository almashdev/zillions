import { forStore } from "@/server/store-meta";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { signTestWebhook, readWebhook } from "@almash/kit/payments";
import { call } from "@/server/db";
import { env } from "@/server/env";
import { applyStripeEvent } from "@/server/stripe-events";
import { privateMeta } from "@/lib/pages";
import type { Order } from "@/types/database";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Test payment")); }

// The payment page of the test adapter (PAYMENTS_FAKE=1, never in production): it stands in for the hosted payment page
// and settles the order through the same signed webhook path a real payment takes.
export default async function TestPay({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  if (!env.paymentsFake) notFound();
  const order = await call<Order | null>("order_by_token", (await searchParams).token ?? "");
  if (!order) notFound();

  async function settle(form: FormData) {
    "use server";
    if (!env.paymentsFake) return;
    const o = await call<Order | null>("order_by_token", String(form.get("token") ?? ""));
    if (!o) return;
    const failed = form.get("outcome") === "fail";
    const raw = JSON.stringify(failed
      ? { id: `evt_fake_fail_${Date.now()}`, type: "payment_intent.payment_failed", data: { object: { id: `pi_fake_${o.id}`, metadata: { order_id: o.id }, last_payment_error: { message: "The test card was declined." } } } }
      : { id: `evt_fake_${o.id}`, type: "checkout.session.completed", data: { object: { id: `cs_fake_${o.id}`, client_reference_id: o.id, payment_status: "paid", payment_intent: `pi_fake_${o.id}`, amount_total: o.total_cents } } });
    const secret = env.stripeWebhookSecret ?? "whsec_local_test";
    const v = readWebhook({ secretKey: "", webhookSecret: secret }, raw, signTestWebhook(secret, raw));
    if (v.ok) await applyStripeEvent(v.event);
    redirect(failed ? "/cart" : `/order/${o.token}?paid=1`);
  }

  return (
    <main className="max-w-lg mx-auto px-4 py-16">
      <h1 className="font-display text-4xl tracking-widest mb-2">Test payment</h1>
      <p className="font-body mb-6">Order {order.number}, total {new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(order.total_cents / 100)}. No card is charged on this page.</p>
      <form action={settle} className="flex gap-3">
        <input type="hidden" name="token" value={order.token ?? ""} />
        <button data-bm="primary" name="outcome" value="pay" className="h-12 px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm">Pay</button>
        <button name="outcome" value="fail" className="h-12 px-6 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-sm">Decline</button>
      </form>
    </main>
  );
}
