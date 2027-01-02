import { orderLine, type Progress } from '@/lib/order-steps';
import { longDay } from '@/lib/clock';
import { trackingLink } from '@/lib/tracking';

// "Where is my order?" in the chat of a signed-in customer, answered at once from their own orders with the words of the order page. Only
// that plain question: one more thing in the message (late, wrong, half came, call me, add five) goes on to the assistant and a person.
const THING = '(?:my|our) (?:\\w+ )?(?:orders?|package|parcel|shipment|t-?shirts?|shirts?|hoodies?|hats?|merch)';
const ASKS = new RegExp(`\\bwhere(?:'s|s| is| are)? ${THING}(?: is| are)?\\b|\\b(?:the )?(?:status|update|updates|news) (?:of|on|for|about) ${THING}\\b|\\btrack ${THING}\\b|\\b${THING} status\\b|\\b(?:has|have|did|is|are) ${THING} (?:been |get )?(?:ship|shipped|sent|on (?:its|the|their) way|ready)\\b|\\bwhen (?:will|does|do|is|are) ${THING} (?:arrive|arriving|ship|shipping|come|coming|be here|get here)\\b|^order status\\b`, 'i');
const NUMBER = /(?:\b(?:order|number|no\.?) )*(?:#|\bz[- ]?)?(\d{4,})\b/gi;
const FILLER = /\b(hi|hello|hey|there|good|morning|afternoon|evening|please|pls|thanks|thank|you|so|much|yet|now|right|today|any|is|what|what's|whats|the|can|could|i|get|have|know|tell|me|do|want|to|like|would|just|wondering|checking|and|at|with|its|it's)\b/gi;
const asked = (t: string) => t.normalize('NFKC').replace(/\u2019/g, "'").replace(/\s+/g, ' ').trim();
export const asksMyOrder = (text: string): boolean => {
  const t = asked(text);
  return t.length <= 200 && ASKS.test(t) && !/\w/.test(t.replace(ASKS, ' ').replace(NUMBER, ' ').replace(FILLER, ' '));
};

export interface ChatOrder { number: string; token: string | null; status: string; held?: boolean; owed_cents: number; expected_from: string | null; expected_to: string | null; tracking: string | null }
const MOVING = ['paid', 'in_production', 'shipped'];
/** The orders the question is about, or none when a person must look: no order, a number that is not theirs, one past the day we promised, or an unpaid one beside a finished one. */
export function ordersAsked(text: string, orders: readonly ChatOrder[], today: string): ChatOrder[] {
  const named = [...asked(text).matchAll(NUMBER)].map((m) => m[1]!), moving = orders.filter((o) => MOVING.includes(o.status));
  const about = named.length ? named.map((n) => orders.find((o) => o.number.replace(/\D/g, '') === n)) : moving.length ? moving : orders.every((o) => o.status === 'new') || orders[0]?.status !== 'new' ? orders.slice(0, 1) : [];
  if (about.length > 4 || about.some((o) => !o || !o.token || (MOVING.includes(o.status) && o.expected_to !== null && o.expected_to.slice(0, 10) < today))) return [];
  return about as ChatOrder[];
}
export function orderWords(o: ChatOrder, p: Progress, eTransfer: boolean): string {
  const track = trackingLink(o.tracking), sent = o.status === 'shipped';
  const now = orderLine(p, eTransfer).replace('Approve it below and', 'Approve it on the page of the order and');
  const due = MOVING.includes(o.status) && !o.held && o.expected_to ? ` We expect it with you ${o.expected_from && o.expected_from !== o.expected_to ? `between ${longDay(o.expected_from)} and ${longDay(o.expected_to)}` : `by ${longDay(o.expected_to)}`}.` : '';
  const owed = o.status !== 'new' && !o.held && o.owed_cents > 0 ? ' A part of it is still to pay: the page of the order shows it.' : '';
  return `Order ${o.number}: ${now}${due}${owed}${sent && o.tracking ? ` Tracking number ${o.tracking}${track ? ` with ${track.carrier}: ${track.url}` : '.'}` : ''}`;
}
