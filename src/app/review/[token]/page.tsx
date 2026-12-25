import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { forStore } from "@/server/store-meta";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { ActionForm } from "@/features/investors/ActionForm";
import { call } from "@/server/db";
import { reviewSubmit } from "@/server/parity-actions";
import { privateMeta } from "@/lib/pages";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Review your order")); }
export const dynamic = "force-dynamic";

interface View { number: string; can_review: boolean; delivered: boolean; rating: number | null; comment: string | null }
const input = "border border-brand-grey-dark p-3 font-body bg-white";

// Reached from the "delivered" email. The link holds the order's own token. Only a delivered order can be reviewed, once.
export default async function ReviewPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const v = /^[0-9a-f]{48}$/.test(token) ? await call<View | null>("order_review_by_token", token) : null;
  if (!v) notFound();
  return (
    <StorefrontLayout>
      <div className="max-w-2xl mx-auto px-4 sm:px-6 lg:px-8 py-10 font-body">
        <p className="label-red mb-2">Order {v.number}</p>
        <h1 className="font-display text-5xl tracking-widest mb-4">How did we do?</h1>
        {v.rating ? (
          <p role="status" className="mb-6">Thank you. You gave order {v.number} {v.rating} of 5 stars. Our team has your review.</p>
        ) : !v.delivered ? (
          <p role="status" className="mb-6">You can review this order once it is delivered. We email you then.</p>
        ) : (
          <ActionForm run={reviewSubmit} label="Send my review">
            <input type="hidden" name="token" value={token} />
            <fieldset className="basis-full flex flex-col gap-2">
              <legend className="font-subheading font-semibold uppercase tracking-wide mb-2">Your rating</legend>
              <div className="grid grid-cols-5 gap-2 max-w-md">
                {[1, 2, 3, 4, 5].map((n) => (
                  <label key={n} className="flex flex-col items-center justify-center gap-1 min-h-16 border border-brand-grey-dark cursor-pointer has-[:checked]:border-brand-red has-[:checked]:bg-brand-grey"><input type="radio" name="rating" value={n} required className="h-5 w-5" /><span aria-hidden="true" className="font-semibold">{n} <span className="text-brand-red">★</span></span><span className="sr-only">{n} {n === 1 ? "star" : "stars"}</span></label>
                ))}
              </div>
            </fieldset>
            <label className="basis-full flex flex-col gap-1">Your review, if you like (up to 2,000 characters)
              <textarea name="comment" maxLength={2000} rows={5} className={input} /></label>
          </ActionForm>
        )}
        <p className="mt-8 text-sm"><Link href={`/order/${token}`} className="underline hover:text-brand-red">Back to your order</Link></p>
      </div>
    </StorefrontLayout>
  );
}
