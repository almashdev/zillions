import { urlset } from '@almash/kit/seo';
import { corePlaces } from '@/lib/seo/localized';
import { guarded } from '@/lib/sitemap-guard';
import { siteData } from '@/server/settings';
import { SITE } from '@/lib/site-seo';

// REQ-028, REQ-112: the hubs of the core places. The core-N files it also had are gone: their pages repeated each other.
export const dynamic = 'force-dynamic';
const EPOCH = '2026-12-05';
export const GET = (_req: Request, { params }: { params: Promise<{ file: string }> }) => guarded(async () => {
  await siteData();   // the shipping countries decide which places are listed
  const name = (await params).file;
  const headers = { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' };
  if (name === 'hubs.xml') return new Response(urlset(SITE.origin, corePlaces().map((p) => ({ path: `/in/${p.slug}`, lastmod: EPOCH }))), { headers });
  return new Response('Not found', { status: 404 });
}, '/sitemaps');
