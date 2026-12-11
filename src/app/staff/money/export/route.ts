import { currentStaff } from '@/server/session';
import { STAFF_FILES } from '@/server/staff-files';

export const dynamic = 'force-dynamic';
// The month's statement or its expenses as CSV, for the bookkeeper (src/server/staff-files.ts, shared with the native app).
export async function GET(req: Request) {
  const staff = await currentStaff();
  return staff ? STAFF_FILES.money_export!(staff, Object.fromEntries(new URL(req.url).searchParams)) : new Response('Not found', { status: 404 });
}
