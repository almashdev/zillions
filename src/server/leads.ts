import { pageField } from '@almash/kit/track';
import 'server-only';
import { call } from './db';
import { callerKey } from './session';
import { str } from './http';
import { currentTenant } from './tenant';
import { siteData } from './settings';
import { bundleList } from '@/lib/bundles';
import { BUNDLE_PREFILLS, itemEstimate } from '@/lib/quote-form';
import { money } from '@/lib/seo-pages';
import type { PrintLocation, PrintMethod, SpeedTier } from '@/types/database';

// Every public form (quote request, contact, print shop application, partner application) makes a lead here: the site's
// /api/lead and the app's /shop/lead both call this. The database lists what is missing in plain words.
export const LEAD_KINDS = ['quote', 'contact', 'supplier', 'partner'] as const;
const METHODS = ['screen_print', 'embroidery', 'dtf', 'dtg'];

export type LeadAnswer = { status: number; body: Record<string, unknown> };
/** One lead from a form body (already size-checked and bot-checked by the caller). */
export async function makeLead(b: Record<string, unknown>, source: string): Promise<LeadAnswer> {
  const kind = LEAD_KINDS.find((k) => k === b.kind) ?? 'contact';
  const d = (b.detail && typeof b.detail === 'object' ? b.detail : {}) as Record<string, unknown>;
  const detail: Record<string, unknown> = {};
  if (kind === 'quote') {
    const qty = typeof d.quantity === 'number' && Number.isInteger(d.quantity) && d.quantity > 0 && d.quantity <= 1_000_000 ? d.quantity : undefined;
    const method = METHODS.includes(String(d.method)) ? (d.method as PrintMethod) : undefined;
    Object.assign(detail, { product_type: str(d.product_type, 40), quantity: qty, method, print_size: str(d.print_size, 20), speed_tier: str(d.speed_tier, 20),
      color_count: typeof d.color_count === 'number' ? d.color_count : undefined, stitch_count: typeof d.stitch_count === 'number' ? d.stitch_count : undefined,
      locations: Array.isArray(d.locations) ? d.locations.filter((x) => typeof x === 'string').slice(0, 8) : undefined, company: str(d.company, 120), needed_by: str(d.needed_by, 40) });
    const items = (Array.isArray(d.items) ? d.items : [d]).slice(0, 20).filter((x): x is Record<string, unknown> => !!x && typeof x === 'object');
    try {
      await siteData();
      let low = 0, high = 0;
      for (const it of items) {
        const q = typeof it.quantity === 'number' && Number.isInteger(it.quantity) && it.quantity > 0 ? it.quantity : 0;
        const m = METHODS.includes(String(it.method)) ? (it.method as PrintMethod) : null;
        if (!q || !m || typeof it.product_type !== 'string') continue;
        // the same figure the quote page and the app showed (src/lib/quote-form.ts)
        const r = itemEstimate({ productType: it.product_type, quantity: q, method: m, locations: (Array.isArray(it.locations) && it.locations.length ? it.locations.slice(0, 8) : ['front']) as PrintLocation[],
          colorCount: Number(it.color_count) || 1, stitchCount: Number(it.stitch_count) || 8000, threadColors: Number(it.thread_colors) || 1, printSize: 'large',
          speedTier: (['economy', 'standard', 'rush'].includes(String(it.speed_tier)) ? it.speed_tier : 'economy') as SpeedTier });
        if (!r) continue;
        low += r.low; high += r.high;
      }
      if (high > 0) { detail.estimate_low_cents = Math.round(low * 100); detail.estimate_high_cents = Math.round(high * 100); detail.items_count = items.length; }
    } catch { /* the estimate is optional */ }
  } else if (kind === 'supplier') {
    Object.assign(detail, { business_name: str(d.business_name, 120), location: str(d.location, 120), equipment: str(d.equipment, 500),
      decoration_types: Array.isArray(d.decoration_types) ? d.decoration_types.filter((x) => METHODS.includes(String(x))) : [], monthly_capacity: typeof d.monthly_capacity === 'number' ? d.monthly_capacity : undefined,
      ref: typeof d.ref === 'string' && /^[a-z0-9]{8}$/.test(d.ref) ? d.ref : undefined });
  } else if (kind === 'partner') {
    Object.assign(detail, { organisation: str(d.organisation, 120), audience: str(d.audience, 1000) });
  }
  // a request that names a bundle carries the price of that day, so a later price change never touches it
  let message = str(b.message, 4000);
  const named = kind === 'quote' ? /^Bundle asked for: ([a-z-]+) \([^)\n]*\)/.exec(message ?? '') : null;
  if (named) {
    const x = bundleList((await siteData().catch(() => null))?.settings.bundles).find((i) => i.id === named[1]);
    const asked = (Array.isArray(d.items) ? d.items : []) as Array<Record<string, unknown> | null>, set = BUNDLE_PREFILLS[named[1]!] ?? [];
    // the bundle price is for the bundle as it is: more pieces, colours or places are priced as items
    const whole = asked.length === set.length && set.every((p, n) => { const a = asked[n]; return !!a && a.product_type === p.productType && a.quantity === p.quantity && a.method === p.method && a.speed_tier !== 'rush'
      && (p.colorCount === undefined || a.color_count === p.colorCount) && (p.stitchCount === undefined || (a.stitch_count === p.stitchCount && a.thread_colors === p.threadColors)) && JSON.stringify(a.locations) === JSON.stringify(p.locations); });
    if (x) message = `Bundle asked for: ${x.name}, ${whole ? `${money(x.price)} before tax (${x.items.map((i) => `${i.quantity} ${i.name}`).join(', ')})` : 'with changes. The bundle price does not cover these items: price each one'}${message!.slice(named[0].length)}`;
  }
  const tenant = await currentTenant();
  const r = await call<{ ok: boolean; missing?: string[]; id?: string }>('lead_create', { kind, name: str(b.name, 120), email: str(b.email, 200), phone: str(b.phone, 40), message,
    detail, path: pageField(b.path), visitor: await callerKey(), source, tenant_id: tenant?.id ?? null, marketing: b.marketing === true });
  if (!r.ok) return { status: 422, body: { ok: false, missing: r.missing ?? [], message: 'Some details are missing.' } };
  return { status: 200, body: { ok: true, estimate: detail.estimate_low_cents ? { low_cents: detail.estimate_low_cents, high_cents: detail.estimate_high_cents } : null } };
}
