import Link from "next/link";
import { notFound } from "next/navigation";
import { InboxPanel } from "@/features/staff/ClientPanels";
import "@almash/kit/inbox/inbox.css";
import { PageHead } from "@/features/staff/kit";
import { InboxReplies } from "@/features/staff/InboxReplies";
import type { Replies } from "@/features/staff/leads";
import { needStaff, read } from "@/features/staff/need";
import { INBOX_SUBJECT } from "@/server/inbox";

export const metadata = { title: "Inbox" };

// One conversation for each person (0226, kit inbox): chats, emails, requests and the texts we sent. Who waits comes first.
export default async function StaffInbox() {
  const staff = await needStaff();
  if (!["admin", "sales", "support"].includes(staff.role)) notFound();
  const saved = (await read<Replies>(staff, "staff_read", "replies"))?.replies.filter((r) => r.about === "any" || r.about === "lead") ?? [];
  return (
    <>
      <PageHead title="Inbox" purpose="Chats, emails and requests of one person together. Who waits for an answer comes first." />
      <p className="font-body text-sm mb-4 flex flex-wrap gap-x-5"><Link href="/staff/follow-ups" className="underline inline-flex items-center min-h-11">Write to everybody who waits</Link>{staff.role !== "sales" && <Link href="/staff/inbox/aside" className="underline inline-flex items-center min-h-11">Emails set aside</Link>}</p>
      <div data-inbox><InboxPanel subject={INBOX_SUBJECT} /></div>
      <InboxReplies replies={saved} />
    </>);
}
