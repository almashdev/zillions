// A change to a confirmed order (0234): the shapes and the words the customer's page, the team's page and the app share.
export interface OpenChange { id: string; asked_by: 'customer' | 'staff'; lines: string[]; note?: string; from_cents: number; to_cents: number; at: string; until: string; by?: string }
export interface ChangeView { /** why nothing can be changed any more */ stop: string | null; /** why the sizes and pieces stay */ pieces_stop: string | null; open: OpenChange | null; last: { status: string; asked_by: string; lines: string[]; reason?: string; at: string } | null }
export interface ChangeLine { item: string; name: string; color: string; sizes: Record<string, number>; quantity: number; offered: string[] }

const cad = (cents: number) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(cents / 100);
/** What the change does to the total, for the side that reads it. */
export function changePrice(c: Pick<OpenChange, 'from_cents' | 'to_cents'>): string {
  const d = c.to_cents - c.from_cents;
  return d === 0 ? `The total stays ${cad(c.from_cents)}.` : `The new total is ${cad(c.to_cents)}: ${cad(Math.abs(d))} ${d > 0 ? 'more' : 'less'}, tax and shipping included.`;
}
const ENDED: Record<string, string> = { accepted: 'was accepted', declined: 'was declined', withdrawn: 'was taken back', expired: 'ended without an answer' };
export const lastWords = (l: NonNullable<ChangeView['last']>): string => `The last change ${ENDED[l.status] ?? l.status}: ${l.lines.join('. ')}.${l.reason ? ` ${l.reason}` : ''}`;

/** The team's side, on the site and in the app. */
export const changeBy = (o: OpenChange): string => (o.asked_by === 'customer' ? 'The customer asks for this change.' : `${o.by ?? 'We'} asked the customer for this change. The customer answers it.`);
export const ASK_WAYS = [['price', 'Show me the new price first'], ['ask', 'Send it to the customer']] as const;
export const CHANGE_RUSH = 'The price follows the price list by itself. An earlier day has no price of its own: add a rush charge under Price when it needs one. The order changes only when the customer accepts.';
