import { describe, expect, test, vi } from 'vitest';
import { changePrice, lastWords } from '@/features/orders/change-words';
vi.mock('server-only', () => ({}));
const { wantedOf } = await import('@/server/order-change');

describe('a change to a confirmed order', () => {
  const rows = [{ item: 'a', name: 'Essential T-Shirt', sizes: { M: 10 } }, { item: 'b', name: 'Mug', sizes: {} }];
  test('what was typed, by line and size; an empty box is none', () => {
    expect([...wantedOf(rows, { s_0_M: '12', s_0_2XL: '', q_1: ' 40 ' })]).toEqual([['a', { sizes: { M: 12, '2XL': 0 } }], ['b', { quantity: 40 }]]);
    expect(wantedOf(rows, {}).size).toBe(0);
  });
  test.each(['1.5', '-2', 'ten', '1e3', '999999'])('"%s" is not a number of pieces', (v) => { expect(() => wantedOf(rows, { s_0_M: v })).toThrow('whole number'); expect(() => wantedOf(rows, { q_1: v })).toThrow('whole number'); });
  test('the price in words', () => {
    expect(changePrice({ from_cents: 36725, to_cents: 50285 })).toBe('The new total is $502.85: $135.60 more, tax and shipping included.');
    expect(changePrice({ from_cents: 36725, to_cents: 20905 })).toBe('The new total is $209.05: $158.20 less, tax and shipping included.');
    expect(changePrice({ from_cents: 36725, to_cents: 36725 })).toBe('The total stays $367.25.');
  });
  test('the last one in words', () => expect(lastWords({ status: 'declined', asked_by: 'customer', lines: ['Delivered by May 1, 2027'], reason: 'The press is full.', at: '' })).toBe('The last change was declined: Delivered by May 1, 2027. The press is full.'));
});
