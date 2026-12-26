import 'server-only';
import { earnedPages } from '@almash/kit/seo';
import type { PlaceFacts } from '@/lib/seo-pages';
import { productBySlug } from '@/lib/seo-pages';
import { resolveFull } from '@/lib/seo/localized';
import { placeBySlug } from '@/lib/seo/places';
import { parse, pathOf } from '@/lib/seo/shops';
import { call } from './db';

/** Pages people found in search (almash REQ-112, app.seo_earned): the gate that keeps weak pages out of search never hides them. */
export const earned = earnedPages({ load: () => call<string[]>('seo_earned_paths') });

const GRID = /^\/(brands|decoration|placement|compare|for|in)\//;
/** The page still answers at this address by itself: none that is gone, moved or written another way. */
async function stands(path: string): Promise<boolean> {
  if (GRID.test(path)) return resolveFull(path)?.page.path === path;
  const [root, ...parts] = path.slice(1).split('/');
  if (root === 'shops') { const a = parse(parts); return !!a && pathOf(a) === path && (!a.place || !!placeBySlug(a.place)); }
  const place = parts[parts.length - 1] ?? '';
  if (root === 'shipping' ? parts.length !== 1 : root !== 'custom' || parts.length !== 2 || !productBySlug(parts[0]!)) return false;   // every other page has no gate: the sitemap has it already
  return /^[a-z0-9-]{2,60}$/.test(place) && (await call<PlaceFacts | null>('seo_place', place))?.slug === place;
}
/** The found pages for the sitemap, the most found first. `shops` has a sitemap of its own. */
export async function earnedUrls(tree: 'site' | 'shops'): Promise<string[]> {
  const list = (await earned.list()).filter((p) => p.startsWith('/shops/') === (tree === 'shops')).slice(0, 1000), out: string[] = [];
  for (let i = 0; i < list.length; i += 20) {   // twenty at a time: the database serves people too
    const part = list.slice(i, i + 20), ok = await Promise.all(part.map((p) => stands(p).catch(() => false)));
    out.push(...part.filter((_, n) => ok[n]));
  }
  return out;
}
