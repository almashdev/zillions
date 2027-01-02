import { dayClockTo, torontoAt } from "@almash/kit/time";

// Dates and times written the same way by the server and by every browser (Toronto time, Intl's numbers, our words),
// so a page never fails to hydrate on a date (ported from the reference platform's Release 46). No Intl words: their spacing and
// abbreviations change with the ICU version.
const MONTH = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
/** "Nov 8, 3:05 p.m." in Toronto time. */
export const dayClock = (iso: string) => dayClockTo(iso);
/** "November 8, 2026": the Toronto date of an instant, or a calendar date as written ("2026-11-08"). */
export function longDay(iso: string): string {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (m) return `${MONTH[Number(m[2]) - 1]} ${Number(m[3])}, ${m[1]}`;
  const p = torontoAt(iso);
  return p ? `${MONTH[p.month - 1]} ${p.day}, ${p.year}` : "";
}
/** "November 2026" of a date or a month as written ("2026-11-08", "2026-11"). */
export const longMonth = (d: string): string => `${MONTH[Number(d.slice(5, 7)) - 1] ?? ""} ${d.slice(0, 4)}`.trim();
/** Today in Toronto, as a form keeps a day ("2026-11-08"), or so many days from it. */
export const torontoDay = (plus = 0): string => { const d = new Date(`${new Intl.DateTimeFormat("en-CA", { timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())}T12:00:00Z`); d.setUTCDate(d.getUTCDate() + plus); return d.toISOString().slice(0, 10); };
