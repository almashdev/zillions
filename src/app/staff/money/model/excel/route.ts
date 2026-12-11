import { currentStaff } from '@/server/session';
import { STAFF_FILES } from '@/server/staff-files';

export const dynamic = 'force-dynamic';
// The company model as an Excel workbook: the same run as Money > Model (src/server/staff-files.ts, shared with the native app).
export async function GET() {
  const staff = await currentStaff();
  return staff ? STAFF_FILES.model_excel!(staff, {}) : new Response('Not found', { status: 404 });
}
