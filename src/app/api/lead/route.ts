import { call } from '@/server/db';
import { allowed, callerKey } from '@/server/session';
import { body, dbRefusal, humanCheck, json, refuse, str, tooMany } from '@/server/http';
import { currentTenant } from '@/server/tenant';
import { siteData } from '@/server/settings';
import { calculatePriceRange } from '@/lib/pricing/engine';
import type { DecorationConfig } from '@/lib/pricing/types';
import type { PrintLocation, PrintMethod, ProductType, SpeedTier } from '@/types/database';

// Every public form (quote request, contact, print shop application, partner application) makes a lead here. The database lists what is
// missing in plain words; the form shows that list beside Send and keeps what was typed.
const KINDS = ['quote', 'contact', 'supplier', 'partner'] as const;
const METHODS = ['screen_print', 'embroidery', 'dtf', 'dtg'];

export async function POST(req: Request) {
  if (!(await allowed('lead', 6, '10 minutes'))) return tooMany();
  const b = await body(req);
  if (!b) return refuse('The form could not be read. Reload the page and try again.');
  if (str(b.website, 100)) return json({ ok: true });   // the hidden field only bots fill
  if (!(await humanCheck(b.turnstile, req))) return refuse('Please confirm you are a person and send again.');
  const kind = KINDS.find((k) => k === b.kind) ?? 'contact';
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
        const locations = (Array.isArray(it.locations) && it.locations.length ? it.locations : ['front']) as PrintLocation[];
        const base = { locations, printSize: 'medium' as const, quantity: q };
        const cfg: DecorationConfig = m === 'screen_print' ? { ...base, method: m, colorCount: Number(it.color_count) || 1 } : m === 'embroidery' ? { ...base, method: m, stitchCount: Number(it.stitch_count) || 5000 } : { ...base, method: m };
        const r = calculatePriceRange(it.product_type as ProductType, cfg, (['economy', 'standard', 'rush'].includes(String(it.speed_tier)) ? it.speed_tier : 'standard') as SpeedTier);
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
  try {
    const tenant = await currentTenant();
    const r = await call<{ ok: boolean; missing?: string[]; id?: string }>('lead_create', { kind, name: str(b.name, 120), email: str(b.email, 200), phone: str(b.phone, 40), message: str(b.message, 4000),
      detail, path: str(b.path, 300), visitor: await callerKey(), source: 'website', tenant_id: tenant?.id ?? null, marketing: b.marketing === true });
    if (!r.ok) return json({ ok: false, missing: r.missing ?? [], message: 'Some details are missing.' }, 422);
    return json({ ok: true, estimate: detail.estimate_low_cents ? { low_cents: detail.estimate_low_cents, high_cents: detail.estimate_high_cents } : null });
  } catch (e) { return dbRefusal(e); }
}
