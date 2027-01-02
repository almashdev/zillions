import type { Metadata } from "next";
import { AccountTray } from "@/features/uploads/Trays";
import { SignOutForm } from "@/features/uploads/SignOutForm";
import Link from "next/link";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { PhoneBar } from "@/features/layout/PhoneBar";
import { currentCustomer } from "@/server/session";
import { AccountChecks, AccountTerms } from "@/features/r48/AccountPopups";
import { StaffMenu } from "@/features/staff/StaffMenu";
import type { NavItem } from "@/features/staff/nav";
import { KeepPlace } from "@almash/kit/ui/keep-place";
import "@almash/kit/ui/tokens.css";
import "@almash/kit/ui/ui-kit.css";
import "@/features/staff/portal.css";

export const metadata: Metadata = { title: { default: "Print shop portal", template: "%s | Zillions print shops" }, robots: { index: false, follow: false } };

const MAIN: NavItem[] = [["/shop", "Jobs"], ["/shop/profile", "Profile and rates"], ["/shop/store", "Your store"], ["/shop/payouts", "Payments"], ["/shop/statements", "Statements"]];
const MORE: Array<{ label: string; items: NavItem[] }> = [{ label: "Your shop", items: [["/shop/referrals", "Referrals"], ["/shop/agreement", "Agreement"], ["/shop/documents", "Documents"]] }, { label: "Help and you", items: [["/shop/guide", "Guide"], ["/account/notifications", "Notifications"]] }];

// The partner print shop portal. A shop member signs in with the email link (the customer sign-in); the database
// decides which shop, if any, the person belongs to.
export default async function ShopLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get("x-pathname") ?? "/shop";
  const me = await currentCustomer();
  if (!me) redirect(`/account/login?next=${encodeURIComponent(path)}`);
  return (
    <div className="min-h-screen bg-brand-grey">
      <header className="zil-head relative bg-brand-black text-white">
        <div className="max-w-6xl mx-auto px-4 py-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <Link href="/shop" className="font-display text-2xl tracking-widest inline-flex items-center min-h-11">Zillions print shops</Link>
          <StaffMenu main={MAIN} groups={MORE} who={me.email} root="/shop" label="Print shop portal" signOut="/api/account/signout" />
          <SignOutForm action="/api/account/signout" className="hidden sm:flex w-full items-center justify-end gap-3 border-t border-white/15 pt-1 font-body text-sm"><span className="truncate">{me.email}</span><button className="underline min-h-11 whitespace-nowrap">Sign out</button></SignOutForm>
        </div>
      </header>
      <main className="adm zil-portal max-w-6xl mx-auto px-4 py-8">{path === "/shop" && <AccountChecks only="shop" />}{children}</main>
      <AccountTerms />
      <KeepPlace />
      <AccountTray user={me.id} />
      <PhoneBar bar="shop" />
    </div>
  );
}
