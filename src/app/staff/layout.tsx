import type { Metadata } from "next";
import { StaffTray } from "@/features/uploads/Trays";
import { SignOutForm } from "@/features/uploads/SignOutForm";
import Link from "next/link";
import { Suspense } from "react";
import { headers } from "next/headers";
import { PageSeen } from "@almash/kit/alerts/seen";
import { seeAlerts } from "@/server/alert-seen-actions";
import { notFound, redirect } from "next/navigation";
import { currentStaff, suspendedStaffId } from "@/server/session";
import { call } from "@/server/db";
import { env } from "@/server/env";
import { TermsPopup, type TermsPending } from "@/features/r48/Popups";
import { firstStep } from "@/features/staff/first-step";
import { StaffSearch } from "@/features/search/StaffSearch";
import { staffMenu } from "@/features/staff/nav";
import { StaffMenu } from "@/features/staff/StaffMenu";
import { SortPrefs } from "@almash/kit/list/tools";
import { sortsOf } from "@/server/list-sorts";
import { StaffHelp } from "@/features/guide-me/StaffHelp";
import { WhatsNew } from "@/features/whats-new/WhatsNew";
import "@almash/kit/bug-report/bug-report.css";
import { KeepPlace } from "@almash/kit/ui/keep-place";
import { VoiceEnhancer } from "@almash/kit/dictation/enhancer";
import "@almash/kit/ui/tokens.css";
import "@almash/kit/ui/ui-kit.css";
import "@almash/kit/list/list.css";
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
  const first = await firstStep(staff.id, path);
  if (first) redirect(first);
  const [terms, sorts] = await Promise.all([call<TermsPending | null>("staff_terms", staff.id).catch(() => null), sortsOf(staff.id)]);
  return (
    <SortPrefs saved={sorts}><div className="min-h-screen bg-brand-grey">
      <header className="zil-head relative bg-brand-black text-white">
        <div className="max-w-7xl mx-auto px-4 py-2 flex flex-wrap items-center justify-between gap-x-6 gap-y-1">
          <Link href="/staff" className="font-display text-2xl tracking-widest inline-flex items-center min-h-11">Zillions staff</Link>
          <StaffMenu {...staffMenu(staff.role)} who={`${staff.name} (${staff.role})`} />
          <div className="w-full flex flex-wrap items-center justify-between gap-3 border-t border-white/15 pt-1">
            <span className="flex flex-wrap items-center gap-2"><StaffSearch /><WhatsNew staffId={staff.id} /><StaffHelp role={staff.role} /></span>
            <SignOutForm action="/sso/logout" className="hidden sm:flex items-center gap-3 font-body text-sm min-w-0"><span className="truncate">{staff.name} ({staff.role})</span><button className="underline min-h-11 whitespace-nowrap">Sign out</button></SignOutForm>
          </div>
        </div>
      </header>
      <main className="adm zil-portal max-w-7xl mx-auto px-4 py-8">{children}</main>
      <Suspense fallback={null}><PageSeen seen={seeAlerts} /></Suspense>
      <TermsPopup terms={terms} />
      <StaffTray user={staff.id} />
      <KeepPlace />
      <VoiceEnhancer buttonClass="underline py-2" />
    </div></SortPrefs>
  );
}
