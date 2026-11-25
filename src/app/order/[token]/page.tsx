import { forStore } from "@/server/store-meta";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { OrderSummary, STATUS_LABEL } from "@/features/orders/OrderSummary";
import { ClearCart } from "@/features/orders/ClearCart";
import { OrderProofs } from "@/features/proofs/OrderProofs";
import { ETransferPay } from "@/features/checkout/ETransferPay";
import { checkoutProvider } from "@/server/checkout";
import { call } from "@/server/db";
import { privateMeta } from "@/lib/pages";
import type { Order } from "@/types/database";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Your order")); }

// The order page a customer reaches from the payment page and from their emails. The address holds a long random token
// made by the database, never the order id, and the page reads through one function that takes only that token.
export default async function OrderPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ pay?: string }> }) {
  const [{ token }, sp] = await Promise.all([params, searchParams]);
  const order = /^[0-9a-f]{48}$/.test(token) ? await call<Order | null>("order_by_token", token) : null;
  if (!order) notFound();
  const paid = order.status !== "new" && order.status !== "cancelled";
  // cards off (or sent here to pay by e-Transfer): the steps instead of "waiting for your payment"
  const eTransfer = order.status === "new" && (sp.pay === "etransfer" || checkoutProvider() === "off");
  return (
    <StorefrontLayout>
      {paid && <ClearCart />}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <p className="label-red mb-2">{STATUS_LABEL[order.status]}</p>
        <h1 className="font-display text-5xl tracking-widest mb-2">Order {order.number}</h1>
        <p className="font-body text-brand-black/70 mb-8" role="status">
          {order.status === "new" ? (eTransfer ? "Your order is saved and waits for your e-Transfer." : "We are waiting for your payment to finish. This page updates when it does.") : paid ? "Thank you. Your receipt is on its way to your email." : "This order was cancelled."}
        </p>
        {eTransfer && <ETransferPay token={token} />}
        <OrderSummary order={order} />
        {paid && <p className="mt-4 font-body text-sm"><a href={`/order/${token}/invoice`} download className="underline hover:text-brand-red">Download your invoice (PDF)</a></p>}
        <OrderProofs token={token} />
        <p className="mt-10 font-body text-sm">
          {order.status === "new" ? <Link href="/cart" className="underline hover:text-brand-red">Return to your cart</Link> : <Link href="/account/login" className="underline hover:text-brand-red">Sign in to see all your orders</Link>}
        </p>
      </div>
    </StorefrontLayout>
  );
}
