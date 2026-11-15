import 'server-only';
import type { Metadata } from 'next';
import { currentTenant } from './tenant';

/** A page's metadata on a print shop's store: the page's own words in the store's name, never indexed, with no
 *  canonical, Open Graph or JSON-LD that would point at Zillions. On Zillions the metadata is returned as it is. */
export async function forStore(m: Metadata, label?: string): Promise<Metadata> {
  const t = await currentTenant().catch(() => null);
  if (!t || t.is_platform) return m;
  const raw = typeof m.title === 'string' ? m.title : ((m.title as { absolute?: string } | null)?.absolute ?? '');
  const base = (label ?? raw.replace(/\s*\|\s*Zillions.*$/i, '')).replace(/Zillions/g, t.name).trim();
  const description = typeof m.description === 'string' ? m.description.replace(/Zillions/g, t.name) : undefined;
  return { title: { absolute: base && base !== t.name ? `${base} | ${t.name}` : t.name }, description, robots: { index: false, follow: false } };
}
