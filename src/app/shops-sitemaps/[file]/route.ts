import { urlset } from '@almash/kit/seo';
import { CORE_FILE, basePaths, coreCount, coreUrl, isPage } from '@/lib/seo/shops';
import { shopPlaces } from '@/server/shops';
import { found } from '@/server/earned';
import { guarded } from '@/lib/sitemap-guard';
import { siteData } from '@/server/settings';
import { SITE } from '@/lib/site-seo';

// REQ-082: one file of the print shops' sitemaps: base.xml (the hub and every method and angle) or core-N.xml (place-major, 50,000 a file).
export const dynamic = 'force-dynamic';
const EPOCH = '2026-12-06';
export const GET = (_req: Request, { params }: { params: Promise<{ file: string }> }) => guarded(async () => {
  await siteData();   // the shipping countries decide which places are listed
  const name = (await params).file; const headers = { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' };
  if (name === 'base.xml') return new Response(urlset(SITE.origin, ['/shops', ...basePaths(), ...(await found()).filter(isPage)].map((path) => ({ path, lastmod: EPOCH }))), { headers });
  const pl = shopPlaces(); const m = /^core-(\d{1,6})\.xml$/.exec(name); const n = m ? Number(m[1]) : 0;
  if (!n || (n - 1) * CORE_FILE >= coreCount(pl)) return new Response('Not found', { status: 404 });
  const from = (n - 1) * CORE_FILE; const to = Math.min(from + CORE_FILE, coreCount(pl));
  return new Response(urlset(SITE.origin, Array.from({ length: to - from }, (_, i) => ({ path: coreUrl(pl, from + i), lastmod: EPOCH }))), { headers });
}, '/shops-sitemaps');
