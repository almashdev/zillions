import 'server-only';
import { env } from '@/server/env';
import { fakeSubscriptions, stripeSubscriptions, type Subscriptions } from './stripe';

// The subscription provider follows the payments setup of src/server/fulfilment.ts: Stripe with the Zillions key, or
// the fake one in tests and local work (PAYMENTS_FAKE, or no test key outside production). One per server process
// (the fake keeps its memory on globalThis, shared by every route). Null in production until the key is set.
const g = globalThis as unknown as { __zilSubs?: Subscriptions };
export function subscriptions(): Subscriptions | null {
  if (g.__zilSubs) return g.__zilSubs;
  if (env.isProduction) { if (!env.stripeSecretKey) return null; g.__zilSubs = stripeSubscriptions(env.stripeSecretKey); }
  else g.__zilSubs = env.stripeSecretKey?.startsWith('sk_test_') && !env.paymentsFake ? stripeSubscriptions(env.stripeSecretKey) : fakeSubscriptions();
  return g.__zilSubs;
}
