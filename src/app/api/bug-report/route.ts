import { bugPicture, bugReport } from '@/server/bug-report';
import { currentStaff } from '@/server/session';

// Report a bug (0060): POST what a BugReportButton sends, the report or one picture ahead of it. GET ?id=<report>&n=<i>: one picture (src/server/bug-report.ts).
export const dynamic = 'force-dynamic';

export const POST = async (req: Request) => bugReport(req, await currentStaff());

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams, staff = await currentStaff();
  if (!staff) return new Response('Sign in again.', { status: 401, headers: { 'cache-control': 'private, no-store' } });
  return bugPicture(staff, q.get('id') ?? '', Number(q.get('n') ?? 0));
}
