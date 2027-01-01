import { CartProblem, checkoutProvider, quoteCart } from '@/server/checkout';
import { allowed, currentCustomer } from '@/server/session';
import { currentTenant } from '@/server/tenant';
import { body, dbRefusal, json, refuse, str, tooMany } from '@/server/http';

// The totals shown on the cart and checkout pages, computed on the server: lines from the pricing engine, shipping from
// settings, tax by ship-to province, and a promo code when one is entered.
export async function POST(req: Request) {
  if (!(await allowed('quote_cart', 60))) return tooMany();
  const b = await body(req, 2_000_000);
  if (!b) return refuse('Your cart could not be read. Reload the page.');
  try {
    const [tenant, me] = await Promise.all([currentTenant(), currentCustomer()]);
    const store = tenant && !tenant.is_platform;
    const q = await quoteCart(b.items, str(b.province, 2)?.toUpperCase() || 'ON', store ? null : str(b.promoCode, 20), store ? tenant.markup_pct : 0, str(b.email, 200), store ? undefined : me?.id ?? null);
    // a Zillions code is not for a print shop's own store (order_create refuses it too)
    if (store && str(b.promoCode, 20)) q.promo = { ok: false, message: 'That code cannot be used in this store.' };
    return json({ ok: true, totals: q.totals, promo: q.promo, reward: q.reward,
      provider: checkoutProvider(), offered: q.cart.offered, hexes: q.cart.hexes,
      lines: q.cart.items.map((i) => ({ product_id: i.product_id, quantity: i.quantity, unit_cents: i.unit_cents, setup_cents: i.setup_cents, size_extra_cents: (i.specs as { size_extra_cents?: number }).size_extra_cents ?? 0, setup_done: !!(i.specs as { setup_done?: string[] }).setup_done, line_total_cents: i.line_total_cents })) });
  } catch (e) { return e instanceof CartProblem ? refuse(e.message) : dbRefusal(e); }
}
