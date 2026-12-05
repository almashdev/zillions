import 'server-only';
import { checkItems, type Item } from '@almash/kit/search';
import { call } from '@/server/db';
import { STATIC_PAGES } from '@/lib/pages';
import { faqItems } from '@/features/site/faq';
import type { Product } from '@/types/database';

// The public list the on-site search ranks in the browser (kit search): fixed pages, products, posts, the FAQ and the
// sign-in doors. Public, small, no personal data.
import { SEARCH_GROUPS } from './groups';

export async function searchItems(): Promise<Item[]> {
  const [products, posts] = await Promise.all([
    call<{ rows: Product[] }>('products_list', { limit: 200 }).catch(() => ({ rows: [] as Product[] })),
    call<Array<{ slug: string; title: string; description: string | null }>>('posts_list').catch(() => [])]);
  const items: Item[] = [
    { t: 'Sign in to your account', s: 'Orders, proofs and quotes', h: '/account/login', g: 'portals', w: 'login account orders customer' },
    { t: 'Print shop sign in', s: 'Jobs, payouts and statements', h: '/shop', g: 'portals', w: 'login supplier partner shop' },
    ...STATIC_PAGES.map((p) => ({ t: p.label, s: p.title, h: p.path, g: 'pages' as const })),
    ...products.rows.map((p) => ({ t: p.name, s: 'Product', h: `/product/${p.slug}`, g: 'products' as const })),
    ...faqItems().map((q) => ({ t: q.question, s: q.answer.slice(0, 110), h: '/faq', g: 'help' as const })),
    ...posts.map((p) => ({ t: p.title, s: p.description?.slice(0, 110) ?? undefined, h: `/blog/${p.slug}`, g: 'posts' as const }))
  ];
  const seen = new Set<string>();
  return items.filter((i) => { const k = `${i.g}|${i.h}|${i.t}`; return seen.has(k) ? false : (seen.add(k), true); });
}
export const problems = (items: Item[]) => checkItems(items, SEARCH_GROUPS);
