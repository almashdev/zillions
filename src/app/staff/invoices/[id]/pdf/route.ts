import { currentStaff } from '@/server/session';
import { STAFF_FILES } from '@/server/staff-files';

export const dynamic = 'force-dynamic';
// The staff copy of an invoice without an order, a draft too.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const staff = await currentStaff();
  return staff ? STAFF_FILES.written_invoice!(staff, { id: (await ctx.params).id }) : new Response('Not found', { status: 404 });
}
