import { supplierPhoto } from '@/server/supplier-photo';

// A product photo the supplier hosts, from our own address (img-src 'self'). The address is made by app.product_json.
export async function GET(_req: Request, ctx: { params: Promise<{ slug: string; hash: string }> }) {
  const { slug, hash } = await ctx.params;
  const p = await supplierPhoto(slug, hash);
  if (!p) return new Response('Not found', { status: 404, headers: { 'cache-control': 'public, max-age=300' } });
  return new Response(Buffer.from(p.body), { headers: { 'content-type': p.contentType, 'cache-control': 'public, max-age=2592000, immutable', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" } });
}
