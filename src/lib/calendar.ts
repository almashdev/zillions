// The calendar side of calls by appointment (0248): the file on the emails, and one staff member's private calendar address.
import { buildIcs, icsAttachment, icsEscape, icsFold, icsUtc } from '@almash/kit/src/calendar/ics.ts';

export interface CalendarEntry { uid: string; sequence: number; method: 'REQUEST' | 'CANCEL'; start: string; end: string; title: string; about: string }
const PROD = '-//Zillions//Calls//EN';
const event = (c: CalendarEntry, organizer: { name: string; email: string }, to: string) => ({ method: c.method, uid: c.uid, sequence: c.sequence, start: new Date(c.start), end: new Date(c.end), summary: c.title, description: c.about, organizer, attendee: { email: to }, prodId: PROD });
export const calendarFile = (c: CalendarEntry, organizer: { name: string; email: string }, to: string) => icsAttachment(event(c, organizer, to), c.method === 'CANCEL' ? 'cancelled.ics' : 'invite.ics');
export const calendarText = (c: CalendarEntry, organizer: { name: string; email: string }, to: string) => buildIcs(event(c, organizer, to));

/** One line of the feed: a call with its times, or a day to remember. */
export interface FeedEvent { uid: string; sequence?: number; start?: string; end?: string; day?: string; title: string; about?: string | null; path?: string | null }
const day = (d: string, plus = 0) => { const t = new Date(`${d}T00:00:00Z`); t.setUTCDate(t.getUTCDate() + plus); return t.toISOString().slice(0, 10).replaceAll('-', ''); };
/** The whole calendar of one person, as Google Calendar, Outlook and phones read it from an address. */
export function calendarFeed(name: string, events: FeedEvent[], origin: string, now = new Date()): string {
  const out = ['BEGIN:VCALENDAR', `PRODID:${PROD}`, 'VERSION:2.0', 'CALSCALE:GREGORIAN', 'METHOD:PUBLISH', icsFold(`X-WR-CALNAME:${icsEscape(name)}`), 'X-WR-TIMEZONE:America/Toronto', 'REFRESH-INTERVAL;VALUE=DURATION:PT1H', 'X-PUBLISHED-TTL:PT1H'];
  for (const e of events) {
    const when = e.day ? [`DTSTART;VALUE=DATE:${day(e.day)}`, `DTEND;VALUE=DATE:${day(e.day, 1)}`, 'TRANSP:TRANSPARENT'] : e.start && e.end ? [`DTSTART:${icsUtc(new Date(e.start))}`, `DTEND:${icsUtc(new Date(e.end))}`] : null;
    if (!when) continue;
    const link = e.path ? `${origin}${e.path}` : null;
    out.push('BEGIN:VEVENT', icsFold(`UID:${e.uid}`), `SEQUENCE:${e.sequence ?? 0}`, `DTSTAMP:${icsUtc(now)}`, ...when, icsFold(`SUMMARY:${icsEscape(e.title)}`));
    const about = [e.about, link].filter(Boolean).join('\n');
    if (about) out.push(icsFold(`DESCRIPTION:${icsEscape(about)}`));
    if (link) out.push(icsFold(`URL:${link}`));
    out.push('END:VEVENT');
  }
  return [...out, 'END:VCALENDAR', ''].join('\r\n');
}
