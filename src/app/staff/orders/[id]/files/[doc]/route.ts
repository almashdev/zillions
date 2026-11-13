import { currentStaff, door } from '@/server/session';
import { serveStored } from '@/server/storage';

// A document of an order (proof files, signed approvals) for any signed-in staff role; the database checks the file
// belongs to the order.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string; doc: string }> }) {
  const staff = await currentStaff();
  if (!staff) return new Response('Sign in again to continue.', { status: 401 });
  const { id, doc } = await ctx.params;
  if (!/^[0-9a-f-]{36}$/.test(id) || !/^[0-9a-f-]{36}$/.test(doc)) return new Response('Not found', { status: 404 });
  try { return serveStored(await door(staff, 'staff_read', 'order_document', { order_id: id, id: doc })); }
  catch { return new Response('Not found', { status: 404 }); }
}
