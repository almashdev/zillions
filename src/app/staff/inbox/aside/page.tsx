import Link from "next/link";
import { notFound } from "next/navigation";
import { MailAside } from "@almash/kit/mail-in/MailAside";
import type { MailRow } from "@almash/kit/mail-in/MailList";
import { PageHead } from "@/features/staff/kit";
import { needStaff, read, when } from "@/features/staff/need";
import { mailIsCustomer } from "@/server/staff-actions";

export const metadata = { title: "Emails set aside" };
const look = { list: "flex flex-col gap-4 font-body text-sm", row: "bg-white border border-brand-grey-dark p-5 min-w-0", warn: "label-red mb-1", title: "font-semibold text-base", note: "text-brand-black/70", body: "my-3", main: "mt-3 h-11 px-4 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-xs disabled:opacity-60", empty: "font-body" };

// The emails the filter took for a machine, a seller or too many (0236, kit mail-in): with the reason, and one button for a customer among them.
export default async function StaffMailAside({ searchParams }: { searchParams: Promise<{ before?: string }> }) {
  const staff = await needStaff(), sp = await searchParams, before = Date.parse(sp.before ?? "");
  const rows = await read<MailRow[]>(staff, "staff_read", "mail_aside", Number.isNaN(before) ? {} : { before: sp.before });
  if (!rows) notFound();
  return (
    <>
      <p className="font-body text-sm mb-3"><Link href="/staff/inbox" className="underline">Inbox</Link></p>
      <PageHead title="Emails set aside" purpose="A customer among them becomes a lead with one press." />
      <MailAside rows={rows} time={when} customer={mailIsCustomer} look={look} older={rows.length === 50 ? `/staff/inbox/aside?before=${encodeURIComponent(rows[49]!.at)}` : undefined} />
    </>
  );
}
