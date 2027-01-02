import { notFound } from "next/navigation";
import { InboxPanel } from "@/features/staff/ClientPanels";
import "@almash/kit/inbox/inbox.css";
import { PageHead } from "@/features/staff/kit";
import { needStaff } from "@/features/staff/need";
import { INBOX_SUBJECT } from "@/server/inbox";

export const metadata = { title: "Inbox" };

// One conversation for each person (0226, kit inbox): chats, emails, requests and the texts we sent. Who waits comes first.
export default async function StaffInbox() {
  const staff = await needStaff();
  if (!["admin", "sales", "support"].includes(staff.role)) notFound();
  return (<><PageHead title="Inbox" purpose="Chats, emails and requests of one person together. Who waits for an answer comes first." /><InboxPanel subject={INBOX_SUBJECT} /></>);
}
