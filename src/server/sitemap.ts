import 'server-only';
import type { SitemapUrl } from '@almash/kit/seo';
import { sharedRead } from '@almash/kit/db';
import { answerPaths } from '@almash/kit/answers';
import { call } from './db';
import { answers } from '@/lib/answers';
import { publishedNotes } from './notes';
import { NOTES_PATH } from '@/features/notes/config';
import { STATIC_PAGES } from '@/lib/pages';
import { METHOD_SLUG } from '@/lib/site-seo';
import { costSlug, PRODUCT_TYPES, QTY_BANDS } from '@/lib/seo-pages';
import { bases } from '@/lib/seo/localized';
import type { Product } from '@/types/database';

// The site's own pages: fixed pages, products, posts, notes, price pages, every base page and the pages of the places we ship to. All of them
// are offered to search (REQ-134); the crossed pages are in src/lib/seo/sitemap-parts.ts.
const TEMPLATE_EPOCH = '2026-11-13';

/** Every product on sale; the list is read 200 at a time. */
async function allProducts(): Promise<Product[]> {
  const out: Product[] = [];
  for (;;) { const r = await call<{ rows: Product[]; total: number }>('products_list', { limit: 200, offset: out.length }); out.push(...r.rows); if (r.rows.length < 200 || out.length >= r.total) return out; }
}

/** The list, kept: when the database cannot answer, the last good one stands, never one with pages missing. */
export const sitemapUrls = (): Promise<SitemapUrl[]> => sharedRead('sitemap_own', readUrls);
async function readUrls(): Promise<SitemapUrl[]> {
  const [products, posts, places] = await Promise.all([
    allProducts(), call<Array<{ slug: string; updated_at: string }>>('posts_list'),
    call<Array<{ slug: string }>>('seo_places')]);
  const notes = await publishedNotes();
  return [
    ...STATIC_PAGES.map((p) => ({ path: p.path, lastmod: TEMPLATE_EPOCH })),
    ...answerPaths(answers()).slice(1).map((path) => ({ path, lastmod: TEMPLATE_EPOCH })),
    { path: '/custom', lastmod: TEMPLATE_EPOCH },
    ...PRODUCT_TYPES.map((p) => ({ path: `/custom/${p.slug}`, lastmod: TEMPLATE_EPOCH })),
    ...products.map((p) => ({ path: `/product/${p.slug}`, lastmod: p.updated_at })),
    ...posts.map((p) => ({ path: `/blog/${p.slug}`, lastmod: p.updated_at })),
    ...(notes.length ? [{ path: NOTES_PATH, lastmod: notes[0]!.updatedAt }, ...notes.map((n) => ({ path: `${NOTES_PATH}/${n.slug}`, lastmod: n.updatedAt }))] : []),
    ...PRODUCT_TYPES.flatMap((p) => p.methods.flatMap((m) => QTY_BANDS.map((q) => ({ path: `/cost/${costSlug(p)}/${METHOD_SLUG[m]}/${q}`, lastmod: TEMPLATE_EPOCH })))),
    ...bases().map((path) => ({ path, lastmod: TEMPLATE_EPOCH })),
    ...places.map((pl) => ({ path: `/shipping/${pl.slug}`, lastmod: TEMPLATE_EPOCH })),
    ...places.flatMap((pl) => PRODUCT_TYPES.map((p) => ({ path: `/custom/${p.slug}/${pl.slug}`, lastmod: TEMPLATE_EPOCH })))
  ];
}
