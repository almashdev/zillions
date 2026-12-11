import { currentStaff } from '@/server/session';
import { STAFF_FILES } from '@/server/staff-files';

// A ledger view for the accountant, as CSV or PDF (src/server/staff-files.ts, shared with the native app). Nothing is cached.
export const dynamic = 'force-dynamic';
export async function GET(req: Request) {
  const staff = await currentStaff();
  return staff ? STAFF_FILES.accounting_export!(staff, Object.fromEntries(new URL(req.url).searchParams)) : new Response('Not found', { status: 404 });
}
