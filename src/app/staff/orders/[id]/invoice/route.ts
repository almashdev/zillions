import { invoiceResponse, type Invoice } from '@/lib/invoice';
import { currentStaff, door } from '@/server/session';

export const dynamic = 'force-dynamic';
// The staff copy of a customer's invoice, the same PDF the customer gets.
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const staff = await currentStaff();
  const { id } = await ctx.params;
  if (!staff || !/^[0-9a-f-]{36}$/.test(id)) return new Response('Not found', { status: 404 });
  const inv = await door<Invoice | null>(staff, 'staff_read', 'order_invoice', { id });
  return inv ? invoiceResponse(inv) : new Response('Not found', { status: 404 });
}
