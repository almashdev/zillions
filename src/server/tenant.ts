import 'server-only';
import { headers } from 'next/headers';
import { call, cached } from './db';
import { env } from './env';
import { originOf } from './http';
import { isRootHost } from '@/lib/hosts';
import type { StoreBrand } from '../../emails/theme';
import type { TenantContext } from '@/types/database';

interface TenantRow { id: string; slug: string; custom_domain: string | null; name: string; plan: 'free' | 'paid'; logo_url: string | null;
  brand_colors: TenantContext['brand_colors']; contact_email: string; contact_phone: string | null; is_zillions: boolean; is_active: boolean;
  markup_pct?: number; tagline?: string | null; platform_fee_pct?: number }

const FALLBACK: TenantRow = { id: '00000000-0000-0000-0000-000000000000', slug: 'zillions', custom_domain: null, name: 'Zillions', plan: 'paid', logo_url: null,
  brand_colors: { primary: '#cc0000', secondary: '#0a0a0a' }, contact_email: 'hello@zillions.ink', contact_phone: null, is_zillions: true, is_active: true };

/** The storefront for a host name: the root domain is Zillions, `<slug>.<root>` a free storefront, anything else a custom
 *  domain. The map is read once a minute (the old middleware asked the database on every request). The host comes from
 *  the connection, never from an x-tenant header a client could send (src/proxy.ts strips those). */
export function tenantForHost(host: string, map: readonly TenantRow[]): TenantRow | null {
  const h = host.toLowerCase().replace(/:\d+$/, '').replace(/^www\./, '');
  const root = env.rootDomain.toLowerCase().replace(/:\d+$/, '');
  const zil = map.find((t) => t.is_zillions) ?? FALLBACK;
  if (isRootHost(h, root)) return zil;
  if (h.endsWith(`.${root}`)) return map.find((t) => t.slug === h.slice(0, -root.length - 1) && t.is_active) ?? null;
  return map.find((t) => t.custom_domain === h && t.is_active) ?? null;
}

/** Every storefront the site serves; throws when the list was never read and the database does not answer. */
export const tenantRows = (): Promise<TenantRow[]> => cached('tenant_map', 60_000, () => call<TenantRow[]>('tenant_map'));
export async function tenantMap(): Promise<TenantRow[]> {
  try { return await tenantRows(); } catch { return [FALLBACK]; }
}

/** The storefront of this request, or null when the host is not a known storefront (the page answers 404). */
export async function currentTenant(): Promise<TenantContext | null> {
  const h = await headers();
  const t = tenantForHost((h.get('x-forwarded-host') ?? h.get('host') ?? '').split(',')[0]!.trim(), await tenantMap());
  if (!t) return null;
  return { id: t.id, slug: t.slug, name: t.name, plan: t.plan, logo_url: t.logo_url, brand_colors: t.brand_colors, contact_email: t.contact_email,
    contact_phone: t.contact_phone, platform_fee_pct: Number(t.platform_fee_pct ?? 0), stripe_account_id: null, is_active: t.is_active, is_platform: t.is_zillions,
    markup_pct: t.is_zillions ? 0 : Math.max(0, Number(t.markup_pct ?? 0)), tagline: t.tagline ?? null, origin: storeOrigin(t) };
}

/** Where a store's links point: its verified own domain, else its subdomain; the site's origin for Zillions. */
export function storeOrigin(t: Pick<TenantRow, 'is_zillions' | 'custom_domain' | 'slug'>): string {
  if (t.is_zillions) return env.origin;
  const root = env.rootDomain.replace(/:\d+$/, '');
  return `https://${t.custom_domain ?? `${t.slug}.${root}`}`;
}

/** A store's brand for its customer email (the same shape the database writes, app.tenant_brand). Null on Zillions. */
export function storeBrandOf(t: TenantContext | null): StoreBrand | null {
  if (!t || t.is_platform) return null;
  return { name: t.name, primary: t.brand_colors.primary, secondary: t.brand_colors.secondary, logo_url: t.logo_url, support_email: t.contact_email, origin: t.origin };
}

/** The address links of this request go back to: a store's own host, else the site (originOf). A store customer who signs
 *  in, signs out or pays stays on the store, where the session cookie is. */
export async function siteOrigin(req: Request): Promise<string> {
  const t = await currentTenant();
  return t && !t.is_platform && env.isProduction ? t.origin : originOf(req);
}
