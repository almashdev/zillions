import { forStore } from "@/server/store-meta";
import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { call } from "@/server/db";
import { env } from "@/server/env";
import { settleTestPayment } from "@/server/test-pay";
import { privateMeta } from "@/lib/pages";
import type { Order } from "@/types/database";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Test payment")); }

// The payment page of the test adapter (PAYMENTS_FAKE=1, never in production): it stands in for the hosted payment page
// and settles the order through the same signed webhook path a real payment takes.
export default async function TestPay({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  if (!env.paymentsFake) notFound();
  const order = await call<Order | null>("order_by_token", (await searchParams).token ?? "");
  if (!order) notFound();
  // paid in another tab: the order's page shows it
  if (order.owed_cents <= 0) redirect(`/order/${order.token}`);

  async function settle(form: FormData) {
    "use server";
    const failed = form.get("outcome") === "fail";
    const o = await settleTestPayment(String(form.get("token") ?? ""), failed);
    if (o) redirect(failed ? "/cart" : `/order/${o.token}?paid=1`);
  }

  return (
    <main className="max-w-lg mx-auto px-4 py-16">
      <h1 className="font-display text-4xl tracking-widest mb-2">Test payment</h1>
      <p className="font-body mb-6">Order {order.number}, total {new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(order.owed_cents / 100)}. No card is charged on this page.</p>
      <form action={settle} className="flex gap-3">
        <input type="hidden" name="token" value={order.token ?? ""} />
        <button data-bm="primary" name="outcome" value="pay" className="h-12 px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm">Pay</button>
        <button name="outcome" value="fail" className="h-12 px-6 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-sm">Decline</button>
      </form>
    </main>
  );
}
