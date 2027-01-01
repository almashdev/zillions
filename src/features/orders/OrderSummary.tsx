import { DesignPictures } from "@/features/garment/DesignPictures";
import { drawnSides } from "@/lib/editor/sides";
import type { Order } from "@/types/database";
import { longDay } from "@/lib/clock";
import { sizeText } from "@/lib/sizes";
import { METHOD } from "@/features/shop/labels";
import { trackingLink } from "@/lib/tracking";

export const cad = (cents: number) => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(cents / 100);
export const STATUS_LABEL: Record<string, string> = { new: "Waiting for payment", paid: "Paid", in_production: "In production", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled", refunded: "Refunded" };
/** What an order says it is: one whose payment was taken back waits for its payment again. */
export const orderLabel = (o: { status: string; held?: boolean }) => STATUS_LABEL[o.held ? "new" : o.status] ?? o.status;
/** What its invoice says: a paid order with money open is part paid, or waits for its payment. */
export const invoiceLabel = (o: { status: string; paid_cents: number; refunded_cents: number; balance_cents: number }) =>
  o.status !== "paid" || o.balance_cents <= 0 ? orderLabel(o) : o.paid_cents > o.refunded_cents ? "Part paid" : STATUS_LABEL.new!;
/** The chips above the staff list of orders, on the site and in the app. "" is every paid order; late and unpaid are the numbers on Today (0161). */
export const ORDER_FILTERS: ReadonlyArray<readonly [key: string, label: string]> = [["", "All paid"], ["late", "Late"], ["unpaid", "Unpaid"], ...["paid", "in_production", "shipped", "delivered", "new", "cancelled", "refunded"].map((s) => [s, STATUS_LABEL[s]!] as const)];
// the same words on the server and in the browser (the reference platform's Release 46)
export const day = (iso: string | null) => (iso ? longDay(iso) : "");

const STEPS = ["paid", "in_production", "shipped", "delivered"] as const;

/** The order as the customer and staff both read it: status steps (staff; the customer has the timeline), lines, totals, where it ships. */
export function OrderSummary({ order, steps = true }: { order: Order; steps?: boolean }) {
  const at = steps && !order.held ? STEPS.indexOf(order.status as (typeof STEPS)[number]) : -1;
  const track = trackingLink(order.tracking);
  // what was added to the price is a line of its own; money taken off is named beside the discount of the order
  const more = order.charges.filter((c) => c.amount_cents > 0), less = order.charges.filter((c) => c.amount_cents < 0), discount = order.discount_cents + less.reduce((n, c) => n + c.amount_cents, 0);
  return (
    <div className="flex flex-col gap-6">
      {at >= 0 && (
        <ol className="grid grid-cols-4 gap-2" aria-label="Order progress">
          {STEPS.map((s, i) => (
            <li key={s} className={`border-t-4 pt-2 font-subheading text-xs uppercase tracking-normal sm:tracking-widest ${i <= at ? "border-brand-red text-brand-black" : "border-brand-grey-dark text-brand-black/60"}`} aria-current={i === at ? "step" : undefined}>{STATUS_LABEL[s]}</li>
          ))}
        </ol>
      )}
      <div className="border border-brand-grey-dark">
        <table className="w-full font-body text-sm">
          <caption className="sr-only">Items in order {order.number}</caption>
          <thead><tr className="bg-brand-grey text-left"><th scope="col" className="px-2 py-3 sm:px-3">Item</th><th scope="col" className="px-2 py-3 sm:px-3 text-right">Pieces</th><th scope="col" className="px-2 py-3 sm:px-3 text-right">Total</th></tr></thead>
          <tbody>
            {order.items.map((i) => (
              <tr key={i.id} className="border-t border-brand-grey-dark align-top">
                <td className="px-2 py-3 sm:px-3"><div className="flex flex-wrap gapx-2 py-3 sm:px-3"><DesignPictures name={i.product_name} type={i.specs.product_type as string | undefined} colour={i.specs.color_hex as string | null} sides={drawnSides(i.specs)} /><span className="min-w-20 sm:min-w-32 flex-1"><span className="font-semibold">{i.product_name}</span><br />
                  <span className="text-brand-black/70">{[i.color, METHOD[i.print_method] ?? i.print_method, i.locations.map((l) => l.replaceAll("_", " ")).join(", ")].filter(Boolean).join(", ")}<br />
                    {sizeText(i.sizes)}{i.specs.setup_done ? <><br />Same design as before, so its setup was not charged again</> : null}</span></span></div></td>
                <td className="px-2 py-3 sm:px-3 text-right">{i.quantity}</td>
                <td className="px-2 py-3 sm:px-3 text-right">{cad(i.line_total_cents)}</td>
              </tr>
            ))}
            {more.map((c) => <tr key={c.id} className="border-t border-brand-grey-dark align-top"><td className="px-2 py-3 sm:px-3"><span className="font-semibold break-words">{c.what}</span><br /><span className="text-brand-black/70">Added {day(c.at)}</span></td><td className="px-2 py-3 sm:px-3" /><td className="px-2 py-3 sm:px-3 text-right">{cad(c.amount_cents)}</td></tr>)}
          </tbody>
        </table>
      </div>
      <dl className="font-body text-sm flex flex-col gap-1.5 max-w-sm ml-auto w-full">
        <div className="flex justify-between"><dt>Subtotal</dt><dd>{cad(order.subtotal_cents)}</dd></div>
        {discount > 0 && <div className="flex justify-between"><dt>Discount{order.promo_code ? ` (${order.promo_code})` : order.member_discount ? " (Zillions Rewards)" : ""}</dt><dd>-{cad(discount)}</dd></div>}
        {less.map((c) => <div key={c.id} className="flex justify-between gap-3"><dt className="min-w-0 break-words">{c.what}</dt><dd className="whitespace-nowrap">-{cad(-c.amount_cents)}</dd></div>)}
        <div className="flex justify-between"><dt>Shipping</dt><dd>{order.shipping_cents === 0 ? "Free" : cad(order.shipping_cents)}</dd></div>
        <div className="flex justify-between"><dt>Tax</dt><dd>{cad(order.tax_cents)}</dd></div>
        <div className="flex justify-between font-semibold text-base border-t border-brand-grey-dark pt-2"><dt>Total (CAD)</dt><dd>{cad(order.total_cents)}</dd></div>
        {order.paid_cents > 0 && (order.charges.length > 0 || order.owed_cents > 0) && <div className="flex justify-between"><dt>Paid</dt><dd>{cad(order.paid_cents)}</dd></div>}
        {order.refunded_cents > 0 && <div className="flex justify-between"><dt>Refunded</dt><dd>{cad(order.refunded_cents)}</dd></div>}
        {order.paid_cents > 0 && order.owed_cents > 0 && <div className="flex justify-between font-semibold"><dt>Still to pay</dt><dd>{cad(order.owed_cents)}</dd></div>}
        {order.credit_cents > 0 && <div className="flex justify-between font-semibold"><dt>Comes back</dt><dd>{cad(order.credit_cents)}</dd></div>}
      </dl>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 font-body text-sm">
        <div><h2 className="text-xl mb-1">Ships to</h2>
          <p>{order.customer_name}<br />{order.shipping_address.line1}{order.shipping_address.line2 ? `, ${order.shipping_address.line2}` : ""}<br />{order.shipping_address.city}, {order.shipping_address.province} {order.shipping_address.postal_code}</p></div>
        <div><h2 className="text-xl mb-1">Delivery</h2>
          <p>{order.status === "delivered" ? "Delivered." : order.status === "cancelled" || order.status === "refunded" ? "Nothing is on its way." : order.expected_to && order.status !== "new" ? `Expected ${day(order.expected_from)} to ${day(order.expected_to)}` : order.status === "new" ? "The dates are set once the order is paid." : "We will email you the delivery date."}
            {order.tracking && <><br />Tracking: {track ? <a href={track.url} target="_blank" rel="noopener" className="underline hover:text-brand-red break-all">{order.tracking} ({track.carrier})</a> : <span className="break-all">{order.tracking}</span>}</>}</p></div>
      </div>
    </div>
  );
}
