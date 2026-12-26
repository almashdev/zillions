import { CartProblem, readBuyer, startCheckout } from '@/server/checkout';
import { call } from '@/server/db';
import { allowed, callerKey, currentCustomer } from '@/server/session';
import { body, dbRefusal, humanCheck, json, originOf, refuse, tooMany } from '@/server/http';
import { currentTenant } from '@/server/tenant';
import { creditPartner } from '@/server/partners';

// Start a checkout: the server prices the cart, the database creates the order with shipping and tax, and the browser is
// sent to the hosted payment page. A missing field is listed in plain words and nothing typed is lost.
export async function POST(req: Request) {
  if (!(await allowed('checkout', 10, '10 minutes'))) return tooMany();
  const b = await body(req, 2_000_000);
  if (!b) return refuse('Your cart could not be read. Reload the page.');
  if (!(await humanCheck(b.turnstile, req))) return refuse('Please confirm you are a person and try again.');
  const { buyer, missing } = readBuyer(b);
  if (missing.length) return json({ ok: false, missing, message: 'Some details are missing.' }, 422);
  try {
    const [tenant, me] = await Promise.all([currentTenant(), currentCustomer()]);
    const store = tenant && !tenant.is_platform ? tenant : null;
    // a print shop store: its prices (the markup), its name on the payment page and its own address to come back to
    const r = await startCheckout(b.items, { ...buyer, member: me?.id, tenantId: tenant?.id, markupPct: store?.markup_pct ?? 0, storeName: store?.name }, store ? store.origin : originOf(req));
    if (!store) await creditPartner(r.order.id);
    await call('track_event', { visitor: await callerKey(), kind: 'checkout', path: '/checkout' }).catch(() => {});
    return json({ ok: true, payUrl: r.payUrl, number: r.order.number, token: r.order.token });
  } catch (e) { return e instanceof CartProblem ? refuse(e.message) : dbRefusal(e); }
}
