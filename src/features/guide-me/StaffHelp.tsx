"use client";
import "@almash/kit/bug-report/bug-report.css";
import "@almash/kit/guide-me/guide-me.css";
import { BugReportButton } from "@almash/kit/bug-report/button";
import { GuideMe } from "@almash/kit/guide-me/coach";
import { staffUploads } from "@/features/uploads/queue";
import { FLOWS } from "./flows";

// The staff header's help (0060, as the Almash site has it): Guide me and Report a bug (the button is also copied above any
// open pop-up, and is a left-edge tab on a phone: kit bug-report.css under 48rem).
const BASES = [""];
const BTN = "font-subheading text-xs uppercase tracking-widest border border-white/60 px-3 py-2 hover:border-brand-red hover:text-brand-red transition-colors duration-200";
export function StaffHelp({ role }: { role: string }) {
  return (
    <span className="flex flex-wrap items-center gap-2">
      <GuideMe flows={FLOWS} portal="staff" admin={role === "admin"} functions={[role]} bases={BASES} buttonClass={BTN} quietClass={BTN} />
      <BugReportButton uploads={staffUploads} portal="staff" mineHref="/staff/bug-reports" buttonClass={BTN} primaryClass="h-11 px-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs" />
    </span>
  );
}

/** The customer's Guide me in the account portal (their workflows only; the run is kept for the signed-in customer). */
export function AccountHelp() {
  return <GuideMe flows={FLOWS} portal="account" people="customer" bases={BASES} endpoint="/api/guide-me?as=customer" buttonClass="font-body text-sm underline hover:text-brand-red" quietClass="font-body text-sm underline" />;
}
