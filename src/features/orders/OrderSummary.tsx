import type { Order } from "@/types/database";

export const cad = (cents: number) => new Intl.NumberFormat("en-CA", { style: "currency", currency: "CAD" }).format(cents / 100);
export const STATUS_LABEL: Record<string, string> = { new: "Waiting for payment", paid: "Paid", in_production: "In production", shipped: "Shipped", delivered: "Delivered", cancelled: "Cancelled", refunded: "Refunded" };
export const day = (iso: string | null) => (iso ? new Intl.DateTimeFormat("en-CA", { dateStyle: "long", timeZone: "America/Toronto" }).format(new Date(iso.length === 10 ? `${iso}T12:00:00Z` : iso)) : "");
const STEPS = ["paid", "in_production", "shipped", "delivered"] as const;

/** The order as the customer and staff both read it: status steps, lines, totals, where it ships. */
export function OrderSummary({ order }: { order: Order }) {
  const at = STEPS.indexOf(order.status as (typeof STEPS)[number]);
  return (
    <div className="flex flex-col gap-6">
      {at >= 0 && (
        <ol className="grid grid-cols-4 gap-2" aria-label="Order progress">
          {STEPS.map((s, i) => (
            <li key={s} className={`border-t-4 pt-2 font-subheading text-xs uppercase tracking-widest ${i <= at ? "border-brand-red text-brand-black" : "border-brand-grey-dark text-brand-black/60"}`} aria-current={i === at ? "step" : undefined}>{STATUS_LABEL[s]}</li>
          ))}
        </ol>
      )}
      <div className="border border-brand-grey-dark">
        <table className="w-full font-body text-sm">
          <caption className="sr-only">Items in order {order.number}</caption>
          <thead><tr className="bg-brand-grey text-left"><th scope="col" className="p-3">Item</th><th scope="col" className="p-3 text-right">Pieces</th><th scope="col" className="p-3 text-right">Total</th></tr></thead>
          <tbody>
            {order.items.map((i) => (
              <tr key={i.id} className="border-t border-brand-grey-dark align-top">
                <td className="p-3"><span className="font-semibold">{i.product_name}</span><br />
                  <span className="text-brand-black/70">{i.color}, {i.print_method.replace("_", " ")}, {i.locations.map((l) => l.replace("_", " ")).join(", ")}<br />
                    {Object.entries(i.sizes).map(([s, n]) => `${s} x ${n}`).join(", ")}</span></td>
                <td className="p-3 text-right">{i.quantity}</td>
                <td className="p-3 text-right">{cad(i.line_total_cents)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <dl className="font-body text-sm flex flex-col gap-1.5 max-w-sm ml-auto w-full">
        <div className="flex justify-between"><dt>Subtotal</dt><dd>{cad(order.subtotal_cents)}</dd></div>
        {order.discount_cents > 0 && <div className="flex justify-between"><dt>Discount{order.promo_code ? ` (${order.promo_code})` : ""}</dt><dd>-{cad(order.discount_cents)}</dd></div>}
        <div className="flex justify-between"><dt>Shipping</dt><dd>{order.shipping_cents === 0 ? "Free" : cad(order.shipping_cents)}</dd></div>
        <div className="flex justify-between"><dt>Tax</dt><dd>{cad(order.tax_cents)}</dd></div>
        <div className="flex justify-between font-semibold text-base border-t border-brand-grey-dark pt-2"><dt>Total (CAD)</dt><dd>{cad(order.total_cents)}</dd></div>
        {order.refunded_cents > 0 && <div className="flex justify-between"><dt>Refunded</dt><dd>{cad(order.refunded_cents)}</dd></div>}
      </dl>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 font-body text-sm">
        <div><h2 className="text-xl mb-1">Ships to</h2>
          <p>{order.customer_name}<br />{order.shipping_address.line1}{order.shipping_address.line2 ? `, ${order.shipping_address.line2}` : ""}<br />{order.shipping_address.city}, {order.shipping_address.province} {order.shipping_address.postal_code}</p></div>
        <div><h2 className="text-xl mb-1">Delivery</h2>
          <p>{order.expected_to ? `Expected ${day(order.expected_from)} to ${day(order.expected_to)}` : "We will email you the delivery date."}{order.tracking ? <><br />Tracking: {order.tracking}</> : null}</p></div>
      </div>
    </div>
  );
}
