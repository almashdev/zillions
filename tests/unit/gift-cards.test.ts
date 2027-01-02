import { describe, expect, test } from 'vitest';
import { cleanGiftCode, giftBadge, giftDoes, giftLine, giftState, giftUsed, showGiftCode, type GiftAsked, type GiftRow } from '@/lib/gift-cards';
import { settingFields, settingValue } from '@/features/staff/setting-fields';
import { torontoDay } from '@/lib/clock';
import { footerGroups } from '@/features/layout/menu';

const row: GiftRow = { id: 'x', number: 'GC-10001', status: 'active', cents: 5000, balance_cents: 5000, buyer_name: 'Test Buyer', buyer_email: 'buyer@example.test', for_name: 'Test Friend', for_email: 'friend@example.test', message: null, send_on: null, said_at: null, paid_at: null, sent_at: null, code_end: null, trouble: null, created_at: '2027-01-02T15:00:00Z', answer: null, pay_ref: null, moves: [] };
const asked: GiftAsked = { number: 'GC-10001', status: 'waiting', cents: 5000, first_name: 'Test', for_name: null, for_email: 'buyer@example.test', send_on: null, said_at: null, sent_at: null, etransfer_email: null, answer: null, contact: null };

describe('gift cards', () => {
  test('a code is read as people type it, and a text that cannot be one never reaches the database', () => {
    expect(cleanGiftCode(' abcd-efgh jkmn.pqrs ')).toBe('ABCDEFGHJKMNPQRS');
    expect(showGiftCode('ABCDEFGHJKMNPQRS')).toBe('ABCD-EFGH-JKMN-PQRS');
    for (const bad of ['', 'ABCD', 'ABCD-EFGH-JKMN-PQRST', 'ABCD-EFGH-JKMN-PQR0', 'ABCD-EFGH-JKMN-PQRO']) expect(cleanGiftCode(bad), bad).toBeNull();
  });
  test('after a payment the buyer reads what was paid, what is left and what is still owed', () => {
    expect(giftUsed({ paid_cents: 5000, left_cents: 0, due_cents: 1250 })).toBe('Your gift card paid $50. $12.50 is still to pay. The card is used up.');
    expect(giftUsed({ paid_cents: 1250, left_cents: 3750, due_cents: 0 })).toBe('Your gift card paid $12.50. Your order is paid. $37.50 is left on the card.');
  });
  test('the page of a card says where it is and never says it is made before the money is in', () => {
    expect(giftState(asked)).toContain('waits for your payment');
    expect(giftState({ ...asked, said_at: 'x' })).toContain('We accept it by hand');
    expect(giftState({ ...asked, status: 'active', send_on: '2027-02-14', for_name: 'Test Friend' })).toBe('Paid. We send it to Test Friend on February 14, 2027.');
  });
  test('staff see only what can be done: Support records no money and takes nothing back', () => {
    expect(giftDoes({ ...row, status: 'waiting' }, true)).toEqual({ paid: true, resend: false, email: true, cancel: true, void: false });
    expect(giftDoes({ ...row, sent_at: 'x' }, false)).toEqual({ paid: false, resend: true, email: true, cancel: false, void: false });
    expect(Object.values(giftDoes({ ...row, sent_at: 'x', balance_cents: 0 }, true))).not.toContain(true);
    expect(giftBadge({ ...row, balance_cents: 0 })).toBe('used up');
    expect(giftLine({ ...row, balance_cents: 1000 })).toBe('$50, $10 left, from Test Buyer (buyer@example.test), to Test Friend (friend@example.test)');
  });
  test('an Admin types the offered amounts and the limits in dollars', () => {
    const base = { enabled: false, amounts: [25, 50], smallest_cents: 1000, largest_cents: 50000 }, f = settingFields('gift_cards', base);
    expect(f.map((x) => [x.label, x.value])).toEqual([['Enabled', 'false'], ['Amounts', '25, 50'], ['Smallest', '10.00'], ['Largest', '500.00']]);
    expect(settingValue('gift_cards', base, { v0: 'on', v1: '20, 40', v2: '20', v3: '400' })).toEqual({ ok: true, value: { enabled: true, amounts: [20, 40], smallest_cents: 2000, largest_cents: 40000 } });
  });
  test('the footer links the page only while gift cards exist here', () => {
    const has = (on: boolean) => footerGroups(true, on).some((g) => g.links.some(([, href]) => href === '/gift-cards'));
    expect([has(false), has(true), footerGroups(false, true).some((g) => g.links.some(([, h]) => h === '/gift-cards'))]).toEqual([false, true, false]);
  });
  test('a day in Toronto is written as a date box wants it', () => { expect(torontoDay()).toMatch(/^\d{4}-\d{2}-\d{2}$/); expect(torontoDay(365) > torontoDay()).toBe(true); });
});
