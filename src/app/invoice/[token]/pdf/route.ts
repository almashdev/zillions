import { writtenInvoiceResponse } from '@/features/money/written-invoice';
import { invoiceByToken } from '@/server/invoices';

export const dynamic = 'force-dynamic';
// The same invoice as a PDF, by its own long token only.
export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const i = await invoiceByToken((await ctx.params).token);
  return i ? writtenInvoiceResponse(i) : new Response('Not found', { status: 404 });
}
