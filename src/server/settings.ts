import 'server-only';
import { call, cached } from './db';
import { applyPricing, type PricingSettings } from '@/lib/pricing/matrices';
import type { HomeProduct } from '@/lib/tool-answers';
import type { Promo } from '@/lib/promo';
import { applyShipCountries } from '@/lib/ship-countries';

export interface TaxRow { province: string; name: string; rate_bps: number; ships: boolean }
export interface PublicSettings {
  site: { name: string; origin: string; support_email: string; city: string; region: string; country: string };
  shipping: { free_threshold_cents: number; flat_cents: number; countries: string[] };
  currency: { usd_markup_pct: number; fallback_rate: number; rate: number | null; rate_at: string | null };
  bundles: Record<string, number>;
  pricing: PricingSettings;
}
export interface SiteData { settings: PublicSettings; tax: TaxRow[]; promo: Promo | null }

/** Public settings and the tax table, cached for a minute with a last-good copy. Applies the price tables to the engine. */
export async function siteData(): Promise<SiteData> {
  const d = await cached('settings_public', 60_000, () => call<SiteData>('settings_public'));
  applyPricing({ ...d.settings.pricing, FREE_SHIPPING_THRESHOLD: d.settings.shipping.free_threshold_cents / 100, FLAT_SHIPPING_RATE: d.settings.shipping.flat_cents / 100 });
  applyShipCountries(d.settings.shipping.countries);
  return d;
}

/** The garments the home page opens with, cached for a minute. */
export const homeProducts = () => cached('home_products', 60_000, () => call<HomeProduct[]>('home_products'));

/** A private setting (email sender, careers feed, lead timings), cached for a minute. */
export function setting<T = Record<string, unknown>>(key: string): Promise<T> {
  return cached(`setting:${key}`, 60_000, () => call<T>('setting', key));
}
