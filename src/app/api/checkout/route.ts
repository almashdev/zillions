import { CartProblem, startCheckout } from '@/server/checkout';
import { call } from '@/server/db';
import { allowed, callerKey } from '@/server/session';
import { body, dbRefusal, humanCheck, json, originOf, refuse, str, tooMany } from '@/server/http';
import { currentTenant } from '@/server/tenant';
import { creditPartner } from '@/server/partners';

// Start a checkout: the server prices the cart, the database creates the order with shipping and tax, and the browser is
// sent to the hosted payment page. A missing field is listed in plain words and nothing typed is lost.
export async function POST(req: Request) {
  if (!(await allowed('checkout', 10, '10 minutes'))) return tooMany();
  const b = await body(req, 2_000_000);
  if (!b) return refuse('Your cart could not be read. Reload the page.');
  if (!(await humanCheck(b.turnstile, req))) return refuse('Please confirm you are a person and try again.');
  const a = (b.address && typeof b.address === 'object' ? b.address : {}) as Record<string, unknown>;
  const buyer = { name: str(b.name, 120) ?? '', email: str(b.email, 200) ?? '', phone: str(b.phone, 40), notes: str(b.notes, 2000), promoCode: str(b.promoCode, 20),
    address: { line1: str(a.line1, 200) ?? '', line2: str(a.line2, 200), city: str(a.city, 100) ?? '', province: (str(a.province, 2) ?? '').toUpperCase(), postal_code: str(a.postal_code, 10) ?? '' } };
  const missing: string[] = [];
  if (!buyer.name) missing.push('your name');
  if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(buyer.email)) missing.push('a valid email address');
  if (!buyer.address.line1) missing.push('the street address');
  if (!buyer.address.city) missing.push('the city');
  if (!buyer.address.province) missing.push('the province');
  if (!/^[A-Za-z]\d[A-Za-z]\s?\d[A-Za-z]\d$/.test(buyer.address.postal_code)) missing.push('a Canadian postal code');
  if (missing.length) return json({ ok: false, missing, message: 'Some details are missing.' }, 422);
  try {
    const tenant = await currentTenant();
    const store = tenant && !tenant.is_platform ? tenant : null;
    // a print shop store: its prices (the markup), its name on the payment page and its own address to come back to
    const r = await startCheckout(b.items, { ...buyer, tenantId: tenant?.id, markupPct: store?.markup_pct ?? 0, storeName: store?.name }, store ? store.origin : originOf(req));
    if (!store) await creditPartner(r.order.id);
    await call('track_event', { visitor: await callerKey(), kind: 'checkout', path: '/checkout' }).catch(() => {});
    return json({ ok: true, payUrl: r.payUrl, number: r.order.number });
  } catch (e) { return e instanceof CartProblem ? refuse(e.message) : dbRefusal(e); }
}
