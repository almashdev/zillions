import { urlset } from '@almash/kit/seo';
import { basePaths } from '@/lib/seo/shops';
import { earnedUrls } from '@/server/earned';
import { guarded } from '@/lib/sitemap-guard';
import { SITE } from '@/lib/site-seo';

// REQ-082: one file of the print shops' sitemap: base.xml (the hub and every method and angle) and the pages people found in search (REQ-112).
export const dynamic = 'force-dynamic';
const EPOCH = '2026-12-06';
export const GET = (_req: Request, { params }: { params: Promise<{ file: string }> }) => guarded(async () => {
  const name = (await params).file; const headers = { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' };
  if (name === 'base.xml') return new Response(urlset(SITE.origin, ['/shops', ...basePaths()].map((path): { path: string; lastmod?: string } => ({ path, lastmod: EPOCH })).concat((await earnedUrls('shops').catch(() => [])).map((path) => ({ path })))), { headers });
  return new Response('Not found', { status: 404 });
}, '/shops-sitemaps');
