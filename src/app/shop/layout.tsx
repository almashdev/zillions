import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { currentCustomer } from "@/server/session";
import { AccountChecks, AccountTerms } from "@/features/r48/AccountPopups";
import "@almash/kit/ui/tokens.css";
import "@almash/kit/ui/ui-kit.css";
import "@/features/staff/portal.css";

export const metadata: Metadata = { title: { default: "Print shop portal", template: "%s | Zillions print shops" }, robots: { index: false, follow: false } };

// The partner print shop portal. A shop member signs in with the email link (the customer sign-in); the database
// decides which shop, if any, the person belongs to.
export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get("x-pathname") ?? "/shop";
  const me = await currentCustomer();
  if (!me) redirect(`/account/login?next=${encodeURIComponent(path)}`);
  const nav = [["/shop", "Jobs"], ["/shop/profile", "Profile and rates"], ["/shop/store", "Your store"], ["/shop/payouts", "Payments"], ["/shop/statements", "Statements"], ["/shop/referrals", "Referrals"], ["/shop/agreement", "Agreement"]] as const;
  return (
    <div className="min-h-screen bg-brand-grey">
      <header className="bg-brand-black text-white">
        <div className="max-w-6xl mx-auto px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2">
          <Link href="/shop" className="font-display text-2xl tracking-widest">Zillions print shops</Link>
          <nav aria-label="Print shop portal" className="flex flex-wrap gap-x-5 gap-y-1 font-subheading text-sm uppercase tracking-widest">
            {nav.map(([href, label]) => <Link key={href} href={href} className="py-2 hover:text-brand-red" aria-current={path === href ? "page" : undefined}>{label}</Link>)}
            <Link href="/shop/guide" className="py-2 hover:text-brand-red">Guide</Link>
            <Link href="/account/notifications" className="py-2 hover:text-brand-red">Notifications</Link>
          </nav>
          <form action="/api/account/signout" method="post" className="ml-auto flex items-center gap-3 font-body text-sm"><span>{me.email}</span><button className="underline py-2">Sign out</button></form>
        </div>
      </header>
      <main className="adm zil-portal max-w-6xl mx-auto px-4 py-8">{path === "/shop" && <AccountChecks only="shop" />}{children}</main>
      <AccountTerms />
    </div>
  );
}
