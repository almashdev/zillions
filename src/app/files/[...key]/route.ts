import { files, isOwnKey } from '@/server/storage';

// Private files. The key is an unguessable id made by the server; raster previews show inline, everything else (PDF,
// EPS, PSD and above all SVG) is a download with a sandboxing policy, so an uploaded file never runs in the site's origin.
export async function GET(_req: Request, ctx: { params: Promise<{ key: string[] }> }) {
  const key = (await ctx.params).key.join('/');
  if (!isOwnKey(key)) return new Response('Not found', { status: 404 });
  const f = await files().get(key);
  if (!f) return new Response('Not found', { status: 404 });
  const inline = f.contentType === 'image/png' || f.contentType === 'image/jpeg';
  return new Response(Buffer.from(f.body), { headers: {
    'content-type': inline ? f.contentType : 'application/octet-stream', 'content-disposition': inline ? 'inline' : `attachment; filename="artwork.${key.split('.').pop()}"`,
    'cache-control': 'private, max-age=3600', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" } });
}
