import { longDay } from './clock';

// Gift cards (0244): the shapes and the words the site, the staff desk and the app share.
export interface GiftShop { enabled: boolean; amounts_cents: number[]; min_cents: number; max_cents: number; /** a card was sold once: its balance can be checked and it pays an order */ used: boolean }
export interface GiftAsked { number: string; status: 'waiting' | 'active' | 'cancelled' | 'void'; cents: number; first_name: string; for_name: string | null; for_email: string; send_on: string | null; said_at: string | null; sent_at: string | null; etransfer_email: string | null; answer: string | null; contact: string | null }
export interface GiftMove { kind: 'issue' | 'use' | 'back' | 'void'; cents: number; at: string; order_id: string | null; order: string | null; by: string | null; note: string | null }
export interface GiftRow { id: string; number: string; status: GiftAsked['status']; cents: number; balance_cents: number; buyer_name: string; buyer_email: string; for_name: string | null; for_email: string; message: string | null; send_on: string | null; said_at: string | null; paid_at: string | null; sent_at: string | null;
  code_end: string | null; trouble: string | null; created_at: string; answer: string | null; pay_ref: string | null; moves: GiftMove[] }
export interface GiftDesk { enabled: boolean; owed_cents: number; waiting: number; rows: GiftRow[] }

const cad = (cents: number) => new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD', minimumFractionDigits: cents % 100 ? 2 : 0 }).format(cents / 100);
export const giftMoney = cad;
export const GIFT_KEEPS = 'A gift card keeps its value until it is used. It pays for anything on zillions.ink, tax and shipping included, and what is left stays on the card.';

/** A code as typed or pasted: capitals and numbers only, or null when it cannot be one. */
export function cleanGiftCode(typed: string): string | null {
  const c = typed.toUpperCase().replace(/[^A-Z0-9]/g, '');
  return /^[2-9A-HJKMNP-Z]{16}$/.test(c) ? c : null;
}
/** ABCD-EFGH-JKMN-PQRS */
export const showGiftCode = (c: string): string => c.match(/.{4}/g)!.join('-');

export const giftUsed = (r: { paid_cents: number; left_cents: number; due_cents: number }): string => `Your gift card paid ${cad(r.paid_cents)}. ${r.due_cents > 0 ? `${cad(r.due_cents)} is still to pay.` : 'Your order is paid.'} ${r.left_cents > 0 ? `${cad(r.left_cents)} is left on the card.` : 'The card is used up.'}`;
/** Where the card is, for the buyer. */
export function giftState(g: GiftAsked): string {
  const who = g.for_name ?? 'you';
  if (g.status === 'waiting') return g.said_at ? 'You told us the e-Transfer was sent. We accept it by hand, then the card is made.' : 'It waits for your payment. The card is made and sent when the money is in.';
  if (g.status === 'cancelled') return 'This request is closed. Nothing was charged. Ask for a new card any time.';
  if (g.status === 'void') return 'This card was taken back. Write to us if that is not right.';
  if (g.sent_at) return `Paid and sent to ${who} at ${g.for_email}. The code is only in that email. If it did not arrive, write to us and we send a new one.`;
  return g.send_on ? `Paid. We send it to ${who} on ${longDay(g.send_on)}.` : `Paid. It is on its way to ${who} by email.`;
}

// ---- the staff desk
export const GIFT_PURPOSE = 'Gift cards people asked for, paid and used. A card is made only when Finance says its money is in the bank account.';
export const GIFT_OFF = 'Gift cards are switched off: nobody can buy one. An Admin turns them on in Settings, Gift cards. Cards that were sold keep working.';
export const GIFT_SHOW = [['open', 'Open'], ['all', 'All']] as const;
export const GIFT_VOID = 'Take this card back? Its code stops at once and what is on it leaves the books. Send the money back from the bank first.';
export const GIFT_RESEND = 'Send a new code? The old code stops at once.';
export const giftBadge = (r: GiftRow): string => r.status === 'waiting' ? (r.said_at ? 'says it was sent' : 'waiting for payment') : r.status === 'active' ? (r.balance_cents === 0 ? 'used up' : r.trouble ? 'not sent' : r.sent_at ? 'sent' : 'to send') : r.status === 'void' ? 'taken back' : 'cancelled';
export const giftLine = (r: GiftRow): string => [`${cad(r.cents)}${r.status === 'active' && r.balance_cents !== r.cents ? `, ${cad(r.balance_cents)} left` : ''}`, `from ${r.buyer_name} (${r.buyer_email})`, r.for_name ? `to ${r.for_name} (${r.for_email})` : r.for_email !== r.buyer_email ? `to ${r.for_email}` : 'for themselves'].join(', ');
export const giftMore = (r: GiftRow): string[] => [
  ...(r.trouble ? [r.trouble] : []), ...(r.send_on && !r.sent_at ? [`Send on ${longDay(r.send_on)}`] : []), ...(r.code_end ? [`The code ends in ${r.code_end}`] : []), ...(r.pay_ref ? [`e-Transfer ${r.pay_ref}`] : []), ...(r.message ? [`Message: ${r.message}`] : []),
  ...r.moves.filter((m) => m.kind !== 'issue').map((m) => `${m.kind === 'use' ? 'Used' : m.kind === 'back' ? 'Given back' : 'Taken back'} ${cad(Math.abs(m.cents))}${m.order ? ` on ${m.order}` : ''}${m.by ? ` by ${m.by}` : ''}${m.note ? `: ${m.note}` : ''}`)];
export const GIFT_ACTS = { paid: 'Record its e-Transfer', accepted: (cents: number) => `I accepted it and ${cad(cents)} is in the bank account`, resend: 'Send a new code', email: 'Send it to another email', cancel: 'Cancel the request', cancelAsk: 'Cancel this request? The buyer is not emailed. If their e-Transfer still arrives, you can record it here.',
  void: 'Take it back', why: 'Why (staff read it)', sent: 'I sent the money back, or it never arrived' };
/** What a person can do with a card now. The database checks each again. */
export const giftDoes = (r: GiftRow, mayPay: boolean) => { const left = r.status === 'active' && r.balance_cents > 0;
  return { paid: mayPay && (r.status === 'waiting' || r.status === 'cancelled'), resend: left && !!(r.sent_at || r.trouble), email: left || r.status === 'waiting', cancel: r.status === 'waiting', void: mayPay && left }; };
export const giftOwed = (d: GiftDesk): string => `${cad(d.owed_cents)} is on cards that were sold and not used yet. ${d.waiting === 1 ? '1 card waits' : `${d.waiting} cards wait`} for payment.`;
export const giftNone = (looked: boolean, show: string): string => looked ? 'No gift card matches that.' : show === 'all' ? 'No gift card was asked for yet.' : 'No open gift card.';
