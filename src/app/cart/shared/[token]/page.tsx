import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { forStore } from "@/server/store-meta";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { SharedCartAnswer, TakeCart } from "@/features/cart/SharedCartAnswer";
import { DesignPictures } from "@/features/garment/DesignPictures";
import { cad } from "@/features/orders/OrderSummary";
import { pricedItems, sharedCart } from "@/server/carts";
import { CartProblem, quoteCart } from "@/server/checkout";
import { currentTenant } from "@/server/tenant";
import { longDay } from "@/lib/clock";
import { privateMeta } from "@/lib/pages";
import { sizeText } from "@/lib/sizes";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("A shared cart")); }
export const dynamic = "force-dynamic";

// A cart opened by its link: the items at today's prices, the answer of the person who approves it, and a button that puts
// it in this browser's cart. A cart of one store never opens on another.
export default async function SharedCartPage({ params }: { params: Promise<{ token: string }> }) {
  const [c, tenant] = await Promise.all([params.then((p) => sharedCart(p.token)), currentTenant()]);
  if (!c || !tenant || (c.tenant_id !== tenant.id && !tenant.id.startsWith("00000000"))) notFound();
  const q = await quoteCart(c.items, "ON", null, tenant.is_platform ? 0 : tenant.markup_pct).catch((e: unknown) => { if (e instanceof CartProblem) return e.message; throw e; });
  const items = typeof q === "string" ? [] : pricedItems(c.items, q.cart);
  return (
    <StorefrontLayout>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 font-body">
        <p className="label-red mb-2">Shared cart</p>
        <h1 className="font-display text-4xl sm:text-5xl tracking-widest mb-2 break-words">{c.owner_name}&apos;s cart</h1>
        <p className="mb-6 text-brand-black/70">Shared {longDay(c.created_at)}. The prices are today&apos;s.</p>
        {c.note && <p className="whitespace-pre-line break-words bg-brand-grey border-l-4 border-brand-red px-4 py-3 mb-6">{c.note}</p>}
        {c.status !== "open" && <p role="status" className="border-2 border-brand-black p-4 mb-6">{c.status === "approved" ? `${c.decided_by} approved this cart` : `${c.decided_by} asked for a change`}{c.decided_at ? ` on ${longDay(c.decided_at)}` : ""}.{c.decided_note ? ` "${c.decided_note}"` : ""}</p>}
        {typeof q === "string" ? <p role="alert" className="mb-6 text-brand-red">{q} <Link href="/catalog" className="underline">Browse the catalogue</Link>.</p> : (<>
          <ul className="border border-brand-grey-dark divide-y divide-brand-grey-dark mb-4">
            {items.map((i, n) => <li key={n} className="p-4 flex flex-wrap justify-between gap-4"><DesignPictures name={i.productName} type={i.productType} colour={i.colorHex} sides={i.sides} render={i.canvasRenderUrl} /><span className="min-w-44 flex-1"><span className="font-semibold">{i.quantity} x {i.productName}</span><span className="block text-sm text-brand-black/70">{[i.color, i.printMethod.replace("_", " "), i.locations.map((l) => l.replaceAll("_", " ")).join(", ")].filter(Boolean).join(", ")}</span><span className="block text-sm">{sizeText(i.sizeBreakdown)}</span></span><span className="font-semibold whitespace-nowrap">{cad(Math.round(i.lineTotal * 100))}</span></li>)}
          </ul>
          <dl className="max-w-sm ml-auto text-sm flex flex-col gap-1 mb-8">
            <div className="flex justify-between"><dt>Subtotal</dt><dd>{cad(q.totals.subtotal_cents)}</dd></div>
            <div className="flex justify-between"><dt>Shipping</dt><dd>{q.totals.shipping_cents ? cad(q.totals.shipping_cents) : "Free"}</dd></div>
            <div className="flex justify-between font-semibold text-base border-t border-brand-black pt-2"><dt>Total before tax</dt><dd>{cad(q.totals.subtotal_cents + q.totals.shipping_cents)}</dd></div>
          </dl>
          {c.status === "open" && <SharedCartAnswer token={c.token} owner={c.owner_name} />}
          <TakeCart items={items} />
        </>)}
      </div>
    </StorefrontLayout>
  );
}
