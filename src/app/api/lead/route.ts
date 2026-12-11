import { dbRefusal, body, humanCheck, json, refuse, str, tooMany } from '@/server/http';
import { allowed } from '@/server/session';
import { makeLead } from '@/server/leads';

// Every public form (quote request, contact, print shop application, partner application) makes a lead here. The database lists what is
// missing in plain words; the form shows that list beside Send and keeps what was typed.
export async function POST(req: Request) {
  if (!(await allowed('lead', 6, '10 minutes'))) return tooMany();
  const b = await body(req);
  if (!b) return refuse('The form could not be read. Reload the page and try again.');
  if (str(b.website, 100)) return json({ ok: true });   // the hidden field only bots fill
  if (!(await humanCheck(b.turnstile, req))) return refuse('Please confirm you are a person and send again.');
  try { const r = await makeLead(b, 'website'); return json(r.body, r.status); }
  catch (e) { return dbRefusal(e); }
}
