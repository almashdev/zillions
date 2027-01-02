// Calls by appointment (0248): what staff read, on the site and in the app, and how the page of the visitor groups its times.
export interface StaffCall { id: string; starts_at: string; ends_at: string; when: string; state: "booked" | "past" | "cancelled"; who: string; topic: string; phone: string; note: string | null; why: string | null; by: "visitor" | "staff" | null; mine: boolean; with: string; left: boolean; url: string }
export interface MeetingsView { minutes: number; notice_hours: number; days_ahead: number; today: string; hours: Record<string, { from: string; to: string }>; days_off: string[]; available: number; feed: string | null; calls: StaffCall[] }
export interface MeetingOf { hours_set: boolean; link: { with: string; mine: boolean; sent_at: string; ends: string; open: boolean; call: { id: string; when: string; state: StaffCall["state"] } | null } | null }
export interface MeetPage { with: string; topic: string; name: string | null; phone: string | null; minutes: number; state: "open" | "booked" | "now" | "past" | "gone" | "expired"; cancelled: boolean; booking: { starts_at: string; ends_at: string; phone: string; note: string | null } | null; slots: string[] }
export const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
export const CALL_STATE: Record<StaffCall["state"], string> = { booked: "Booked", past: "Over", cancelled: "Cancelled" };
/** What the hours mean for the person who picks. */
export const hoursWords = (v: Pick<MeetingsView, "minutes" | "notice_hours" | "days_ahead" | "available">) => `Each call is ${v.minutes} minutes. People pick at least ${v.notice_hours} hours ahead and up to ${v.days_ahead} days. ${v.available === 0 ? "No time is available now." : `${v.available} times are available now.`}`;

export const TORONTO = "America/Toronto";
const clock = (at: string, tz: string, opt: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("en-CA", { timeZone: tz, ...opt }).format(new Date(at));
export const slotDay = (at: string, tz: string) => clock(at, tz, { weekday: "long", month: "long", day: "numeric" });
export const slotTime = (at: string, tz: string) => clock(at, tz, { hour: "numeric", minute: "2-digit" });
/** The same wall clock in both places at that moment: then one time is enough. */
export const sameClock = (at: string, tz: string) => slotDay(at, tz) === slotDay(at, TORONTO) && slotTime(at, tz) === slotTime(at, TORONTO);
/** The available times by the visitor's own day, in order. */
export function slotsByDay(slots: string[], tz: string): Array<{ day: string; slots: string[] }> {
  const out: Array<{ day: string; slots: string[] }> = [];
  for (const s of slots) { const day = slotDay(s, tz), last = out.at(-1); if (last?.day === day) last.slots.push(s); else out.push({ day, slots: [s] }); }
  return out;
}
