import 'server-only';
import type { SitemapUrl } from '@almash/kit/seo';
import { call } from './db';
import { STATIC_PAGES } from '@/lib/pages';
import { METHOD_SLUG } from '@/lib/site-seo';
import { costSlug, PRODUCT_TYPES, QTY_BANDS } from '@/lib/seo-pages';
import { familyPaths } from '@/lib/seo/families';
import type { Product } from '@/types/database';

// The pages that may be indexed: fixed pages, products, posts, and the programmatic pages that pass the quality gate
// (cost pages always carry real prices; place pages only when a carrier row exists for the place).
const TEMPLATE_EPOCH = '2026-11-13';

export async function sitemapUrls(): Promise<SitemapUrl[]> {
  const [products, posts, places] = await Promise.all([
    call<{ rows: Product[] }>('products_list', { limit: 200 }), call<Array<{ slug: string; updated_at: string }>>('posts_list'),
    call<Array<{ slug: string; has_carrier: boolean; has_facts: boolean }>>('seo_places')]);
  const gated = places.filter((p) => p.has_carrier && p.has_facts);
  return [
    ...STATIC_PAGES.map((p) => ({ path: p.path, lastmod: TEMPLATE_EPOCH })),
    { path: '/custom', lastmod: TEMPLATE_EPOCH },
    ...PRODUCT_TYPES.map((p) => ({ path: `/custom/${p.slug}`, lastmod: TEMPLATE_EPOCH })),
    ...products.rows.map((p) => ({ path: `/product/${p.slug}`, lastmod: p.updated_at })),
    ...posts.map((p) => ({ path: `/blog/${p.slug}`, lastmod: p.updated_at })),
    ...PRODUCT_TYPES.flatMap((p) => p.methods.flatMap((m) => QTY_BANDS.map((q) => ({ path: `/cost/${costSlug(p)}/${METHOD_SLUG[m]}/${q}`, lastmod: TEMPLATE_EPOCH })))),
    ...familyPaths().map((path) => ({ path, lastmod: TEMPLATE_EPOCH })),
    ...gated.map((pl) => ({ path: `/shipping/${pl.slug}`, lastmod: TEMPLATE_EPOCH })),
    ...gated.flatMap((pl) => PRODUCT_TYPES.map((p) => ({ path: `/custom/${p.slug}/${pl.slug}`, lastmod: TEMPLATE_EPOCH })))
  ];
}
