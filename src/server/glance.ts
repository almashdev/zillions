import 'server-only';
import { runLive, type LivePhone } from '@almash/kit/glance';
import { GLANCE_MIN_APP, glanceView, LOOK, readCard, readPhone, type GlanceFacts } from '@/features/mobile/glance-view';
import { pushSender } from '@/integrations/push';
import { call } from './db';
import { fail, ok } from './mobile/respond';

// The widget and the Lock Screen and Dynamic Island card (almash REQ-120). The app posts the phone it runs on and gets the person's view back;
// it tells when a card runs, was swiped away or is over; and a phone nobody is signed in on is forgotten. Whose phone it is comes from the sign-in.
export async function glanceOpen(who: { customer_id: string; session: string } | { staff_id: string }, body: unknown): Promise<Response> {
  const a = await call<{ showing: string | null; seen: string[]; facts: GlanceFacts }>('glance_open', { ...readPhone(body), ...who });
  const { view, refused } = glanceView(a.facts);
  // what was refused and why, never the words themselves
  if (refused.length) console.warn(`glance ${a.facts.kind}: ${refused.join('; ')}`);
  return ok({ view, showing: a.showing, seen: a.seen });
}
export async function glanceCard(customer: string, body: unknown): Promise<Response> {
  const c = readCard(body);
  return c ? ok(await call('glance_card_put', { ...c, who: `customer:${customer}` })) : fail('bad_request', 'That is not a card.', 400);
}
export async function glanceForget(body: unknown): Promise<Response> {
  const { token } = readPhone(body);
  if (token) await call('glance_phone_drop', null, token);
  return ok({});
}

/** The card while the app is closed: each minute the phones that are due, or that a change just touched, are looked at, and a card is started,
 *  changed or ended through Firebase. At most 40 a minute, so a slow Firebase never holds up the tick; the rest is first in line the next minute. */
export async function runGlance() {
  const sender = pushSender();
  if (!sender) return { waiting: true };
  return runLive({
    due: (limit) => call<LivePhone[]>('glance_due', limit),
    view: async (who) => glanceView(await call<GlanceFacts>('glance_facts', who)).view,
    send: (d) => sender.sendLive(d),
    done: (results) => call('glance_result', results as unknown as readonly unknown[])
  }, { look: LOOK, minApp: GLANCE_MIN_APP }, Date.now(), 40);
}
