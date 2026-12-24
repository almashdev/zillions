import { CartProblem } from '@/server/checkout';
import { decideCart, shareCart } from '@/server/carts';
import { allowed, currentCustomer } from '@/server/session';
import { currentTenant } from '@/server/tenant';
import { body, dbRefusal, humanCheck, json, refuse, tooMany } from '@/server/http';

// A cart by link (src/server/carts.ts): share makes the link, decide is the answer of the person who opened it.
export async function POST(req: Request, { params }: { params: Promise<{ what: string }> }) {
  const { what } = await params;
  if (!(await allowed('cart_link', 20, '1 hour'))) return tooMany();
  const b = await body(req, 2_000_000);
  if (!b) return refuse('Your cart could not be read. Reload the page.');
  try {
    if (what === 'share') {
      if (!(await humanCheck(b.turnstile, req))) return refuse('Please confirm you are a person and try again.');
      const [tenant, me] = await Promise.all([currentTenant(), currentCustomer()]);
      return json(await shareCart(b, { tenantId: tenant?.id, markupPct: tenant && !tenant.is_platform ? tenant.markup_pct : 0, customerId: me?.id }));
    }
    if (what === 'decide') { const c = await decideCart(b); return json({ ok: true, status: c.status }); }
    return refuse('That is not something a cart can do.', 404);
  } catch (e) { return e instanceof CartProblem ? refuse(e.message) : dbRefusal(e); }
}
