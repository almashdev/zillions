import 'server-only';
import { pushSender } from '@/integrations/push';
import { phoneAlertsRefused, type FcmDue } from '@almash/kit/push';
import { call } from './db';

// Phone alerts leave from the minute tick: up to 50 due alerts, each through Firebase, the outcomes recorded (a removed
// app forgets its phone). Without the Firebase key in production the queue waits (docs/handoff/OWNER_STEPS.md).
export async function runPush(): Promise<{ sent: number; waiting?: boolean }> {
  const sender = pushSender();
  if (!sender) return { sent: 0, waiting: true };
  const due = await call<{ rows: Array<FcmDue & { id: number }> }>('push_due', { limit: 50 });
  const results: Array<Record<string, unknown>> = [];
  for (const d of due.rows) results.push({ id: d.id, ...(await sender.send(d)) });
  if (results.length) await call('push_result', { results });
  // keys that Apple or Firebase refuse: the failed job brings an alert and a To do to each Admin, which close with the first alert that goes
  const why = phoneAlertsRefused();
  if (why) throw new Error(why);
  return { sent: results.filter((r) => r.outcome === 'sent').length };
}
