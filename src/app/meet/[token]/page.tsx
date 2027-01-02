import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PlainLayout } from "@/features/layout/PlainLayout";
import { MeetPicker } from "@/features/meetings/MeetPicker";
import type { MeetPage } from "@/features/meetings/words";
import { call } from "@/server/db";
import { allowed } from "@/server/session";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pick a time for a call", robots: { index: false, follow: false }, referrer: "no-referrer" };
const Frame = ({ title, lead, children }: { title: string; lead: string; children?: React.ReactNode }) => (
  <PlainLayout><div className="max-w-3xl mx-auto px-4 py-10"><h1 className="font-display text-4xl sm:text-5xl tracking-widest mb-3 break-words">{title}</h1><p className="font-body mb-6">{lead}</p>{children}</div></PlainLayout>
);
const Help = () => <p className="font-body">Reply to the email it came with, or <Link href="/contact" className="underline">write to us</Link>.</p>;

/** Pick, move or cancel a call by its private link (0237). No account is needed. */
export default async function MeetPageView({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!/^[0-9a-f]{48}$/.test(token)) notFound();
  if (!(await allowed("meet_page", 60, "1 hour"))) return <Frame title="Wait a little" lead="This page was opened too many times in the last hour. Try again later." />;
  const m = await call<MeetPage | null>("meeting_page", token);
  if (!m || m.state === "gone") return <Frame title="This link does not work" lead="It is not complete, or it was replaced by a newer one."><Help /></Frame>;
  if (m.state === "expired") return <Frame title="This link has ended" lead="The time to pick a call is over."><Help /></Frame>;
  if (m.state === "past") return <Frame title="This call is over" lead={`Your call with ${m.with} has taken place.`}><Help /></Frame>;
  if (m.state === "now") return <Frame title="Your call is about to start" lead={`${m.with} calls you at ${m.booking?.phone ?? ""}. It can no longer be moved here.`}><Help /></Frame>;
  return (
    <Frame title={m.state === "booked" ? "Your call is booked" : `A call with ${m.with}`} lead={`About: ${m.topic}. ${m.minutes} minutes, by phone.`}>
      <MeetPicker token={token} m={m} />
    </Frame>
  );
}
