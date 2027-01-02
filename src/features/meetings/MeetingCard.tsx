import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { Card } from "@/features/staff/kit";
import { read, whenEnd } from "@/features/staff/need";
import type { Staff } from "@/server/session";
import { CALL_STATE, type MeetingOf } from "./words";

const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white w-full";

/** On a lead and on a print shop: send a link to pick a time for a call, and see what they picked. */
export async function MeetingCard({ staff, about, topic }: { staff: Staff; about: { lead_id: string } | { shop_id: string }; topic: string }) {
  const m = await read<MeetingOf>(staff, "staff_read", "meeting_of", about);
  if (!m) return null;
  const call = m.link?.call, booked = call?.state === "booked";
  return (
    <Card title="Call by appointment" id="call" testId="meeting-card">
      {m.link && <p className="font-body text-sm mb-3">{call ? <><strong>{CALL_STATE[call.state]}:</strong> {call.when}, with {m.link.with}. <Link href={`/staff/meetings?on=${call.id}`} className="underline">Open the call</Link></> : m.link.open ? `${m.link.mine ? "Your" : `${m.link.with}'s`} link went out ${whenEnd(m.link.sent_at)} They have not picked a time yet.` : "The last link ended and no time was picked."}</p>}
      {!booked && (m.hours_set ? <Act action="meeting_act" label="Email a link to pick a time" tone="plain" fields={{ do: "invite", ...about }} done="Sent.">
        <label className="font-body text-sm basis-full">What the call is about (they read it)<br /><input name="topic" required minLength={3} maxLength={120} defaultValue={topic} autoComplete="off" className={input} /></label>
      </Act> : <p className="font-body text-sm">Set your hours under <Link href="/staff/meetings" className="underline">Calls and calendar</Link>, then send a link here.</p>)}
    </Card>
  );
}
