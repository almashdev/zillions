import { describe, expect, test, vi } from 'vitest';
import { changePrice, lastWords } from '@/features/orders/change-words';
import { VIEW_ONLY, VIEW_STOP, viewsAs } from '@/lib/view-as';
import { newProductLine, newsAsk } from '@/lib/product-news';
import { jobSteps, orderSteps } from '@/features/orders/step-fix';
vi.mock('server-only', () => ({}));
const { wantedOf } = await import('@/server/order-change');
const { dbMessage } = await import('@/server/db');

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

describe('view as (0237)', () => {
  const site = 'https://zillions.ink';
  test('counts on customer and public pages, never on staff pages', () => {
    for (const p of ['/', '/account', '/account/orders', '/shop/jobs/1', '/order/abc', '/checkout']) expect(viewsAs(p, null, true)).toBe(true);
    for (const p of ['/staff', '/staff/customers/1', '/admin', '/sso/callback', '/api/staff/view-as', '/api/tick', '/api/m/v1/me']) expect(viewsAs(p, null, true)).toBe(false);
    expect(viewsAs('/staffing', null, true)).toBe(true);
    expect(viewsAs('/account', null, false)).toBe(false);
  });
  test('a shared route answers the page that calls it', () => {
    expect(viewsAs('/api/upload', `${site}/staff/orders/1`, true)).toBe(false);
    expect(viewsAs('/api/upload', `${site}/account`, true)).toBe(true);
    expect(viewsAs('/api/upload', null, true)).toBe(true);
    expect(viewsAs('/api/upload', 'not a page', true)).toBe(true);
  });
  test('stop always belongs to the view', () => expect(viewsAs(VIEW_STOP, `${site}/staff`, true)).toBe(true));
  test('the database refusal is said in plain words', () => expect(dbMessage({ code: '25006', message: 'cannot execute UPDATE in a read-only transaction' })).toBe(VIEW_ONLY));
});

describe('new products (0238)', () => {
  test('a product in one line', () => {
    expect(newProductLine({ methods: ['screen_print', 'dtf', 'embroidery'], colours: 12 })).toBe('Screen printing, DTF printing or embroidery, in 12 colours');
    expect(newProductLine({ methods: ['embroidery'], colours: 1 })).toBe('Embroidery');
    expect(newProductLine({ methods: [], colours: 0 })).toBe('Custom printing');
  });
  test('the question before sending names how many', () => {
    expect(newsAsk(1, 1)).toBe('Send this product to 1 person now? It cannot be called back.');
    expect(newsAsk(3, 1204)).toBe('Send these 3 products to 1,204 people now? It cannot be called back.');
  });
});
