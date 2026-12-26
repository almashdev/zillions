import { longDay } from "@/lib/clock";
import { call } from "@/server/db";
import { sha256 } from "@/server/session";
import { TermsPopup, type TermsPending } from "@/features/r48/Popups";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { ShareLink } from "@/features/ui/CopyLine";
import { cad } from "@/features/orders/OrderSummary";
import { privateMeta } from "@/lib/pages";
import { partnerPortal } from "@/server/partners";
import { env } from "@/server/env";

export const metadata: Metadata = privateMeta("Your partner page");
export const dynamic = "force-dynamic";
const STATUS: Record<string, string> = { pending: "Waiting for delivery", approved: "Approved, to be paid", paid: "Paid", reversed: "Refunded, no commission" };

// A referral partner's own page, opened by the private link in its welcome email: the money first, then its link and each order
// it brought with its commission. No customer name or address is ever shown here.
export default async function PartnerPage({ params }: { params: Promise<{ token: string }> }) {
  const key = (await params).token;
  const p = await partnerPortal(key);
  if (!p) notFound();
  const extra = await call<{ pending: TermsPending | null; notify_token: string | null } | null>("portal_terms", "partner", sha256(key)).catch(() => null);
  const link = `${env.origin}/r/${p.code}`;
  return (
    <StorefrontLayout>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 font-body">
        <p className="label-red mb-2">Zillions partner</p>
        <h1 className="font-display text-5xl tracking-widest mb-4">{p.name}</h1>
        <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
          {[["Paid to you", cad(p.paid_cents)], ["Approved", cad(p.approved_cents)], ["Waiting", cad(p.pending_cents)], ["Clicks", String(p.clicks)]].map(([k, v]) => (
            <div key={k} className="bg-white border border-brand-grey-dark p-4"><dt className="text-sm">{k}</dt><dd className="text-2xl font-semibold">{v}</dd></div>
          ))}
        </dl>
        <p className="mb-3">Share your link. Every order placed within {p.cookie_days} days of a click on it earns you {p.commission_pct}% of the order before tax and shipping, approved {p.approve_days} days after delivery.</p>
        <div className="bg-white border border-brand-grey-dark p-4 mb-8"><ShareLink url={link} title="Custom printing by Zillions" label="Your link" /></div>
        <h2 className="font-display text-3xl tracking-widest mb-3">Orders you brought</h2>
        {p.commissions.length === 0 ? <p>No orders yet. They appear here the day they are paid.</p> : (
          <div role="region" aria-label="Orders you brought" tabIndex={0} className="overflow-x-auto bg-white border border-brand-grey-dark">
            <table className="stack-table w-full text-sm"><caption className="sr-only">Orders, newest first</caption>
              <thead><tr className="text-left bg-brand-grey"><th scope="col" className="p-3">Order</th><th scope="col" className="p-3">Date</th><th scope="col" className="p-3">Commission</th><th scope="col" className="p-3">Status</th></tr></thead>
              <tbody>{p.commissions.map((c) => <tr key={c.order_number} className="border-t border-brand-grey-dark"><th scope="row" className="p-3 text-left">{c.order_number}</th><td data-l="Date" className="p-3">{longDay(c.on)}</td><td data-l="Commission" className="p-3">{cad(c.amount_cents)}</td><td data-l="Status" className="p-3">{STATUS[c.status] ?? c.status}</td></tr>)}</tbody>
            </table>
          </div>
        )}
        <p className="text-sm mt-8">Questions about a payment? Reply to any email from us. Keep this page&apos;s address private: it opens your figures without a password.</p>
      </div>
      {extra?.notify_token && <p className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 pb-10 font-body text-sm"><a href={`/notifications/${extra.notify_token}`} className="underline hover:text-brand-red inline-flex items-center min-h-11">Your notification choices</a></p>}
      <TermsPopup terms={extra?.pending ?? null} portalKey={key} />
    </StorefrontLayout>
  );
}
