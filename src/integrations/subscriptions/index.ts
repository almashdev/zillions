import 'server-only';
import { env } from '@/server/env';
import { fakeSubscriptions, type Subscriptions } from './core';

// Stops an own domain plan of the first version (0038). Owner rule 2026-11-24: nothing runs on Stripe, so production has no
// subscription provider (null: the team stops it by hand); the fake in tests and local work.
export const subscriptions = (): Subscriptions | null => (env.isProduction ? null : fakeSubscriptions());
