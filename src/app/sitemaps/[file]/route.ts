import { urlset } from '@almash/kit/seo';
import { fileResponse, SITEMAP_HEADERS, sitemapLane } from '@almash/kit/src/seo/page-files.ts';
import { gridParts } from '@/lib/seo/sitemap-parts';
import { sitemapUrls } from '@/server/sitemap';
import { guarded } from '@/lib/sitemap-guard';
import { SITE } from '@/lib/site-seo';

// One sitemap file: own.xml, or a file of crossed pages worked out from its number. At most two are made at once.
export const dynamic = 'force-dynamic';
export const GET = (_req: Request, { params }: { params: Promise<{ file: string }> }) => guarded(async () => {
  const name = (await params).file;
  return sitemapLane(async () => (name === 'own.xml' ? new Response(urlset(SITE.origin, await sitemapUrls()), { headers: SITEMAP_HEADERS }) : fileResponse(SITE.origin, gridParts(), name)));
}, '/sitemaps');
