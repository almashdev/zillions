import { currentStaff } from '@/server/session';
import { STAFF_FILES } from '@/server/staff-files';

// The dispute kit as a PDF for the card provider (src/server/staff-files.ts, shared with the native app). Never cached.
export const dynamic = 'force-dynamic';
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const staff = await currentStaff();
  return staff ? STAFF_FILES.dispute_kit!(staff, { id: (await params).id }) : new Response('Not found', { status: 404 });
}
