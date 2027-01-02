import { cad, OrderSummary, orderLabel } from "./OrderSummary";
import { OrderTimeline } from "./OrderTimeline";
import { ArtworkList } from "./ArtworkList";
import { LiveOrder } from "./LiveOrder";
import { OrderChange } from "./OrderChange";
import { OrderAgain } from "./OrderAgain";
import { OrderProofs } from "@/features/proofs/OrderProofs";
import { orderLine, type Progress } from "@/lib/order-steps";
import { call } from "@/server/db";
import { customerChangeView } from "@/server/order-change";
import { siteData } from "@/server/settings";
import type { Order } from "@/types/database";
import Link from "next/link";

/** The order a buyer follows, the same on the emailed link and in the account: what is true now, the way to pay while it is
 *  unpaid, the timeline, the artwork we need, the proofs, then the items. */
export async function OrderView({ order, token, eTransfer = false, pay }: { order: Order; token: string; eTransfer?: boolean; pay?: (p: Progress) => React.ReactNode }) {
  const [progress, change, { tax }] = await Promise.all([call<Progress>("order_progress", token), customerChangeView(token), siteData()]);
  const open = !["delivered", "cancelled", "refunded"].includes(order.status);
  const changes = <OrderChange key={change.view.open?.id ?? change.view.last?.at ?? "ask"} token={token} view={change.view} lines={change.lines} address={order.shipping_address} provinces={tax.filter((t) => t.ships).map((t) => ({ code: t.province, name: t.name }))} />;
  // an answer we wait for stands above the items
  const asked = change.view.open?.asked_by === "staff";
  return (
    <>
      {open && <LiveOrder />}
      <p className="label-red mb-2">{orderLabel(order)}</p>
      <h1 className="font-display text-4xl sm:text-5xl tracking-widest mb-2">Order {order.number}</h1>
      <p className="font-body text-brand-black/70 mb-8" role="status">{orderLine(progress, eTransfer)}</p>
      {order.status !== "new" && order.owed_cents > 0 && <p className="font-body font-semibold mb-4" data-testid="balance">Still to pay: {cad(order.owed_cents)}. {order.payment_back ? "We took a payment off this order, and emailed you about it. This change takes no money from you." : "The price of this order changed after you paid. The list below shows what was added."}</p>}
      {order.credit_cents > 0 && <p className="font-body mb-8" role="status" data-testid="credit">{cad(order.credit_cents)} comes back to you, because the price of this order went down. Our team checks it and sends it the way you paid.</p>}
      {pay?.(progress)}
      {asked && <div className="mb-10">{changes}</div>}
      <OrderTimeline progress={progress} order={order} />
      {progress.proof?.status === "sent" && <div className="mb-10"><OrderProofs token={token} /></div>}
      <ArtworkList token={token} items={order.items} open={progress.artwork_open} />
      <OrderSummary order={order} steps={false} />
      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3 font-body text-sm">
        {order.status !== "new" && order.items.some((i) => i.product_id) && <OrderAgain token={token} />}
        {order.status === "delivered" && !progress.reviewed && <Link href={`/review/${token}`} className="inline-flex items-center h-11 px-5 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-xs hover:border-brand-red hover:text-brand-red">Leave a review</Link>}
        {order.status !== "cancelled" && order.status !== "new" && <a href={`/order/${token}/invoice`} download data-guide="account-invoice" className="py-3 underline hover:text-brand-red">Download your invoice (PDF)</a>}
      </div>
      {!asked && order.status !== "new" && changes}
      {progress.proof?.status !== "sent" && <OrderProofs token={token} />}
    </>
  );
}
