import { expect, test } from 'vitest';
import { typedMoney } from '@/lib/typed-money';
import { prepareFields } from '@/server/staff-allowed';
import { vi } from 'vitest';

vi.mock('server-only', () => ({}));

test.each([['12.50', '12.50'], ['12,50', '12.50'], ['12,5', '12.5'], ['$1,250', '1250'], ['1,250.00', '1250.00'], ['1.250,00', '1250.00'], ['1 250,00', '1250.00'], ['$1,234,567.89', '1234567.89'], ['-5,25', '-5.25'], [',50', '0.50'], ['.5', '0.5'], ['-,5', '-0.5'], ['0,005', '0.005'], ['12,5%', '12.5'], ['1,2,3', '123'], ['12,', '12'], ['12.', '12'], ['1\u202f250,50', '1250.50'], ['', ''], [null, ''], ['abc', 'abc']])('%s is %s', (typed, read) => { expect(typedMoney(typed)).toBe(read); });

test('the database gets a decimal comma as a point, and words stay as typed', () => {
  const staff = { id: 'x' } as never;
  expect(prepareFields('order_charge', { amount: '12,50', what: 'Rush, 12,50' }, staff)).toEqual({ ok: true, p: { amount: '12.50', what: 'Rush, 12,50' } });
  expect(prepareFields('shop_plan_price', { price: '1,250' }, staff)).toEqual({ ok: true, p: { price: '1250' } });
  expect(prepareFields('order_payment', { amount: '' }, staff)).toEqual({ ok: true, p: { amount: '' } });
  expect(prepareFields('expense_add', { amount: '49,95', tax: '5,75', note: '5,75' }, staff)).toEqual({ ok: true, p: { amount: '49.95', tax: '5.75', note: '5,75' } });
  expect(prepareFields('ledger_entry', { debit_1: '1,250', credit_2: '12,50', account_1: '1,10' }, staff)).toEqual({ ok: true, p: { debit_1: '1250', credit_2: '12.50', account_1: '1,10' } });
});
