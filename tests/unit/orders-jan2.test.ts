import { describe, expect, test, vi } from 'vitest';
import { changePrice, lastWords } from '@/features/orders/change-words';
import { readFileSync } from 'node:fs';
import { NextRequest } from 'next/server';
import { VIEW_ENDED, VIEW_MS, VIEW_ONLY, VIEW_STOP, viewKeyMade, viewsAs } from '@/lib/view-as';
import { newProductLine, newsAsk } from '@/lib/product-news';
import { TEMPLATES } from '../../emails/templates';
import { jobSteps, orderSteps } from '@/features/orders/step-fix';
vi.mock('server-only', () => ({}));
const asked = vi.hoisted(() => ({ view: null as string | null, calls: [] as string[] }));
vi.mock('@/server/view-as', () => ({ viewKey: async () => asked.view, VIEW_COOKIE: 'zil_view' }));
vi.mock('postgres', () => ({ default: () => { const q = { unsafe: async (t: string) => { asked.calls.push(t); return [{ r: { status: 'new', due_cents: 5000, intent_id: null } }]; } }; return { ...q, begin: async (_: string, f: (x: typeof q) => unknown) => f(q) }; } }));
const { wantedOf } = await import('@/server/order-change');
const { dbMessage } = await import('@/server/db');
const { proxy } = await import('@/proxy');
const { orderIntent } = await import('@/server/airwallex');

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
  test('a page that stayed open after the view ended writes nothing', async () => {
    const post = (key: string) => proxy(new NextRequest(`${site}/api/order/change`, { method: 'POST', headers: { host: 'zillions.ink', origin: site, referer: `${site}/order/abc`, cookie: `zil_view=${key}` } }));
    const now = post(viewKeyMade('k')), late = post(viewKeyMade('k', Date.now() - VIEW_MS - 1));
    expect([now.status, await now.text()]).toEqual([403, VIEW_ONLY]);
    expect([late.status, await late.text()]).toEqual([403, VIEW_ENDED]);
  });
  test('looking at an order opens no card payment', async () => {
    process.env.DATABASE_URL ??= 'postgres://nobody@127.0.0.1:1/none';
    const createIntent = vi.fn(async () => ({ id: 'int_1', status: 'requires_payment_method', amountCents: 5000, clientSecret: 's' }));
    const open = () => orderIntent({ createIntent } as unknown as Parameters<typeof orderIntent>[0], { id: 'o', number: 'Z-1' });
    asked.view = 'h';
    expect(await open()).toBeNull();
    expect([createIntent.mock.calls.length, asked.calls.length]).toEqual([0, 0]);
    asked.view = null;
    expect((await open())?.id).toBe('int_1');
    expect(createIntent).toHaveBeenCalledTimes(1);
  });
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

test('the app says the same about an email link (0236)', () => expect(readFileSync('apps/zillions-native/src/email-link.ts', 'utf8')).toBe(readFileSync('src/lib/email-link.ts', 'utf8')));
test('the email that joins two accounts names both and opens the page that says so (0236)', () => {
  const m = JSON.stringify(TEMPLATES.account_merge_confirm!.build({ email: 'keep@example.test', other: 'goes@example.test', what: ['2 orders'], token: 'a'.repeat(48) }, { origin: 'https://zillions.example.test' } as Parameters<(typeof TEMPLATES)[string]['build']>[1]));
  for (const x of ['keep@example.test', 'goes@example.test', '2 orders', `https://zillions.example.test/account/email?t=${'a'.repeat(48)}&join=1`]) expect(m).toContain(x);
});
