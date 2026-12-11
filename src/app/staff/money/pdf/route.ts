import { currentStaff } from '@/server/session';
import { STAFF_FILES } from '@/server/staff-files';

export const dynamic = 'force-dynamic';
// The month's company statement as a PDF (src/server/staff-files.ts, shared with the native app).
export async function GET(req: Request) {
  const staff = await currentStaff();
  return staff ? STAFF_FILES.money_pdf!(staff, Object.fromEntries(new URL(req.url).searchParams)) : new Response('Not found', { status: 404 });
}
