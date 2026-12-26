import { fileResponse, sitemapLane } from '@almash/kit/src/seo/page-files.ts';
import { shopParts } from '@/lib/seo/sitemap-parts';
import { guarded } from '@/lib/sitemap-guard';
import { SITE } from '@/lib/site-seo';

// REQ-082: one file of the print shops' sitemap: the hub with every method and angle, or those pages in every served place.
export const dynamic = 'force-dynamic';
export const GET = (_req: Request, { params }: { params: Promise<{ file: string }> }) => guarded(async () => {
  const name = (await params).file; return sitemapLane(() => fileResponse(SITE.origin, shopParts(), name));
}, '/shops-sitemaps');
