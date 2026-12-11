import { currentStaff } from '@/server/session';
import { STAFF_FILES } from '@/server/staff-files';

// A quality check photo for staff (src/server/staff-files.ts, shared with the native app).
export const dynamic = 'force-dynamic';
export async function GET(_req: Request, { params }: { params: Promise<{ photo: string }> }) {
  const staff = await currentStaff();
  return staff ? STAFF_FILES.qc_photo!(staff, { id: (await params).photo }) : new Response('Not found', { status: 404 });
}
