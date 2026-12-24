import 'server-only';
import { cached } from './db';
import { setting } from './settings';

// Careers sync from the Almash hub's public role feed: this site shows only Zillions roles, in Zillions branding, and
// the web Apply button opens the central Almash application; the app posts the same form to the hub itself (server/mobile/careers.ts). No applicant data lives here. Pay is
// never read from the feed or shown.
export interface Role { id: string; title: string; summary: string | null; location: string | null; type: string | null; applyUrl: string; applicantCountries: string[]; business?: string }
interface CareersSetting { feed_url: string; apply_url: string; all_roles_url: string }
const text = (v: unknown, max: number): string | null => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null);

/** The roles of the feed: Zillions' own, or with `all` every Almash business's (each names its business). */
export function readRoles(raw: unknown, applyUrl: string, all = false): Role[] {
  const list = Array.isArray(raw) ? raw : Array.isArray((raw as { roles?: unknown })?.roles) ? (raw as { roles: unknown[] }).roles : [];
  const out: Role[] = [];
  for (const r of list) {
    if (!r || typeof r !== 'object') continue;
    const o = r as Record<string, unknown>;
    const id = text(o.id ?? o.slug, 80), title = text(o.title, 120);
    const biz = text(o.business ?? o.biz, 40);
    if (!id || !title || !/^[A-Za-z0-9_-]+$/.test(id) || (!all && biz && biz !== 'zillions') || o.open === false) continue;
    // the feed gives each role its apply_url on the central site; anything else falls back to the central application
    const given = text(o.apply_url, 300);
    const central = given && /^https:\/\/([a-z0-9-]+\.)?almash\.ca\//.test(given) ? given : `${applyUrl}?role=${encodeURIComponent(id)}&business=${encodeURIComponent(biz ?? 'zillions')}`;
    // the countries the role takes applications from (empty: any); the hub checks them again on apply
    const countries = Array.isArray(o.applicant_countries) ? o.applicant_countries.filter((c): c is string => typeof c === 'string' && /^[A-Za-z]{2}$/.test(c)).map((c) => c.toUpperCase()) : [];
    out.push({ id, title, summary: text(o.summary, 400), location: text(o.location, 80), type: text(o.type, 40), applyUrl: central, applicantCountries: countries, ...(all ? { business: biz ?? 'zillions' } : {}) });
  }
  return out;
}

/** The feed contract: GET https://almash.ca/api/careers/roles?business=zillions answering { roles: [{ id, title, business,
 *  type, location, summary, apply_url }], updated_at }. CAREERS_FEED_URL overrides the host (staging, tests). */
function feedUrl(fromSetting: string): string {
  const o = process.env.CAREERS_FEED_URL;
  if (!o) return fromSetting;
  try { const u = new URL(fromSetting); const h = new URL(o); u.protocol = h.protocol; u.host = h.host; return u.toString(); } catch { return fromSetting; }
}

export async function openRoles(all = false): Promise<{ roles: Role[]; allRolesUrl: string; reachable: boolean }> {
  const c = await setting<CareersSetting>('careers');
  try {
    const roles = await cached(all ? 'careers_feed_all' : 'careers_feed', 10 * 60_000, async () => {
      const url = new URL(feedUrl(c.feed_url));
      if (all) url.searchParams.delete('business');   // no business: every open role of Almash
      const r = await fetch(url, { signal: AbortSignal.timeout(4000), headers: { accept: 'application/json' } });
      if (!r.ok) throw new Error(`feed ${r.status}`);
      return readRoles(await r.json(), c.apply_url, all);
    });
    return { roles, allRolesUrl: c.all_roles_url, reachable: true };
  } catch { return { roles: [], allRolesUrl: c.all_roles_url, reachable: false }; }
}
