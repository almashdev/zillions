import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { GiftSent } from "@/features/gifts/GiftSent";
import { CopyLine } from "@/features/ui/CopyLine";
import { giftMoney, giftState } from "@/lib/gift-cards";
import { privateMeta } from "@/lib/pages";
import { giftAsked } from "@/server/gift-cards";

export const metadata: Metadata = privateMeta("Your gift card");

// The page of one gift card, for its buyer: how to pay it, then where it is. The code is never here: it goes only by email.
export default async function GiftAskedPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params, g = await giftAsked(token);
  if (!g) notFound();
  const open = g.status === "waiting";
  return (
    <StorefrontLayout>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 font-body" data-testid="gift-asked">
        <p className="label-red mb-2">{g.number}</p>
        <h1 className="font-display text-5xl tracking-widest mb-4">Gift card of {giftMoney(g.cents)}</h1>
        <p className="mb-6 break-words" role="status">{giftState(g)}</p>
        {open && (g.etransfer_email ? <section className="border-2 border-brand-black p-4 sm:p-6" aria-labelledby="gift-pay-h" translate="no">
          <h2 id="gift-pay-h" className="font-display text-3xl tracking-widest mb-2">Pay by Interac <span className="whitespace-nowrap">e-Transfer</span></h2>
          <p className="mb-2">Open your bank app, choose Interac e-Transfer and copy these details in.</p>
          <dl className="divide-y divide-brand-grey-dark border-y border-brand-grey-dark mb-5">
            <CopyLine label="Amount (CAD)" value={giftMoney(g.cents)} copy={(g.cents / 100).toFixed(2)} />
            <CopyLine label="Send to" value={g.etransfer_email} />
            <CopyLine label="Message" value={g.number} />
            {g.answer && <CopyLine label="Security question" value="Zillions order code" />}
            {g.answer && <CopyLine label="Security answer" value={g.answer} />}
          </dl>
          {g.answer && <p className="mb-5">Your bank asks for a security question and its answer. We need that answer to accept your payment. Keep it out of the message.</p>}
          {!g.said_at && <GiftSent token={token} />}
        </section> : <p>Write to {g.contact ? <a href={`mailto:${g.contact}?subject=${encodeURIComponent(`Pay for gift card ${g.number}`)}`} className="underline break-all hover:text-brand-red">{g.contact}</a> : "us"} with {g.number} and we send you a way to pay. Nothing has been charged.</p>)}
        <p className="mt-8 text-sm flex flex-wrap gap-x-6 gap-y-2">
          <Link href="/gift-cards" className="py-2 underline hover:text-brand-red">Gift cards</Link>
          <Link href="/contact" className="py-2 underline hover:text-brand-red">Ask us about this card</Link>
        </p>
      </div>
    </StorefrontLayout>
  );
}
