import { urlset } from '@almash/kit/seo';
import { CORE_FILE, coreCount, coreUrl, corePlaces } from '@/lib/seo/localized';
import { guarded } from '@/lib/sitemap-guard';
import { siteData } from '@/server/settings';
import { SITE } from '@/lib/site-seo';

// REQ-028: one file of the core scope, decoded from its number (place-major, 50,000 addresses a file).
export const dynamic = 'force-dynamic';
const EPOCH = '2026-12-05';
export const GET = (_req: Request, { params }: { params: Promise<{ file: string }> }) => guarded(async () => {
  await siteData();   // the shipping countries decide which places are listed
  const name = (await params).file;
  const headers = { 'content-type': 'application/xml; charset=utf-8', 'cache-control': 'public, max-age=3600' };
  if (name === 'hubs.xml') return new Response(urlset(SITE.origin, corePlaces().map((p) => ({ path: `/in/${p.slug}`, lastmod: EPOCH }))), { headers });
  const m = /^core-(\d{1,6})\.xml$/.exec(name); const n = m ? Number(m[1]) : 0;
  if (!n || (n - 1) * CORE_FILE >= coreCount()) return new Response('Not found', { status: 404 });
  const from = (n - 1) * CORE_FILE; const to = Math.min(from + CORE_FILE, coreCount());
  return new Response(urlset(SITE.origin, Array.from({ length: to - from }, (_, i) => ({ path: coreUrl(from + i), lastmod: EPOCH }))), { headers });
}, '/sitemaps');
