import { channelApi } from '@/server/channel';

export const dynamic = 'force-dynamic';
// One product of the channel API by its slug.
export async function GET(req: Request, ctx: { params: Promise<{ slug: string }> }) {
  const { slug } = await ctx.params;
  if (!/^[a-z0-9-]{2,120}$/.test(slug)) return new Response(JSON.stringify({ ok: false, message: 'No product has that slug.' }), { status: 404, headers: { 'content-type': 'application/json' } });
  return channelApi(req, slug);
}
