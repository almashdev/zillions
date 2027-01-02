import { expect, test } from 'vitest';
import { asksMyOrder, ordersAsked, orderWords, type ChatOrder } from '@/features/chat/my-order';
import type { Progress } from '@/lib/order-steps';

const T = '2027-01-02';
const o = (p: Partial<ChatOrder> = {}): ChatOrder => ({ number: 'Z-10001', token: 't', status: 'in_production', owed_cents: 0, expected_from: '2027-01-08', expected_to: '2027-01-12', tracking: null, ...p });
const words = (x: ChatOrder, p: Partial<Progress> = {}) => orderWords(x, { status: x.status, held: x.held, proof: null, etransfer_sent_at: null, ...p } as Progress, true);
const numbers = (text: string, orders: ChatOrder[]) => ordersAsked(text, orders, T).map((x) => x.number);

test('the plain question is known in the ways people type it', () => {
  for (const t of ['Where is my order?', 'wheres my order', 'where’s my order Z-10001', 'Hi, any update on my order?', 'status of my order', 'track my package please', 'has my order shipped yet', 'When will my hoodies arrive?', 'order status', 'is my order ready', 'Where is my order #10002', 'hey can you tell me where my order is'])
    expect(asksMyOrder(t), t).toBe(true);
});
test('one more thing in the message goes on to the assistant or a person', () => {
  for (const t of ['My order is late, where is my order', 'where is my order, the last one came damaged', 'when will my order arrive if I pay today', 'How long does an order take?', 'I want to change my order', 'Where are you located?',
    'Where is my order? I have not received it', 'where is my order? It says delivered but nothing came', 'where is my order, it still has not shown up', 'Where is my order, I only got half', 'where is my order, I need it by Friday', 'where is my order, call me', 'where is my order and can I add 5 shirts',
    'Where is the order form?', 'where is the order button', 'Where is my order history?', 'where are the hats', 'where is our merch store', 'when do my hoodies come back in stock'])
    expect(asksMyOrder(t), t).toBe(false);
});
test('it answers about the orders that are on their way through us, or the ones they name', () => {
  const unpaid = (n: string) => o({ number: n, status: 'new', expected_to: null });
  expect(numbers('where is my order', [unpaid('Z-10009'), unpaid('Z-10008'), unpaid('Z-10007'), o()])).toEqual(['Z-10001']);
  expect(numbers('where is my order', [o({ number: 'Z-10002' }), o(), o({ number: 'Z-9000', status: 'delivered' })])).toEqual(['Z-10002', 'Z-10001']);
  expect(numbers('where is my order', [unpaid('Z-10009')])).toEqual(['Z-10009']);
  expect(numbers('where is my order', [o({ status: 'delivered' }), unpaid('Z-9999')])).toEqual(['Z-10001']);
  for (const t of ['where is my order Z-10001', 'where is my order #10001', 'where is my order 10001', 'where is my order z 10001']) expect(numbers(t, [o({ number: 'Z-10002' }), o()]), t).toEqual(['Z-10001']);
  expect(numbers('where is my order Z-10001 and Z-10002', [o({ number: 'Z-10002' }), o()])).toEqual(['Z-10001', 'Z-10002']);
});
test('a person looks when it cannot be said', () => {
  expect(numbers('where is my order', [])).toEqual([]);
  expect(numbers('where is my order #77777', [o()])).toEqual([]);
  expect(numbers('where is my order', [o({ expected_to: '2027-01-01' })])).toEqual([]);
  expect(numbers('where is my order', [o({ status: 'new', number: 'Z-10009' }), o({ status: 'delivered' })])).toEqual([]);
});
test('the words are those of the order page', () => {
  expect(words(o())).toBe('Order Z-10001: Your order is being made. We expect it with you between January 8, 2027 and January 12, 2027.');
  expect(words(o({ status: 'paid' }), { proof: { version: 1, status: 'sent', sent_at: null, decided_at: null }, print_by: '2099-01-05' })).toMatch(/Your proof is ready\. Approve it on the page of the order and we start printing\. Approve it by/);
  expect(words(o({ status: 'new', expected_to: null }), { etransfer_sent_at: '2027-01-01T10:00:00Z' })).toMatch(/You told us the e-Transfer was sent/);
  expect(words(o({ owed_cents: 500 }))).toMatch(/A part of it is still to pay/);
  expect(words(o({ status: 'shipped', tracking: '1Z999AA10123456784' }))).toMatch(/Tracking number 1Z999AA10123456784 with UPS: https:\/\/www\.ups\.com\/track\?tracknum=1Z999AA10123456784$/);
});
