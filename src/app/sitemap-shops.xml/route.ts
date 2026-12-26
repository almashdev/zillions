import { sitemapIndex } from '@almash/kit/seo';
import { coreFiles } from '@/lib/seo/shops';
import { shopPlaces } from '@/server/shops';
import { guarded } from '@/lib/sitemap-guard';
import { siteData } from '@/server/settings';
import { SITE } from '@/lib/site-seo';

// REQ-082: the index of the print shops' sitemaps, kept apart from the main ones: the base pages, then the core files of 50,000 addresses.
export const dynamic = 'force-dynamic';
export const GET = () => guarded(async () => {
  await siteData();   // the shipping countries decide which places are listed
  const files = [{ path: '/shops-sitemaps/base.xml' }, ...Array.from({ length: coreFiles(shopPlaces()) }, (_, i) => ({ path: `/shops-sitemaps/core-${i + 1}.xml` }))];
  return new Response(sitemapIndex(SITE.origin, files), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}, '/sitemap-shops.xml');
