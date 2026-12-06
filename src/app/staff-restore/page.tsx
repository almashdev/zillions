import type { Metadata } from "next";
import Link from "next/link";
import { SelfForm } from "@/features/r48/SelfForm";
import { askRestore } from "@/server/r48-actions";
import { suspendedStaffId } from "@/server/session";
import "@/features/staff/portal.css";

export const metadata: Metadata = { title: "Ask for staff access back | Zillions", robots: { index: false, follow: false } };
export const dynamic = "force-dynamic";

// A suspended staff member lands here from the portal or from the email: one field, one button. An Admin restores access.
export default async function StaffRestore() {
  const id = await suspendedStaffId();
  return (
    <main className="min-h-screen bg-brand-grey flex items-start justify-center px-4 py-12 font-body">
      <div className="bg-white border border-brand-grey-dark border-t-4 border-t-brand-red p-6 w-full max-w-lg min-w-0">
        <h1 className="font-display text-4xl tracking-widest mb-3">Your access is paused</h1>
        {id ? (<>
          <p className="mb-2">Staff access pauses after several days without opening the portal, so an unused account cannot be misused.</p>
          <p className="mb-5">Say in a few words why you were away. An Admin restores your access and you get an email.</p>
          <SelfForm run={askRestore} label="Ask for access back"><label>Why you were away<br /><textarea name="note" required minLength={5} maxLength={500} rows={3} enterKeyHint="send" className="w-full p-3 border border-brand-grey-dark bg-white" /></label></SelfForm>
        </>) : (<>
          <p className="mb-5">Sign in first, so we know who is asking. If your access is paused, this page opens again by itself.</p>
          <Link data-bm="sm" href="/sso/start?next=/staff" className="inline-flex items-center min-h-11 px-5 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs">Sign in</Link>
        </>)}
      </div>
    </main>
  );
}
