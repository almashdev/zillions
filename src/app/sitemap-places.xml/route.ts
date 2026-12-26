import { sitemapIndex } from '@almash/kit/seo';
import { coreFiles } from '@/lib/seo/localized';
import { guarded } from '@/lib/sitemap-guard';
import { siteData } from '@/server/settings';
import { SITE } from '@/lib/site-seo';

// REQ-028: the indexed core scope (every base page in Canada, its provinces and territories, and Ontario's municipalities),
// listed as files of 50,000 addresses. The files are computed from the tables when asked for; nothing is stored.
export const dynamic = 'force-dynamic';
export const GET = () => guarded(async () => {
  await siteData();   // the shipping countries decide which places are listed
  const files = [{ path: '/sitemaps/hubs.xml' }, ...Array.from({ length: coreFiles() }, (_, i) => ({ path: `/sitemaps/core-${i + 1}.xml` }))];
  return new Response(sitemapIndex(SITE.origin, files), { headers: { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' } });
}, '/sitemap-places.xml');
