import { ChatInbox } from "@/features/staff/ClientPanels";
import "@almash/kit/chat/chat.css";
import { PageHead } from "@/features/staff/kit";
import { needStaff } from "@/features/staff/need";

export const metadata = { title: "Live chat" };

// Visitors who chat on the site. The assistant answers first; a chat that needs a person waits here and alerts Admin,
// Sales and Support. Staff take it, reply, hand it back, add a note only staff see, and close it.
export default async function StaffChat() {
  await needStaff();
  return (<><PageHead title="Live chat" purpose="Visitors chatting with the site. Chats that need a person come first. It refreshes by itself." /><ChatInbox /></>);
}
