import { staffAction } from '@almash/kit/chat';
import { currentStaff } from '@/server/session';
import { body, json } from '@/server/http';
import { staffChatDb } from '@/server/chat';

// The staff side: only a signed-in staff member; the database function checks the role (Admin, Sales, Support).
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const staff = await currentStaff();
  if (!staff) return json({ ok: false, error: 'sign_in' }, 401);
  const b = await body(req, 20_000);
  if (!b) return json({ ok: false, error: 'bad_request' }, 400);
  return json(await staffAction(staffChatDb, staff.id, b));
}
