import { sitemapIndex } from '@almash/kit/seo';
import { guarded } from '@/lib/sitemap-guard';
import { SITE } from '@/lib/site-seo';

// REQ-082: the index of the print shops' sitemap, kept apart from the main ones.
export const dynamic = 'force-dynamic';
export const GET = () => guarded(async () =>
  new Response(sitemapIndex(SITE.origin, [{ path: '/shops-sitemaps/base.xml' }]), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } }), '/sitemap-shops.xml');
