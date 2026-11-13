import 'server-only';
import { cached } from './db';
import { setting } from './settings';

// Careers sync from the Almash hub's public role feed: this site shows only Zillions roles, in Zillions branding, and
// every Apply button opens the central Almash application with the role chosen. No applicant data lives here. Pay is
// never read from the feed or shown.
export interface Role { id: string; title: string; summary: string | null; location: string | null; type: string | null; applyUrl: string }
interface CareersSetting { feed_url: string; apply_url: string; all_roles_url: string }
const text = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

export function readRoles(raw: unknown, applyUrl: string): Role[] {
  const list = Array.isArray(raw) ? raw : Array.isArray((raw as { roles?: unknown })?.roles) ? (raw as { roles: unknown[] }).roles : [];
  const out: Role[] = [];
  for (const r of list) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const id = text(o.id ?? o.slug, 80), title = text(o.title, 120);
    const biz = text(o.business ?? o.biz, 40);
    if (!id || !title || !/^[A-Za-z0-9_-]+$/.test(id) || (biz && biz !== 'zillions') || o.open === false) continue;
    out.push({ id, title, summary: text(o.summary, 400), location: text(o.location, 80), type: text(o.type, 40), applyUrl: `${applyUrl}?role=${encodeURIComponent(id)}&business=zillions` });
  }
  return out;
}

export async function openRoles(): Promise<{ roles: Role[]; allRolesUrl: string; reachable: boolean }> {
  const c = await setting<CareersSetting>('careers');
  try {
    const roles = await cached('careers_feed', 10 * 60_000, async () => {
      const r = await fetch(c.feed_url, { signal: AbortSignal.timeout(4000), headers: { accept: 'application/json' } });
      if (!r.ok) throw new Error(`feed ${r.status}`);
      return readRoles(await r.json(), c.apply_url);
    });
    return { roles, allRolesUrl: c.all_roles_url, reachable: true };
  } catch { return { roles: [], allRolesUrl: c.all_roles_url, reachable: false }; }
}
