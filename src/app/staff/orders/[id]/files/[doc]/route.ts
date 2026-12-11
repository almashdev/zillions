import { currentStaff } from '@/server/session';
import { STAFF_FILES } from '@/server/staff-files';

// A document of an order (proof files, signed approvals) for any signed-in staff role (src/server/staff-files.ts, shared with the native app).
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; doc: string }> }) {
  const staff = await currentStaff();
  if (!staff) return new Response('Sign in again to continue.', { status: 401 });
  const { id, doc } = await ctx.params;
  return STAFF_FILES.order_document!(staff, { order_id: id, id: doc });
}
