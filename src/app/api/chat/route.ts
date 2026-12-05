import { visitorAction } from '@almash/kit/chat';
import { allowed } from '@/server/session';
import { body, json, tooMany } from '@/server/http';
import { visitorDeps } from '@/server/chat';

// The visitor's side of the live chat (kit chat server). One JSON request in: open, poll, typing, send, contact, person.
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const b = await body(req, 20_000);
  if (!b) return json({ ok: false, error: 'bad_request' }, 400);
  if (!(await allowed('chat', b.action === 'poll' || b.action === 'typing' ? 120 : 30, '1 minute'))) return tooMany();
  return json(await visitorAction(visitorDeps, b));
}
