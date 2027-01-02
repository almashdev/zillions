import { currentStaff } from '@/server/session';
import { body, json } from '@/server/http';
import { staffInbox } from '@/server/inbox';

// The inbox of the staff portal: only a signed-in staff member; the database checks the role and the lead (Admin, Sales, Support).
export const dynamic = 'force-dynamic';
export async function POST(req: Request) {
  const staff = await currentStaff();
  if (!staff) return json({ ok: false, error: 'Sign in again.' }, 401);
  const b = await body(req, 90_000);
  if (!b) return json({ ok: false, error: 'That did not work. Try again.' }, 400);
  return json(await staffInbox(staff, b));
}
