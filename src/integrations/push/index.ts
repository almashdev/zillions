import 'server-only';
import { pushSender as kitPushSender, type PushSender as KitPushSender } from '@almash/kit/push';
import { env } from '@/server/env';

// Phone alerts: Firebase when the service account is set; outside production a fake that accepts every alert (a
// token starting "gone-" answers gone, "refuse-" refused, so the outcomes can be tested); in production without the
// account the queue waits (the owner step says what to add).
export type PushSender = KitPushSender;
export function pushSender(): PushSender | null {
  return kitPushSender(process.env.FCM_SERVICE_ACCOUNT, { name: 'Zillions', color: '#CC0000', refresh: true }, { fake: !env.isProduction });
}
