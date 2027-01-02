import 'server-only';
import { randomInt } from 'node:crypto';
import { cleanGiftCode, giftMoney, giftUsed, showGiftCode, type GiftAsked, type GiftShop } from '@/lib/gift-cards';
import { checkCardForms } from './airwallex';
import { call, cached } from './db';
import { renderGiftCard } from './email';
import { str } from './http';
import { allowed, sha256 } from './session';
import { currentTenant } from './tenant';

// Gift cards (0239): asked for on the site or in the app, paid by e-Transfer, made by the server on the day they are sent.
// The code leaves this process once, inside the email; the database holds its fingerprint.
const LETTERS = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
const newCode = () => Array.from({ length: 16 }, () => LETTERS[randomInt(LETTERS.length)]).join('');
export const GIFT_TOKEN = /^[0-9a-f]{48}$/;
const SLOW = { ok: false as const, message: 'That is a lot of tries. Wait ten minutes and try again.' };
const NO_CODE = { ok: false as const, message: 'A gift card code has 16 letters and numbers, like ABCD-EFGH-JKMN-PQRS. Copy it from the email.' };

/** Are cards sold, and is there one to use? Only in our own shop: a print shop's store has none. */
export async function giftShop(): Promise<GiftShop | null> {
  const [t, g] = await Promise.all([currentTenant(), cached('gift_cards_public', 60_000, () => call<GiftShop>('gift_cards_public')).catch(() => null)]);
  return t?.is_platform && g && (g.enabled || g.used) ? g : null;
}
export const giftAsked = (token: string) => (GIFT_TOKEN.test(token) ? call<GiftAsked | null>('gift_card_by_token', token) : Promise.resolve(null));

export type GiftAnswer = { ok: boolean; message?: string; token?: string; balance_cents?: number; end?: string };
/** The steps of a person who buys or checks a card: ask, said (the e-Transfer was sent) and balance. */
export async function giftDo(what: string, b: Record<string, unknown>): Promise<GiftAnswer> {
  if (!(await currentTenant())?.is_platform) return { ok: false, message: 'Gift cards are not sold in this store.' };
  if (what === 'ask') {
    if (!(await allowed('gift_ask', 6, '10 minutes'))) return SLOW;
    const p = Object.fromEntries(['dollars', 'name', 'email', 'for', 'for_name', 'for_email', 'message', 'send_on'].map((k) => [k, str(b[k], 400) ?? '']));
    const r = await call<{ token: string }>('gift_card_request', p);
    return { ok: true, token: r.token };
  }
  if (what === 'said') { await call('gift_card_said', str(b.token, 64) ?? ''); return { ok: true, message: 'Thank you. We accept it by hand, then the card is sent.' }; }
  if (what === 'balance') {
    if (!(await allowed('gift_code', 10, '10 minutes'))) return SLOW;
    const c = cleanGiftCode(str(b.code, 60) ?? '');
    if (!c) return NO_CODE;
    const r = await call<{ end: string; balance_cents: number } | null>('gift_card_balance', sha256(c));
    return r ? { ok: true, ...r, message: r.balance_cents > 0 ? `${giftMoney(r.balance_cents)} is on the card that ends in ${r.end}.` : `The card that ends in ${r.end} is used up.` } : { ok: false, message: 'We do not know this code. Check it in the email. A card that was sent again has a new code.' };
  }
  return { ok: false, message: 'That is not something we can do here.' };
}

/** Pay what an order owes with a card. The card form of the old amount closes at once. */
export async function giftPay(orderToken: string, typed: string): Promise<GiftAnswer> {
  if (!(await allowed('gift_code', 10, '10 minutes'))) return SLOW;
  const c = cleanGiftCode(typed);
  if (!c) return NO_CODE;
  const r = await call<{ order_id: string; paid_cents: number; left_cents: number; due_cents: number }>('gift_card_pay', orderToken, sha256(c));
  await checkCardForms(r.order_id).catch(() => {});
  return { ok: true, message: giftUsed(r) };
}

interface Due { id: string; to: string; to_name: string | null; from_name: string; message: string | null; amount: string }
/** Tick job: cards that are paid and whose day has come. One that fails to go is a To do for Support. */
export async function sendGiftCards(): Promise<number> {
  let n = 0;
  for (const g of await call<Due[]>('gift_cards_due')) {
    const code = newCode(), m = await renderGiftCard({ first_name: (g.to_name ?? g.from_name).split(' ')[0]!, from_name: g.to_name ? g.from_name : null, message: g.message, amount: g.amount, code: showGiftCode(code) });
    if (await call<boolean>('gift_card_deliver', g.id, sha256(code), code.slice(-4), m.subject, m.html, m.text)) n++;
  }
  return n;
}
