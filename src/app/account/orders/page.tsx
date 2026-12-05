import { AccountChecks } from "@/features/r48/AccountPopups";
import { forStore } from "@/server/store-meta";
import type { Metadata } from "next";
import Link from "next/link";
import { AccountHelp } from "@/features/guide-me/StaffHelp";
import { redirect } from "next/navigation";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { cad, day, STATUS_LABEL } from "@/features/orders/OrderSummary";
import { call } from "@/server/db";
import { currentCustomer } from "@/server/session";
import { privateMeta } from "@/lib/pages";
import type { Order } from "@/types/database";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Your orders")); }

export default async function AccountOrders() {
  const me = await currentCustomer();
  if (!me) redirect("/account/login?next=/account/orders");
  const [orders, notices] = await Promise.all([call<Order[]>("customer_orders", me.id, null), call<{ unread: number }>("customer_notices", me.id, 1)]);
  return (
    <StorefrontLayout>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <AccountChecks only="customer" />
        <p className="label-red mb-2">{me.email}</p>
        <h1 className="font-display text-5xl tracking-widest mb-8">Your orders</h1>
        <p className="font-body mb-6"><Link href="/account/updates" className="underline hover:text-brand-red">{notices.unread ? `You have ${notices.unread} new ${notices.unread === 1 ? "update" : "updates"}` : "All updates and phone alerts"}</Link>{" · "}<Link href="/account/notifications" className="underline hover:text-brand-red">Notifications</Link>{" · "}<Link href="/account/rewards" className="underline hover:text-brand-red">Zillions Rewards</Link>{" · "}<AccountHelp /></p>
        {orders.length === 0 ? (
          <p className="font-body">You have no orders yet. <Link href="/catalog" className="underline hover:text-brand-red">Browse the catalogue</Link> to start one.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {orders.map((o) => (
              <li key={o.id}>
                <Link href={`/account/orders/${o.number}`} data-guide="account-order-open" className="flex flex-wrap items-center justify-between gap-3 border border-brand-grey-dark p-4 hover:border-brand-red">
                  <span className="font-subheading font-semibold uppercase tracking-wide">Order {o.number}</span>
                  <span className="font-body text-sm text-brand-black/70">{day(o.created_at)}</span>
                  <span className="font-body text-sm">{STATUS_LABEL[o.status]}</span>
                  <span className="font-subheading font-semibold">{cad(o.total_cents)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        <nav aria-label="Your account" className="mt-10 flex flex-wrap gap-x-5 gap-y-2 font-body text-sm">
          {([["/account/profile", "Profile"], ["/account/rewards", "Rewards"], ["/account/notifications", "Notifications"], ["/account/guide", "Guide"], ["/how-it-works", "How ordering works"]] as const).map(([h, l]) => <Link key={h} href={h} className="underline hover:text-brand-red py-2">{l}</Link>)}
        </nav>
        <form action="/api/account/signout" method="post" className="mt-4"><button className="font-body text-sm underline hover:text-brand-red">Sign out</button></form>
      </div>
    </StorefrontLayout>
  );
}
