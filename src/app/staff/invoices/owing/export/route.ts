import { currentStaff } from '@/server/session';
import { STAFF_FILES } from '@/server/staff-files';

export const dynamic = 'force-dynamic';
// Who owes, as CSV: one line for each open order and invoice.
export async function GET() {
  const staff = await currentStaff();
  return staff && staff.role !== 'production' ? STAFF_FILES.invoices_owing!(staff, {}) : new Response('Not found', { status: 404 });
}
