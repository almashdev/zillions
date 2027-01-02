import Link from "next/link";
import { Act } from "@/features/staff/Act";
import { CopyText } from "@/features/meetings/CopyText";
import { Badge, Card, PageHead } from "@/features/staff/kit";
import { Live } from "@/features/staff/Live";
import { needStaff, read } from "@/features/staff/need";
import { CALL_STATE, DAYS, hoursWords, type MeetingsView, type StaffCall } from "@/features/meetings/words";
import { longDay } from "@/lib/clock";
import { env } from "@/server/env";
import { Listed } from "@almash/kit/list/listed";

export const metadata = { title: "Calls and calendar" };
const input = "h-11 px-3 border border-brand-grey-dark font-body text-sm bg-white";

// The calls people picked, the hours they pick from, and the person's own calendar address (0248). Every staff role has it.
export default async function Meetings() {
  const staff = await needStaff();
  const v = (await read<MeetingsView>(staff, "staff_read", "meetings"))!;
  const next = v.calls.filter((c) => c.state === "booked"), rest = v.calls.filter((c) => c.state !== "booked");
  const row = (c: StaffCall) => (
    <li key={c.id} data-row={c.id} className="p-4 font-body text-sm flex flex-col gap-2 break-words">
      <p className="flex flex-wrap items-center gap-3"><Link href={c.url} className="underline font-semibold text-base">{c.who}</Link><Badge s={c.state === "booked" ? "ok" : "withdrawn"}>{CALL_STATE[c.state]}</Badge>{!c.mine && <span>with {c.with}</span>}</p>
      <p><strong>{c.when}</strong>, {c.topic}. Call {c.phone}.</p>
      {c.note && <p>They wrote: {c.note}</p>}
      {c.state === "cancelled" && <p>{c.by === "visitor" ? "They cancelled" : "We cancelled"}{c.why ? `: ${c.why}` : ""}.</p>}
      {c.state === "booked" && c.left && <div><p className="mb-2">{c.with} does not work here any more.</p><Act action="meeting_act" label="Take this call" fields={{ do: "take", id: c.id }} done="It is yours." /></div>}
      {c.state === "booked" && (c.mine || staff.role === "admin") && <details><summary className="underline cursor-pointer min-h-11 flex items-center">Cancel this call</summary><Act action="meeting_act" label="Cancel the call" tone="plain" fields={{ do: "cancel", id: c.id }} done="Cancelled."><label className="basis-full">Why (they read it)<br /><input name="why" required minLength={5} maxLength={300} autoComplete="off" className={`${input} w-full`} /></label></Act></details>}
    </li>);
  const feed = v.feed && `${env.isProduction ? "https://zillions.ink" : env.origin}/calendar/${v.feed}`;
  return (
    <>
      <Live topics={["meetings"]} />
      <PageHead title="Calls and calendar" purpose="People pick a time from your hours. Send them the link from a lead or a print shop." />
      <h2 className="text-2xl mb-3">Next calls</h2>
      {next.length === 0 ? <p className="adm-empty mb-8">No call is booked.</p> : <ul className="bg-white border border-brand-grey-dark divide-y divide-brand-grey-dark mb-8" data-testid="calls">{next.map(row)}</ul>}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start mb-8">
        <Card title="Your hours" id="hours">
          <p className="font-body text-sm mb-3">{hoursWords(v)} Toronto time. Leave a day empty when you take no calls.</p>
          <Act action="meeting_act" label="Save your hours" fields={{ do: "hours" }} done="Saved.">
            <div className="basis-full flex flex-col gap-2 font-body text-sm">{DAYS.map((d, i) => <fieldset key={d} className="flex flex-wrap items-center gap-2"><legend className="sr-only">{d}</legend><span className="basis-full sm:basis-24" aria-hidden="true">{d}</span>
              <input type="time" step={900} name={`from_${i + 1}`} aria-label={`${d} from`} defaultValue={v.hours[i + 1]?.from ?? ""} className={input} /><span>to</span><input type="time" step={900} name={`to_${i + 1}`} aria-label={`${d} to`} defaultValue={v.hours[i + 1]?.to ?? ""} className={input} /></fieldset>)}</div>
          </Act>
          <h3 className="font-body font-bold text-sm mt-6 mb-2">Days you are away</h3>
          {v.days_off.length > 0 && <ul className="flex flex-col gap-2 mb-3 font-body text-sm">{v.days_off.map((d) => <li key={d} className="flex flex-wrap items-center gap-3"><span>{longDay(d)}</span><Act action="meeting_act" label="Open it again" tone="plain" fields={{ do: "on", day: d }} done="Open." /></li>)}</ul>}
          <Act action="meeting_act" label="I am away" tone="plain" fields={{ do: "off" }} done="Saved."><label className="font-body text-sm">Day<br /><input type="date" name="day" required min={v.today} className={input} /></label></Act>
        </Card>
        <Card title="Your calendar" id="calendar" testId="calendar-feed">
          <p className="font-body text-sm mb-3">One private address for Google Calendar, Outlook or your phone. It holds your calls{staff.role === "sales" || staff.role === "admin" || staff.role === "support" ? ", the follow-up days of your leads" : ""}{staff.role === "admin" || staff.role === "production" ? " and the print and ship days of the jobs" : ""}. Your calendar reads it again every few hours.</p>
          {feed ? <>
            <CopyText text={feed} label="Copy the address" />
            <p className="font-body text-sm my-3">In your calendar, choose to add a calendar by its address (from URL) and paste it. Anyone with the address can read it, so keep it to yourself.</p>
            <div className="flex flex-wrap gap-3"><Act action="meeting_act" label="Make a new address" tone="plain" fields={{ do: "feed_new" }} done="Ready." ask="The old address stops working. Make a new one?" /><Act action="meeting_act" label="Turn it off" tone="plain" fields={{ do: "feed_off" }} done="Off." ask="Your calendar stops getting your calls. Turn it off?" /></div>
          </> : <Act action="meeting_act" label="Make my address" fields={{ do: "feed_new" }} done="Ready." />}
        </Card>
      </div>
      {rest.length > 0 && <><h2 className="text-2xl mb-3">Earlier</h2><Listed id="calls-earlier" filters={["Status"]} by={rest.map((c) => ({ Name: c.who, Status: CALL_STATE[c.state], Day: c.starts_at }))}><ul className="bg-white border border-brand-grey-dark divide-y divide-brand-grey-dark">{rest.map(row)}</ul></Listed></>}
    </>
  );
}
