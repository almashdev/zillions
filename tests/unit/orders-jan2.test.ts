import { describe, expect, test, vi } from 'vitest';
import { changePrice, lastWords } from '@/features/orders/change-words';
import { jobSteps, orderSteps } from '@/features/orders/step-fix';
vi.mock('server-only', () => ({}));
const { wantedOf } = await import('@/server/order-change');

describe('a change to a confirmed order', () => {
  const rows: Array<{ item: string; name: string; sizes: Record<string, number> }> = [{ item: 'a', name: 'Essential T-Shirt', sizes: { M: 10 } }, { item: 'b', name: 'Mug', sizes: {} }];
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

describe('a step put right', () => {
  test('print jobs lead shipped and delivered', () => {
    expect(orderSteps('in_production', [{ status: 'printing' }]).map(([s]) => s)).toEqual(['paid', 'in_production']);
    expect(orderSteps('shipped', [{ status: 'shipped' }])).toEqual([]);
    expect(orderSteps('shipped', [{ status: 'cancelled' }]).map(([s]) => s)).toEqual(['paid', 'in_production', 'shipped', 'delivered']);
  });
  test('the step of now only takes another day', () => expect(jobSteps('printed').find(([s]) => s === 'printed')![1]).toBe('Printed (now): only the day'));
  test.each(['new', 'cancelled', 'refunded'])('nothing for an order that is %s', (s) => expect(orderSteps(s, [])).toEqual([]));
  test('nor for a job without a press', () => expect([jobSteps('unrouted'), jobSteps('cancelled')]).toEqual([[], []]));
});
