import { escalationFor } from '@almash/kit/chat';
import { orderLabel, day } from '@/features/orders/OrderSummary';
import { trackingLink } from '@/lib/tracking';

// "Where is my order?" in the chat of a signed-in customer, answered at once from their own orders. Anything beside that plain question
// (late, wrong, cancel, change, pay) stays with the assistant and a person.
const THING = '(?:my|our|the) (?:\\w+ )?(?:order|orders|package|parcel|shipment|shirts?|t-?shirts?|hoodies?|hats?|merch|stuff)';
const ASKS = new RegExp(`\\bwhere(?:'s|s| is| are)? ${THING}\\b|\\b(?:status|update|news) (?:of|on|for|about) ${THING}\\b|\\btrack(?:ing)?(?: number| link)?(?: for| of)? ${THING}\\b|\\border status\\b|\\b(?:has|have|did|is|are) ${THING} (?:been )?(?:ship|shipped|sent|out|on (?:its|the|their) way|ready)\\b|\\bwhen (?:will|does|do|is|are|can) ${THING} (?:arrive|arriving|ship|shipping|come|coming|be|get)\\b`, 'i');
const MORE = /\b(late|delay\w*|overdue|lost|missing|never (came|arrived)|wrong|damag\w*|broken|cancel\w*|refund\w*|chang\w*|address|pay|paid|payment|invoice|proof|artwork|design|if i|before i|how long)\b/i;
export const asksMyOrder = (text: string): boolean => text.length <= 200 && ASKS.test(text.replace(/\u2019/g, "'")) && !MORE.test(text) && !escalationFor(text);

export interface ChatOrder { number: string; status: string; held?: boolean; expected_from: string | null; expected_to: string | null; tracking: string | null }
const line = (o: ChatOrder): string => {
  const track = trackingLink(o.tracking);
  if (o.held || o.status === 'new') return `Order ${o.number} waits for its payment. Its page says how to pay.`;
  if (o.status === 'shipped' && o.tracking) return `Order ${o.number} is on its way. Tracking number ${o.tracking}${track ? ` with ${track.carrier}: ${track.url}` : '.'}`;
  const due = ['paid', 'in_production', 'shipped'].includes(o.status) && o.expected_to ? ` We expect it with you ${o.expected_from && o.expected_from !== o.expected_to ? `between ${day(o.expected_from)} and ${day(o.expected_to)}` : `by ${day(o.expected_to)}`}.` : '';
  return `Order ${o.number}: ${orderLabel(o).toLowerCase()}.${due}`;
};
/** The answer, or null when a person must look: no order, a number that is not theirs, or one past the day we promised. */
export function myOrderAnswer(text: string, orders: readonly ChatOrder[], today: string): string | null {
  const open = orders.filter((o) => ['new', 'paid', 'in_production', 'shipped'].includes(o.status));
  const named = text.toUpperCase().match(/\bZ-?\d{3,}\b/)?.[0].replace(/^Z-?/, 'Z-');
  const about = named ? orders.filter((o) => o.number.toUpperCase() === named) : open.length ? open.slice(0, 3) : orders.slice(0, 1);
  if (!about.length || about.some((o) => o.status !== 'new' && open.includes(o) && o.expected_to !== null && o.expected_to.slice(0, 10) < today)) return null;
  return `${about.map(line).join('\n')}\nEvery step is under Your orders in your account. Ask for a person any time.`;
}
