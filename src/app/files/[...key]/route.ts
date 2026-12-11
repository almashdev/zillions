import { ownFile } from '@/server/storage';

// Private files. The key is an unguessable id made by the server; raster previews show inline, everything else (PDF,
// EPS, PSD and above all SVG) is a download with a sandboxing policy, so an uploaded file never runs in the site's origin.
export async function GET(_req: Request, ctx: { params: Promise<{ key: string[] }> }) {
  return ownFile((await ctx.params).key.join('/'));
}
