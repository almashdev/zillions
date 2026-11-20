import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { forStore } from "@/server/store-meta";
import { StorefrontLayout } from "@/features/layout/StorefrontLayout";
import { NotifyChoices, type NotifyView } from "@/features/r48/NotifyChoices";
import { call } from "@/server/db";
import { currentCustomer } from "@/server/session";
import { privateMeta } from "@/lib/pages";

export function generateMetadata(): Promise<Metadata> { return forStore(privateMeta("Your notifications")); }
export const dynamic = "force-dynamic";

// The signed-in customer's choices, and their print shop's when they belong to one.
export default async function AccountNotifications() {
  const me = await currentCustomer();
  if (!me) redirect("/account/login?next=/account/notifications");
  const [mine, shop] = await Promise.all([call<NotifyView>("customer_notify", me.id), call<NotifyView | null>("customer_notify", me.id, "shop")]);
  return (
    <StorefrontLayout>
      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 font-body">
        <p className="label-red mb-2">{me.email}</p>
        <h1 className="font-display text-4xl sm:text-5xl tracking-widest mb-4">Notifications</h1>
        <p className="mb-6">Choose what reaches you by email, text and phone alert. Every update also shows under <Link href="/account/updates" className="underline hover:text-brand-red">Updates</Link>.</p>
        <NotifyChoices view={mine} as="customer" />
        {shop && <NotifyChoices view={shop} as="shop" />}
        <p className="text-sm"><Link href="/account/orders" className="underline hover:text-brand-red">Your orders</Link></p>
      </div>
    </StorefrontLayout>
  );
}
