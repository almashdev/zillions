import { forStore } from "@/server/store-meta";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { cad } from "@/features/orders/OrderSummary";
import { OrderView } from "@/features/orders/OrderView";
import { OrderProblems, type CustomerClaim } from "@/features/orders/OrderProblems";
import { checkoutProvider } from "@/server/checkout";
import { call } from "@/server/db";
import { currentCustomer } from "@/server/session";
import { currentTenant } from "@/server/tenant";
import { privateMeta } from "@/lib/pages";
import { bySize } from "@/lib/sizes";
import type { Order } from "@/types/database";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Your order")); }

export default async function AccountOrder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await currentCustomer();
  if (!me) redirect("/account/login?next=/account/orders");
  const order = /^[A-Z]{1,4}-\d{1,12}$/.test(id) ? (await call<Order[]>("customer_orders", me.id, id, (await currentTenant())?.id ?? null))[0] : undefined;
  if (!order) notFound();
  const shipped = order.status === "shipped" || order.status === "delivered";
  const claims = shipped ? await call<CustomerClaim[]>("customer_claims", me.id, order.number) : [];
  const sizes = [...new Set(order.items.flatMap((i) => Object.keys(i.sizes ?? {}).filter((k) => Number(i.sizes[k]) > 0).map((k) => k.toUpperCase())))].sort(bySize);
  return (
    <StorefrontLayout>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <p className="font-body text-sm mb-4"><Link href="/account/orders" className="underline hover:text-brand-red">All your orders</Link></p>
        {order.token && <OrderView order={order} token={order.token} eTransfer={order.status === "new" && checkoutProvider() === "off"} pay={(p) => order.owed_cents > 0 && order.status !== "new" && p.etransfer_sent_at ? <p className="mb-10 font-body" role="status">You told us the e-Transfer was sent. We email your receipt when it arrives.</p> : order.owed_cents > 0 ? <p className="mb-10"><Link data-bm="primary" href={`/order/${order.token}`} className="inline-flex items-center h-12 px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark">{checkoutProvider() === "off" ? "See how to pay" : `Pay ${cad(order.owed_cents)}`}</Link></p> : null} />}
        {shipped && <OrderProblems order={order.number} sizes={sizes.length ? sizes : ["OS"]} claims={claims} canReport={!claims.some((c) => c.status === "open")} />}
      </div>
    </StorefrontLayout>
  );
}
