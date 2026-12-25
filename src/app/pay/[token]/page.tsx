import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { AirwallexCard } from "@/features/checkout/AirwallexCard";
import { TestPay } from "@/features/pay/TestPay";
import { cad } from "@/features/orders/OrderSummary";
import { payLinkTroubleAction, settlePayLinkAction } from "@/server/pay-link-actions";
import { allowed } from "@/server/session";
import { payLink, RETURNED } from "@/server/plans";
import { privateMeta } from "@/lib/pages";

export const metadata: Metadata = privateMeta("Payment");
export const dynamic = "force-dynamic";

// The payment page of a one-time link (REQ-039: the Pro plan of a print shop's store). The address holds a long random token of
// which the database keeps only the hash; it works for 30 minutes and for one payment.
const SAYS = {
  paid: ["Payment received", "Thank you. Your own domain is on, and the receipt is on its way to your email."],
  returned: ["Your payment is on its way back", RETURNED],
  closed: ["This link is closed", "Nothing was charged. A payment link works for 30 minutes and a newer one replaces it. Open Your store to start again."],
  checking: ["We are checking your payment", "Your bank has not answered yet. You do not need to pay again. Reload this page in a minute."],
  off: ["Card payments are paused", "Nothing was charged. Try again later, or write to us."]
} as const;

export default async function PayPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!(await allowed("pay-link", 60))) notFound();
  const p = await payLink(token);
  if (!p) notFound();
  const [title, text] = p.status === "open" ? [p.title, "This pays the first month, or a month that is overdue. The next months are taken from the same card on the same day, until you stop the plan in Your store."] : SAYS[p.status];
  return (
    <StorefrontLayout>
      <div className="max-w-lg mx-auto px-4 py-16" data-testid="pay-page">
        <p className="label-red mb-2">Zillions print shops</p>
        <h1 className="font-display text-4xl sm:text-5xl tracking-widest mb-4">{title}</h1>
        {p.status === "open" && <p className="font-heading text-4xl mb-4">{cad(p.amountCents)}</p>}
        <p className="font-body mb-6" role={p.status === "open" ? undefined : "status"}>{text}</p>
        {p.status === "open" && (p.fake ? <TestPay token={token} /> : p.checkoutToken ? <AirwallexCard checkoutToken={p.checkoutToken} token={token} total={cad(p.amountCents)} settle={settlePayLinkAction} trouble={payLinkTroubleAction} /> : <p className="font-body" role="status">We could not show the card form just now. Load this page again in a minute, or write to us.</p>)}
        <p className="mt-6 font-body text-sm flex flex-wrap gap-x-6"><Link href="/shop/store" className="py-3 underline hover:text-brand-red">Your store</Link><Link href="/contact" className="py-3 underline hover:text-brand-red">Ask us</Link></p>
      </div>
    </StorefrontLayout>
  );
}
