import { urlset } from '@almash/kit/seo';
import { sitemapUrls } from '@/server/sitemap';
import { SITE } from '@/lib/site-seo';

export const dynamic = 'force-dynamic';
export async function GET() {
  return new Response(urlset(SITE.origin, await sitemapUrls()), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
