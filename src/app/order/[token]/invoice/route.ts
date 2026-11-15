import { call } from '@/server/db';
import { invoiceResponse, type Invoice } from '@/lib/invoice';

export const dynamic = 'force-dynamic';
// The customer's invoice as a PDF, by the order's own long token only (the link in the receipt and on the order page).
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  const inv = /^[0-9a-f]{48}$/.test(token) ? await call<Invoice | null>('order_invoice_by_token', token) : null;
  return inv ? invoiceResponse(inv) : new Response('Not found', { status: 404 });
}
