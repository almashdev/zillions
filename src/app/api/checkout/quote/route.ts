import { CartProblem, checkoutProvider, quoteCart } from '@/server/checkout';
import { allowed } from '@/server/session';
import { currentTenant } from '@/server/tenant';
import { body, dbRefusal, json, refuse, str, tooMany } from '@/server/http';

// The totals shown on the cart and checkout pages, computed on the server: lines from the pricing engine, shipping from
// settings, tax by ship-to province, and a promo code when one is entered.
export async function POST(req: Request) {
  if (!(await allowed('quote_cart', 60))) return tooMany();
  const b = await body(req, 2_000_000);
  if (!b) return refuse('Your cart could not be read. Reload the page.');
  try {
    const tenant = await currentTenant();
    const q = await quoteCart(b.items, str(b.province, 2)?.toUpperCase() || 'ON', str(b.promoCode, 20), tenant && !tenant.is_platform ? tenant.markup_pct : 0);
    return json({ ok: true, totals: q.totals, promo: q.promo,
      provider: checkoutProvider(), offered: q.cart.offered,
      lines: q.cart.items.map((i) => ({ product_id: i.product_id, quantity: i.quantity, unit_cents: i.unit_cents, setup_cents: i.setup_cents, line_total_cents: i.line_total_cents })) });
  } catch (e) { return e instanceof CartProblem ? refuse(e.message) : dbRefusal(e); }
}
