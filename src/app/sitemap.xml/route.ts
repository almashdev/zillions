import { urlset } from '@almash/kit/seo';
import { sitemapUrls } from '@/server/sitemap';
import { guarded } from '@/lib/sitemap-guard';
import { SITE } from '@/lib/site-seo';

export const dynamic = 'force-dynamic';
export const GET = () => guarded(async () =>
  new Response(urlset(SITE.origin, await sitemapUrls()), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } }), '/sitemap.xml');
