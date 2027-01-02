import 'server-only';
import { hubCommsHistory, type HubHistoryEvent } from '@almash/kit/comms';
import { dayClock } from '@/lib/clock';
import { env } from './env';
import { door, type Staff } from './session';

/** The record a call or a number is about: a lead by its id, a customer, or the customer of an order. */
export type PhoneOf = { id: string } | { customer: string } | { order: string };
/** This business's key to the hub, or nothing when it has none. */
export const hubCfg = () => (env.hubInternalUrl && env.hubCallKeyId && env.hubCallSecret ? { base: env.hubInternalUrl, keyId: env.hubCallKeyId, secret: env.hubCallSecret } : null);

export interface CallLine { id: string; what: string; at: string; words: string; ours: boolean }
const minutes = (s: number | null) => (!s ? '' : s < 60 ? ', under a minute' : `, ${Math.round(s / 60)} min`);
/** One call or text of the shared line in words. */
export function callLine(e: HubHistoryEvent): CallLine {
  const ours = e.direction === 'out', missed = e.channel === 'call' && !e.duration;
  const what = e.channel === 'text' ? (ours ? 'Text from us' : 'Text from them') : `${missed ? (ours ? 'Call, not picked up' : 'Missed call') : ours ? 'Call from us' : 'Call from them'}${minutes(e.duration)}`;
  return { id: e.id, what, at: dayClock(e.at), ours, words: [e.body, e.voicemail_text ? `Voicemail: ${e.voicemail_text}` : null, ...e.summary, ...e.next_steps.map((x) => `Next: ${x}`)].filter(Boolean).join('\n') };
}
/** The calls and texts of the shared line with this person, newest first. The number is read on the server and stays there; the hub knows every call
 *  from or to it, also the ones from before the person was a customer. */
export async function callLines(staff: Staff, of: PhoneOf): Promise<{ lines: CallLine[] } | { message: string }> {
  let t: { phone: string; about: { kind: string; id: string } };
  try { t = await door(staff, 'staff_read', 'phone_of', of); } catch (e) { if (['22023', '42501'].includes(String((e as { code?: string }).code))) return { message: (e as Error).message }; throw e; }
  const r = await hubCommsHistory(hubCfg(), { customerId: t.about.kind === 'customer' ? t.about.id : null, phone: t.phone });
  if (!r.ok) return { message: 'The calls and texts cannot be read right now. Open the page again in a moment.' };
  return { lines: r.data.events.map(callLine).slice(0, 50) };
}
