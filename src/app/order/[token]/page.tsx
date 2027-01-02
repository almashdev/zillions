import { forStore } from "@/server/store-meta";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { OrderView } from "@/features/orders/OrderView";
import { ClearCart } from "@/features/orders/ClearCart";
import { ETransferPay } from "@/features/checkout/ETransferPay";
import { AirwallexCard } from "@/features/checkout/AirwallexCard";
import { airwallexOnly, orderIntent } from "@/server/airwallex";
import { cardFormTrouble, settleOrderPayment } from "@/server/pay-actions";
import { checkoutProvider } from "@/server/checkout";
import { call } from "@/server/db";
import { currentCustomer } from "@/server/session";
import { viewKey } from "@/server/view-as";
import { giftShop } from "@/server/gift-cards";
import { GiftCode } from "@/features/gifts/GiftCode";
import { privateMeta } from "@/lib/pages";
import type { Order } from "@/types/database";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Your order")); }

// The order page a customer reaches from the payment page and from their emails. The address holds a long random token
// made by the database, never the order id, and the page reads through one function that takes only that token.
export default async function OrderPage({ params, searchParams }: { params: Promise<{ token: string }>; searchParams: Promise<{ pay?: string }> }) {
  const [{ token }, sp, gifts] = await Promise.all([params, searchParams, giftShop()]);
  let order = /^[0-9a-f]{48}$/.test(token) ? await call<Order | null>("order_by_token", token) : null;
  if (!order) notFound();
  const me = await currentCustomer();
  // cards off (or sent here to pay by e-Transfer): the steps instead of a card form
  const provider = checkoutProvider();
  // Airwallex on: the order's one Airwallex payment and its card window (made once per order and amount owed)
  const h = order.owed_cents > 0 && sp.pay !== "etransfer" && provider === "airwallex" ? airwallexOnly() : null;
  const looking = h !== null && await viewKey() !== null;   // an Admin's view: the card window is not opened
  const card = h ? await orderIntent(h, order).catch(() => null) : null;
  // the card went through while nobody was looking (the browser was closed): orderIntent just settled it
  if (card?.status === "succeeded") order = await call<Order | null>("order_by_token", token) ?? order;
  const first = order.status === "new", unpaid = order.owed_cents > 0, inHand = card?.status === "succeeded" || card?.status === "processing";
  const eTransfer = unpaid && !card?.clientSecret && !inHand && !looking && (sp.pay === "etransfer" || provider !== "fake");
  return (
    <StorefrontLayout>
      {(!first || eTransfer) && <ClearCart token={token} />}
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <OrderView order={order} token={token} eTransfer={eTransfer} pay={(p) => <>{eTransfer ? <ETransferPay token={token} sentAt={p.etransfer_sent_at} canCancel={first && !p.from_quote} balance={!first} />
          : unpaid && !inHand && card?.clientSecret ? <AirwallexCard checkoutToken={card.clientSecret} token={token} total={new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(card.amountCents / 100)} settle={settleOrderPayment} trouble={cardFormTrouble} />
          : unpaid && inHand ? <p className="mb-8 font-body">Your card payment is being checked. This page updates when it is done.</p>
          : looking ? <p className="mb-8 font-body">The card form shows here. It does not open while you view this account.</p>
          : unpaid ? <p className="mb-8"><Link href={`/checkout/test-pay?token=${token}`} className="underline hover:text-brand-red font-body">Finish the payment</Link></p> : null}
          {unpaid && !inHand && gifts && <section className="mb-10 border border-brand-grey-dark p-4 sm:p-6 font-body" aria-labelledby="gift-h"><h2 id="gift-h" className="font-display text-2xl tracking-widest mb-3">Pay with a gift card</h2><GiftCode token={token} /></section>}</>} />
        <p className="mt-10 font-body text-sm flex flex-wrap gap-x-6 gap-y-2">
          <Link href={me ? "/account/orders" : "/account/login"} className="py-2 underline hover:text-brand-red">{me ? "All your orders" : "Sign in to see all your orders"}</Link>
          <Link href="/contact" className="py-2 underline hover:text-brand-red">Ask us about this order</Link>
        </p>
      </div>
    </StorefrontLayout>
  );
}
