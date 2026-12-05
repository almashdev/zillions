import type { Metadata } from "next";
import Link from "next/link";
import { headers } from "next/headers";
import { notFound, redirect } from "next/navigation";
import { gateAllows } from "@almash/kit/learn";
import { currentStaff, suspendedStaffId } from "@/server/session";
import { call } from "@/server/db";
import { env } from "@/server/env";
import { TermsPopup, type TermsPending } from "@/features/r48/Popups";
import { learn, LEARN } from "@/features/learn/server";
import { StaffHelp } from "@/features/guide-me/StaffHelp";
import "@almash/kit/ui/tokens.css";
import "@almash/kit/ui/ui-kit.css";
import "@/features/staff/portal.css";

export const metadata: Metadata = { title: { default: "Staff", template: "%s | Zillions staff" }, robots: { index: false, follow: false } };

// One portal for every staff role. Sign-in is at the Almash hub; a person who is signed out, suspended or whose session
// was ended is sent to sign in again on the next request. The database decides what each role may do.
export default async function StaffLayout({ children }: { children: React.ReactNode }) {
  const path = (await headers()).get("x-pathname") ?? "/staff";
  // the emergency sign-in exists only while it is switched on: the 404 is decided here, above the staff skeleton's
  // Suspense boundary, so it is a real 404 and not a streamed 200 (docs/almash-port/design-rules-reels.md, HTTP status)
  if (path === "/staff/break-glass" && !env.breakGlass) notFound();
  if (path === "/staff/no-access" || path === "/staff/break-glass") return <>{children}</>;
  const staff = await currentStaff();
  if (!staff) redirect((await suspendedStaffId()) ? "/staff-restore" : `/sso/start?next=${encodeURIComponent(path)}`);
  // the staff agreement comes before the academy and the work chats
  if (path.startsWith("/staff/academy") && !(await call<boolean>("staff_agreement_signed", staff.id).catch(() => true))) redirect("/staff/agreement");
  const terms = await call<TermsPending | null>("staff_terms", staff.id).catch(() => null);
  // the academy gate (off unless an Admin turns it on): until their path is passed, only the academy and the guide open
  if (!gateAllows(path, LEARN) && (await learn.gate(staff.id).catch(() => null))?.blocked) redirect(LEARN.academy);
  const nav = [["/staff", "Today"], ["/staff/orders", "Orders"], ["/staff/fulfilment", "Fulfilment"], ["/staff/claims", "Problems"], ["/staff/print-shops", "Print shops"], ["/staff/stores", "Stores"], ["/staff/leads", "Leads"], ["/staff/quotes", "Quotes"], ["/staff/customers", "Customers"], ["/staff/visitors", "Visitors"], ["/staff/alerts", "Alerts"], ["/staff/reviews", "Reviews"], ["/staff/reports", "Reports"], ...(staff.role === "admin" || staff.role === "finance" ? [["/staff/payouts", "Payouts"], ["/staff/money", "Money"], ["/staff/accounting", "Accounting"], ["/staff/investors", "Investors"]] : []), ...(staff.role === "admin" || staff.role === "finance" || staff.role === "sales" ? [["/staff/partners", "Partners"]] : []), ...(staff.role === "admin" || staff.role === "production" ? [["/staff/blanks", "Blanks"]] : []), ...(staff.role === "admin" || staff.role === "sales" ? [["/staff/listings", "Listings"], ["/staff/social", "Content"]] : []), ...(staff.role === "admin" || staff.role === "finance" || staff.role === "support" ? [["/staff/evidence", "Evidence"], ["/staff/disputes", "Disputes"]] : []),
    ["/staff/data-checks", "Data checks"], ["/staff/bug-reports", "Bug reports"], ["/staff/guides", "Guides"], ["/staff/academy", "Academy"], ["/staff/work-chats", "Work chats"], ["/staff/notifications", "Notifications"], ...(staff.role === "admin" ? [["/admin/settings", "Settings"], ["/admin/academy", "Academy setup"], ["/admin/deck", "Investor deck"], ["/admin/investors", "Investor documents"], ["/admin/rewards", "Rewards"], ["/admin/staff-access", "Staff access"], ["/admin/terms", "Terms"], ["/admin/seo", "Search"], ["/admin/ops", "Server"], ["/admin/self-healing", "Self-healing"], ["/admin/audit", "Audit log"]] : [])] as const;
  return (
    <div className="min-h-screen bg-brand-grey">
      <header className="bg-brand-black text-white">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap items-center gap-x-6 gap-y-2">
          <Link href="/staff" className="font-display text-2xl tracking-widest">Zillions staff</Link>
          <nav aria-label="Staff" className="flex flex-wrap gap-x-5 gap-y-1 font-subheading text-sm uppercase tracking-widest">
            {nav.map(([href, label]) => <Link key={href} href={href} className="py-2 hover:text-brand-red" aria-current={path === href ? "page" : undefined}>{label}</Link>)}
          </nav>
          <span className="ml-auto"><StaffHelp role={staff.role} /></span>
          <form action="/sso/logout" method="post" className="flex items-center gap-3 font-body text-sm"><span>{staff.name} ({staff.role})</span><button className="underline py-2">Sign out</button></form>
        </div>
      </header>
      <main className="ad zil-portal max-w-7xl mx-auto px-4 py-8">{children}</main>
      <TermsPopup terms={terms} />
    </div>
  );
}
