import { call } from '@/server/db';
import { serveStored } from '@/server/storage';

// A document of the order for the customer, by the order's own long token only.
export async function GET(_req: Request, ctx: { params: Promise<{ token: string; doc: string }> }) {
  const { token, doc } = await ctx.params;
  if (!/^[0-9a-f]{48}$/.test(token) || !/^[0-9a-f-]{36}$/.test(doc)) return new Response('Not found', { status: 404 });
  return serveStored(await call('order_document_by_token', token, doc));
}
