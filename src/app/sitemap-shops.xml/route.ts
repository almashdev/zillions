import { indexResponse } from '@almash/kit/src/seo/page-files.ts';
import { shopParts } from '@/lib/seo/sitemap-parts';
import { guarded } from '@/lib/sitemap-guard';
import { SITE } from '@/lib/site-seo';

// REQ-082: the index of the print shops' sitemap files, kept apart from the main one.
export const dynamic = 'force-dynamic';
export const GET = () => guarded(async () => indexResponse(SITE.origin, shopParts(), 1, { dir: '/shops-sitemaps' }), '/sitemap-shops.xml');
