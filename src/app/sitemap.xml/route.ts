import { indexResponse } from '@almash/kit/src/seo/page-files.ts';
import { gridParts } from '@/lib/seo/sitemap-parts';
import { guarded } from '@/lib/sitemap-guard';
import { SITE } from '@/lib/site-seo';

// The index of every sitemap file (REQ-134): the site's own pages and base pages first, then the crossed pages, the strongest first.
export const dynamic = 'force-dynamic';
export const GET = () => guarded(async () => indexResponse(SITE.origin, gridParts(), 1, { first: ['/sitemaps/own.xml'] }), '/sitemap.xml');
