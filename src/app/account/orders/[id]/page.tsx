import { forStore } from "@/server/store-meta";
import type { Metadata } from "next";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { OrderSummary, STATUS_LABEL } from "@/features/orders/OrderSummary";
import { OrderProofs } from "@/features/proofs/OrderProofs";
import { OrderProblems, type CustomerClaim } from "@/features/orders/OrderProblems";
import { call } from "@/server/db";
import { currentCustomer } from "@/server/session";
import { privateMeta } from "@/lib/pages";
import type { Order } from "@/types/database";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Your order")); }

export default async function AccountOrder({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await currentCustomer();
  if (!me) redirect("/account/login?next=/account/orders");
  const order = /^[A-Z]{1,4}-\d{1,12}$/.test(id) ? (await call<Order[]>("customer_orders", me.id, id))[0] : undefined;
  if (!order) notFound();
  const shipped = order.status === "shipped" || order.status === "delivered";
  const claims = shipped ? await call<CustomerClaim[]>("customer_claims", me.id, order.number) : [];
  const sizes = [...new Set(order.items.flatMap((i) => Object.keys(i.sizes ?? {}).filter((k) => Number(i.sizes[k]) > 0).map((k) => k.toUpperCase())))];
  return (
    <StorefrontLayout>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <p className="font-body text-sm mb-4"><Link href="/account/orders" className="underline hover:text-brand-red">All your orders</Link></p>
        <p className="label-red mb-2">{STATUS_LABEL[order.status]}</p>
        <h1 className="font-display text-5xl tracking-widest mb-8">Order {order.number}</h1>
        <OrderSummary order={order} />
        {order.token && order.status !== "cancelled" && <p className="mt-4 font-body text-sm"><a href={`/order/${order.token}/invoice`} download data-guide="account-invoice" className="underline hover:text-brand-red">Download your invoice (PDF)</a></p>}
        {order.token && <OrderProofs token={order.token} />}
        {shipped && <OrderProblems order={order.number} sizes={sizes.length ? sizes : ["OS"]} claims={claims} canReport={!claims.some((c) => c.status === "open")} />}
      </div>
    </StorefrontLayout>
  );
}
