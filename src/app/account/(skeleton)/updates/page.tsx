import { forStore } from "@/server/store-meta";
import type { Metadata } from "next";
import Link from "next/link";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { day } from "@/features/orders/OrderSummary";
import { call } from "@/server/db";
import { requireCustomer } from "@/server/session";
import { privateMeta } from "@/lib/pages";
import { AppAlertsCard } from "@/features/push/AppAlertsCard";
import { AppUnlockCard } from "@/features/app-shell/AppUnlockCard";
import { accountDeletion } from "@/server/account-actions";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Your updates")); }

/** What the link of an update opens, in words. */
const openWords = (link: string) => link.startsWith("/q/") ? "Open the quote" : link.startsWith("/cart/") ? "Open the cart" : link.startsWith("/account/rewards") ? "Open your rewards" : /^\/(order|review)\/|^\/account\/orders\/./.test(link) ? "Open the order" : link.startsWith("/account/orders") ? "Open your orders" : "Open";

interface Notices { unread: number; deletion_requested_at: string | null; rows: Array<{ id: string; title: string; body: string; link: string; urgent: boolean; at: string; read: boolean }> }
// Every update we emailed the customer, newest first: the same news, kept in the account. Opening the page marks them read.
export default async function Updates() {
  const me = await requireCustomer("/account/updates");
  const n = await call<Notices>("customer_notices", me.id, 50);
  if (n.unread) await call("customer_notices_read", me.id);
  return (
    <StorefrontLayout>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <p className="label-red mb-2">{me.email}</p>
        <h1 className="font-display text-5xl tracking-widest mb-4">Your updates</h1>
        <p className="font-body mb-8">Everything we sent you about your orders, proofs and quotes, newest first. We email every update, and text you as well when something needs your answer soon.</p>
        {n.rows.length === 0 ? (
          <p className="font-body">No updates yet. When we confirm an order or send a proof, it shows here too.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {n.rows.map((r) => (
              <li key={r.id} className={`border p-4 ${r.urgent && !r.read ? "border-brand-red" : "border-brand-grey-dark"}`}>
                <p className="flex flex-wrap justify-between gap-2"><span className="font-subheading font-semibold uppercase tracking-wide">{r.read ? null : <span className="sr-only">New: </span>}{r.title}</span><span className="font-body text-sm text-brand-black/70">{day(r.at)}</span></p>
                <p className="font-body mt-1">{r.body}</p>
                <Link href={r.link} className="font-body text-sm underline hover:text-brand-red mt-2 inline-block">{openWords(r.link)}</Link>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-10 flex flex-col gap-6 max-w-xl"><AppAlertsCard /><AppUnlockCard /></div>
        <section className="mt-10 max-w-xl" aria-labelledby="del-h">
          <h2 id="del-h" className="font-subheading font-semibold uppercase tracking-wide text-xl mb-2">Delete your account</h2>
          {n.deletion_requested_at ? (<>
            <p className="font-body mb-3">We have your request from {day(n.deletion_requested_at)}. Our team removes your account and personal details within 30 days and emails you when it is done. Records of paid orders are kept as the law requires.</p>
            <form action={accountDeletion}><input type="hidden" name="do" value="withdraw" /><button className="border border-brand-black text-brand-black font-subheading font-semibold uppercase tracking-wide px-4 min-h-11">Keep my account</button></form>
          </>) : (<>
            <p className="font-body mb-3">This removes your account, saved designs and contact details. Records of paid orders are kept as the law requires. Orders in progress are finished first.</p>
            <form action={accountDeletion}><input type="hidden" name="do" value="request" /><button className="border border-brand-red text-brand-red font-subheading font-semibold uppercase tracking-wide px-4 min-h-11">Delete my account</button></form>
          </>)}
        </section>
        <p className="mt-10"><Link href="/account/orders" className="font-body underline hover:text-brand-red">Back to your orders</Link></p>
      </div>
    </StorefrontLayout>
  );
}
