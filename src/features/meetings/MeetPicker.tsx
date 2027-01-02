"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import { sameClock, slotDay, slotsByDay, slotTime, TORONTO, type MeetPage } from "./words";

const input = "h-11 px-3 border border-brand-grey-dark font-body text-base bg-white w-full";
const red = "min-h-11 px-5 bg-brand-red text-white font-subheading font-semibold uppercase tracking-widest text-sm disabled:opacity-60";
const plain = "min-h-11 px-5 border border-brand-black font-subheading font-semibold uppercase tracking-widest text-sm disabled:opacity-60";
const nothing = () => () => {};
const ownZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || TORONTO;
const full = (at: string, tz: string) => `${slotDay(at, tz)}, ${slotTime(at, tz)}`;

/** The times that are available, in the visitor's own time with Toronto's beside it when they differ. */
export function MeetPicker({ token, m }: { token: string; m: MeetPage }) {
  const router = useRouter(), tz = useSyncExternalStore(nothing, ownZone, () => TORONTO);
  const [shown, setShown] = useState(7), [picked, setPicked] = useState(""), [moving, setMoving] = useState(false), [ending, setEnding] = useState(false), [busy, setBusy] = useState(false), [said, setSaid] = useState<{ ok: boolean; text: string } | null>(null);
  const form = useRef<HTMLFormElement>(null);
  useEffect(() => { if (picked) form.current?.scrollIntoView({ block: "nearest" }); }, [picked]);
  const booked = m.state === "booked" && m.booking, days = slotsByDay(m.slots, tz), picking = !booked || moving;
  async function send(body: Record<string, unknown>) {
    setBusy(true); setSaid(null);
    try {
      const r = (await (await fetch("/api/meet", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, ...body }) })).json()) as { ok: boolean; message?: string };
      setSaid({ ok: r.ok, text: r.message ?? (r.ok ? "Done." : "That did not work. Try again.") });
      if (r.ok) { setPicked(""); setMoving(false); setEnding(false); } else if (body.starts_at) setPicked("");
      router.refresh();   // a time another person took leaves the list
    } catch { setSaid({ ok: false, text: "You seem to be offline. Try again in a moment." }); }
    setBusy(false);
  }
  return (
    <div className="font-body flex flex-col gap-6">
      {booked && <div className="bg-white border border-brand-grey-dark p-5" data-testid="meet-booked">
        <p className="text-xl font-semibold mb-1">{full(booked.starts_at, tz)}</p>
        {!sameClock(booked.starts_at, tz) && <p className="text-sm mb-1">{full(booked.starts_at, TORONTO)} in Toronto</p>}
        <p>{m.with} calls you at {booked.phone}.</p>
        {!moving && !ending && <div className="flex flex-wrap gap-3 mt-4"><button type="button" className={plain} onClick={() => { setMoving(true); setSaid(null); }}>Pick another time</button><button type="button" className={plain} onClick={() => { setEnding(true); setSaid(null); }}>Cancel the call</button></div>}
        {ending && <form className="mt-4 flex flex-col gap-3" onSubmit={(e) => { e.preventDefault(); void send({ do: "cancel", why: new FormData(e.currentTarget).get("why") }); }}>
          <label>Why (optional)<br /><input name="why" maxLength={300} autoComplete="off" className={input} /></label>
          <div className="flex flex-wrap gap-3"><button className={red} disabled={busy}>Yes, cancel the call</button><button type="button" className={plain} onClick={() => setEnding(false)}>Keep it</button></div>
        </form>}
      </div>}
      {m.cancelled && !booked && <p>Your last call was cancelled. Pick another time if you like.</p>}
      <p role="status" aria-live="polite" className={said ? `border p-3 ${said.ok ? "border-brand-black" : "border-brand-red text-brand-red"}` : "sr-only"}>{said?.text}</p>
      {picking && (days.length === 0 ? <p className="adm-empty">No time is available right now. Reply to the email the link came with, and {m.with} finds one with you.</p> : <section aria-labelledby="times">
        <h2 id="times" className="text-2xl mb-1">{booked ? "Pick the new time" : "Pick a time"}</h2>
        <p className="text-sm mb-4">{sameClock(m.slots[0]!, tz) ? "Toronto time." : `In your own time (${tz.split("/").pop()!.replaceAll("_", " ")}). Toronto time stands below each one.`}</p>
        <div className="flex flex-col gap-5" data-testid="meet-slots">{days.slice(0, shown).map((d) => <div key={d.day} role="group" aria-label={d.day}><h3 className="font-semibold mb-2">{d.day}</h3><div className="flex flex-wrap gap-2">{d.slots.map((s) => (
          <button key={s} type="button" aria-pressed={picked === s} onClick={() => { setPicked(s); setSaid(null); }} className={`min-h-11 min-w-24 px-3 py-1 border text-sm ${picked === s ? "bg-brand-black text-white border-brand-black" : "bg-white border-brand-grey-dark hover:border-brand-red"}`}>{slotTime(s, tz)}{!sameClock(s, tz) && <span className="block text-xs">{slotTime(s, TORONTO)} Toronto</span>}</button>))}</div>
        {d.slots.includes(picked) && <form ref={form} className="mt-4 border-t border-brand-grey-dark pt-5 flex flex-col gap-4" onSubmit={(e) => { e.preventDefault(); const f = new FormData(e.currentTarget); void send({ starts_at: picked, phone: f.get("phone"), note: f.get("note"), tz }); }}>
          <p className="text-lg font-semibold">{full(picked, tz)}</p>
          <label>Your phone number<br /><input name="phone" type="tel" required autoComplete="tel" maxLength={40} defaultValue={booked ? booked.phone : m.phone ?? ""} className={input} /></label>
          <label>Anything we should know (optional)<br /><textarea name="note" maxLength={500} rows={3} defaultValue={booked ? booked.note ?? "" : ""} className={`${input} h-24 py-2`} /></label>
          <div><button className={red} disabled={busy}>{busy ? "One moment" : booked ? "Move the call" : "Book the call"}</button></div>
        </form>}</div>)}</div>
        {days.length > shown && <p className="mt-4"><button type="button" className={plain} onClick={() => setShown(days.length)}>Show later days</button></p>}
        {moving && <p className="mt-4"><button type="button" className="underline min-h-11" onClick={() => { setMoving(false); setPicked(""); }}>Keep the time I have</button></p>}
      </section>)}
    </div>
  );
}
