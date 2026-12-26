import { sitemapIndex } from '@almash/kit/seo';
import { guarded } from '@/lib/sitemap-guard';
import { SITE } from '@/lib/site-seo';

// REQ-028, REQ-112: the pages of the places. One page a place is indexed, its hub; everything else in a place is served and linked.
export const dynamic = 'force-dynamic';
export const GET = () => guarded(async () =>
  new Response(sitemapIndex(SITE.origin, [{ path: '/sitemaps/hubs.xml' }]), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } }), '/sitemap-places.xml');
