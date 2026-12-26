import 'server-only';
import { earnedPages, type SitemapUrl } from '@almash/kit/seo';
import { resolveFull } from '@/lib/seo/localized';
import { call } from './db';

// Pages people found in search stay in search (almash REQ-112). A gate keeps weak pages out; a page that search already showed people
// is not kept out by it. The database remembers them (app.seo_earned), the page and the sitemap ask here.
const earned = earnedPages({ load: () => call<string[]>('seo_earned_paths') });
/** May this page be in search: its own gate says so, or people found it there before. */
export const stays = async (path: string, gate: boolean): Promise<boolean> => gate || earned.has(path);
/** Every found page. */
export const found = (): Promise<string[]> => earned.list();
/** For the sitemap: the found pages the gates leave out, that are still pages at their own address. */
export async function earnedUrls(weak: readonly string[], lastmod: string): Promise<SitemapUrl[]> {
  const gatedOut = new Set(weak);
  return (await found()).filter((path) => { if (gatedOut.has(path)) return true; const r = resolveFull(path); return !!r && !r.index && r.page.path === path; }).map((path) => ({ path, lastmod }));
}
