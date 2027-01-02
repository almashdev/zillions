import { AccountChecks } from "@/features/r48/AccountPopups";
import { SignOutForm } from "@/features/uploads/SignOutForm";
import { forStore } from "@/server/store-meta";
import type { Metadata } from "next";
import Link from "next/link";
import { OwedList } from "@almash/kit/payments/OwedList";
import { AccountHelp } from "@/features/guide-me/StaffHelp";
import { redirect } from "next/navigation";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { cad, day, orderLabel } from "@/features/orders/OrderSummary";
import { call } from "@/server/db";
import type { SavedCart } from "@/server/carts";
import { currentCustomer } from "@/server/session";
import { currentTenant } from "@/server/tenant";
import { myNotices, myOrders } from "@/server/my-orders";
import { myInvoices } from "@/server/invoices";
import { INVOICE_STATE } from "@/features/money/written-invoice";
import { privateMeta } from "@/lib/pages";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Your orders")); }

const OWED = { box: "mb-8 border-2 border-brand-red p-4", head: "flex flex-wrap items-baseline justify-between gap-x-4 mb-3", title: "font-display text-3xl tracking-widest", total: "font-subheading font-semibold", list: "flex flex-col gap-4",
  row: "flex flex-wrap items-center justify-between gap-3", text: "min-w-0", name: "font-body font-semibold", note: "font-body text-sm text-brand-black/70",
  pay: "inline-flex items-center h-12 px-6 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm hover:bg-brand-red-dark" };

export default async function AccountOrders() {
  const me = await currentCustomer();
  if (!me) redirect("/account/login?next=/account/orders");
  const [tenant, orders, notices, carts] = await Promise.all([currentTenant(), myOrders(me.id), myNotices(me.id, 1), call<SavedCart[]>("customer_saved_carts", me.id)]);
  const invoices = tenant?.is_platform ? await myInvoices(me.id) : [];   // our own invoices: a print shop's store does not show them
  return (
    <StorefrontLayout>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <AccountChecks only="customer" />
        <p className="label-red mb-2">{me.email}</p>
        <h1 className="font-display text-5xl tracking-widest mb-8">Your orders</h1>
        <div className="font-body mb-6 flex flex-wrap items-center gap-x-5 gap-y-1"><Link href="/account/updates" className="underline hover:text-brand-red">{notices.unread ? `You have ${notices.unread} new ${notices.unread === 1 ? "update" : "updates"}` : "All updates and phone alerts"}</Link><Link href="/account/notifications" className="underline hover:text-brand-red">Notifications</Link><Link href="/account/rewards" className="underline hover:text-brand-red">Zillions Rewards</Link><AccountHelp /></div>
        <OwedList money={cad} day={day} look={OWED} rows={orders.filter((o) => o.owed_cents > 0 && o.token).map((o) => ({ key: o.number, title: `Order ${o.number}`, note: o.status === "new" || o.held ? "We start on it once it is paid." : o.payment_back ? "We took a payment off it." : "The price changed after you paid.", cents: o.owed_cents, href: `/order/${o.token}` }))} />
        {orders.length === 0 ? (
          <p className="font-body">You have no orders yet. <Link href="/catalog" className="underline hover:text-brand-red">Browse the catalogue</Link> to start one.</p>
        ) : (
          <ul className="flex flex-col gap-3">
            {orders.map((o) => (
              <li key={o.id}>
                <Link href={`/account/orders/${o.number}`} data-guide="account-order-open" className="flex flex-wrap items-center justify-between gap-3 border border-brand-grey-dark p-4 hover:border-brand-red">
                  <span className="font-subheading font-semibold uppercase tracking-wide">Order {o.number}</span>
                  <span className="font-body text-sm text-brand-black/70">{day(o.created_at)}</span>
                  <span className="font-body text-sm">{orderLabel(o)}</span>
                  <span className="font-subheading font-semibold">{cad(o.total_cents)}</span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {invoices.length > 0 && (
          <section aria-labelledby="invoices-h" className="mt-10"><h2 id="invoices-h" className="font-display text-3xl tracking-widest mb-3">Invoices</h2>
            <ul className="flex flex-col gap-3">{invoices.map((v) => <li key={v.id}><Link href={`/invoice/${v.token}`} className="flex flex-wrap items-center justify-between gap-3 border border-brand-grey-dark p-4 hover:border-brand-red font-body text-sm">
              <span className="font-subheading font-semibold uppercase tracking-wide">Invoice {v.number}</span><span className="text-brand-black/70">{day(v.at)}</span><span>{v.balance_cents > 0 ? `${cad(v.balance_cents)} to pay by ${day(v.due_on)}` : v.balance_cents < 0 ? `${cad(-v.balance_cents)} comes back to you` : INVOICE_STATE[v.state]}</span><span className="font-subheading font-semibold">{cad(v.total_cents)}</span></Link></li>)}</ul></section>
        )}
        {carts.length > 0 && (
          <section aria-labelledby="carts-h" className="mt-10"><h2 id="carts-h" className="font-display text-3xl tracking-widest mb-3">Saved carts</h2>
            <ul className="flex flex-col gap-3">{carts.map((c) => <li key={c.token}><Link href={`/cart/shared/${c.token}`} className="flex flex-wrap items-center justify-between gap-3 border border-brand-grey-dark p-4 hover:border-brand-red font-body text-sm">
              <span className="min-w-0"><span className="font-semibold">{c.pieces} pieces</span>, {c.first}{c.lines > 1 ? ` and ${c.lines - 1} more` : ""}</span><span className="text-brand-black/70">{day(c.created_at)}</span><span>{c.status === "approved" ? `Approved by ${c.decided_by}` : c.status === "changes" ? `${c.decided_by} asked for a change` : "Waiting for an answer"}</span></Link></li>)}</ul></section>
        )}
        <nav aria-label="Your account" className="mt-10 flex flex-wrap gap-x-5 gap-y-2 font-body text-sm">
          {([["/account/profile", "Profile"], ["/account/rewards", "Rewards"], ["/account/notifications", "Notifications"], ["/account/guide", "Guide"], ["/how-it-works", "How ordering works"]] as const).filter(([h]) => tenant?.is_platform || h !== "/how-it-works").map(([h, l]) => <Link key={h} href={h} className="underline hover:text-brand-red py-2">{l}</Link>)}
        </nav>
        <SignOutForm action="/api/account/signout" className="mt-4"><button className="font-body text-sm underline hover:text-brand-red">Sign out</button></SignOutForm>
      </div>
    </StorefrontLayout>
  );
}
