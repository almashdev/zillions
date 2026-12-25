import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { cad } from "@/features/orders/OrderSummary";
import { PO_STATUS } from "@/features/shop/labels";
import { PoForm } from "@/features/shop/PoForm";
import { PlainLayout } from "@/features/layout/PlainLayout";
import { purchaseOrder } from "@/server/fulfilment";

export const metadata: Metadata = { title: "Purchase order", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// A blanks provider's view of one purchase order, opened by the link in the email (no sign-in: the link is the key and
// only its hash is stored). Confirm it, add tracking when it ships, or report a problem.
export default async function PurchaseOrderPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const po = await purchaseOrder(token).catch(() => null);
  if (!po) notFound();
  const t = po.ship_to;
  const open = !["received", "cancelled"].includes(po.status);
  return (
    <PlainLayout><div className="max-w-3xl mx-auto px-4 py-10 font-body">
      <p className="label-red mb-1">Zillions purchase order</p>
      <h1 className="font-display text-5xl tracking-widest mb-2">{po.number}</h1>
      <p className="mb-6">For {po.provider_name}. Status: <strong>{PO_STATUS[po.status] ?? po.status}</strong>{po.provider_ref ? `. Your ref ${po.provider_ref}` : ""}{po.tracking ? `. Tracking ${po.carrier ?? ""} ${po.tracking}` : ""}.</p>
      <div role="region" aria-label="Items" tabIndex={0} className="overflow-x-auto border border-brand-grey-dark mb-6">
        <table className="stack-table w-full text-sm"><caption className="sr-only">Items to supply</caption>
          <thead><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">Item</th><th scope="col" className="p-3">Colour</th><th scope="col" className="p-3">Size</th><th scope="col" className="p-3 text-right">Qty</th><th scope="col" className="p-3 text-right">Cost</th></tr></thead>
          <tbody>{po.lines.map((l, i) => <tr key={i} className="border-t border-brand-grey-dark"><th scope="row" className="p-3 text-left font-normal">{l.provider_sku ?? l.style}</th><td data-l="Colour" className="p-3">{l.color}</td><td data-l="Size" className="p-3">{l.size}</td><td data-l="Qty" className="p-3 text-right">{l.qty}</td><td data-l="Cost" className="p-3 text-right">{cad(l.qty * l.cost_cents)}</td></tr>)}</tbody>
          <tfoot><tr className="border-t border-brand-grey-dark"><th scope="row" colSpan={4} className="p-3 text-left">Total</th><td className="p-3 text-right font-semibold">{cad(po.total_cents)}</td></tr></tfoot>
        </table>
      </div>
      <h2 className="text-2xl mb-2">Ship to</h2>
      <p className="mb-8">{[t.name, t.contact, t.line1, t.line2, t.city, t.province, t.postal_code, t.phone].filter(Boolean).join(", ")}</p>
      {open ? (
        <div className="flex flex-col gap-8">
          {po.status === "sent" && <section><h2 className="text-2xl mb-2">Confirm</h2><PoForm token={token} step="confirm" /></section>}
          <section><h2 className="text-2xl mb-2">Shipped</h2><PoForm token={token} step="shipped" /></section>
          <section><h2 className="text-2xl mb-2">A problem</h2><PoForm token={token} step="problem" /></section>
        </div>
      ) : <p role="status">This purchase order is {PO_STATUS[po.status]?.toLowerCase() ?? po.status}. Thank you.</p>}
    </div></PlainLayout>
  );
}
