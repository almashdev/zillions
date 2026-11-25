import 'server-only';
import { env } from '@/server/env';
import { fakeSubscriptions, type Subscriptions } from './core';

// Monthly card payments (the shop plan). Owner rule 2026-11-24: nothing runs on Stripe, so production has no subscription
// provider (null: the plan is invoiced by the team); the fake in tests and local work (it keeps its memory on globalThis).
const g = globalThis as unknown as { __zilSubs?: Subscriptions };
export function subscriptions(): Subscriptions | null {
  if (env.isProduction) return null;
  g.__zilSubs ??= fakeSubscriptions();
  return g.__zilSubs;
}
