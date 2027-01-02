import { robotsTxt } from '@almash/kit/seo';
import { headers } from 'next/headers';
import { SITE } from '@/lib/site-seo';
import { isRootHost } from '@/lib/hosts';

// Private trees closed, the sitemaps listed, the small one with our own pages first (platform REQ-155); a staging site is closed to every crawler.
export const dynamic = 'force-dynamic';
export async function GET() {
  // a print shop's store: its pages carry noindex (they share the catalogue); no sitemap and no other site named
  const h = await headers();
  if (!isRootHost(h.get('x-forwarded-host') ?? h.get('host') ?? '', process.env.ROOT_DOMAIN ?? 'zillions.ink')) {
    return new Response('User-agent: *\nAllow: /\n', { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
  }
  return new Response(robotsTxt({ origin: SITE.origin, allow: ['/shops'], sitemaps: ['/sitemaps/own.xml', '/sitemap.xml', '/sitemap-shops.xml'], privatePaths: ['/cart', '/checkout', '/order', '/invoice/', '/review/', '/link-expired', '/q/', '/sizes/', '/gift-cards', '/files', '/sign', '/document/', '/meet/', '/calendar/', '/unsubscribe', '/shop', '/pay/', '/po/', '/partner/', '/partner-feed/', '/partner-widget/', '/r/', '/investor'], closed: process.env.APP_ENV === 'staging' }),
    { headers: { 'content-type': 'text/plain; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}
