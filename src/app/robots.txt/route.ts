import { robotsTxt } from '@almash/kit/seo';
import { SITE } from '@/lib/site-seo';

// Private trees closed, the sitemap listed; a staging site is closed to every crawler.
export const dynamic = 'force-dynamic';
export function GET() {
  return new Response(robotsTxt({ origin: SITE.origin, sitemaps: ['/sitemap.xml'], privatePaths: ['/cart', '/checkout', '/order', '/q', '/files', '/sign', '/unsubscribe', '/og', '/shop', '/po/'], closed: process.env.APP_ENV === 'staging' }),
    { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
