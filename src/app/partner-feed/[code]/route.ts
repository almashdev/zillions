import { feedOf } from '@/server/channel';

export const revalidate = 300;
// A partner's product feed: the catalogue with from-prices and links that credit the partner. Readable from any site.
export async function GET(_req: Request, ctx: { params: Promise<{ code: string }> }) {
  const f = await feedOf((await ctx.params).code);
  if (!f) return new Response(JSON.stringify({ ok: false, message: 'No feed here.' }), { status: 404, headers: { 'content-type': 'application/json', 'x-robots-tag': 'noindex' } });
  return new Response(JSON.stringify({ ok: true, ...f, count: f.products.length }), {
    headers: { 'content-type': 'application/json; charset=utf-8', 'access-control-allow-origin': '*', 'cache-control': 'public, max-age=300', 'x-robots-tag': 'noindex' } });
}
