import { call } from '@/server/db';
import { body, dbRefusal, json, refuse, str, tooMany } from '@/server/http';
import { allowed } from '@/server/session';

// The person who got the link picks, moves or cancels their call (0237). The database checks the link and the time: two people never
// get the same one.
export async function POST(req: Request) {
  if (!(await allowed('meet', 20, '10 minutes'))) return tooMany();
  const b = await body(req, 4000), token = str(b?.token, 64) ?? '';
  if (!b || !/^[0-9a-f]{48}$/.test(token)) return refuse('This page could not be read. Reload it and try again.');
  try {
    if (b.do === 'cancel') { await call('meeting_cancel', token, str(b.why, 300) ?? null); return json({ ok: true, message: 'The call is cancelled. We emailed you, and it leaves your calendar.' }); }
    await call('meeting_book', token, { starts_at: str(b.starts_at, 40), phone: str(b.phone, 40), note: str(b.note, 500), tz: str(b.tz, 60) });
    return json({ ok: true, message: 'It is booked. We emailed you the details and a calendar entry.' });
  } catch (e) { return dbRefusal(e); }
}
