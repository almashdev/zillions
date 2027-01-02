import { expect, test } from 'vitest';
import { asksMyOrder, myOrderAnswer, type ChatOrder } from '@/features/chat/my-order';

const o = (p: Partial<ChatOrder>): ChatOrder => ({ number: 'Z-10001', status: 'in_production', expected_from: '2027-01-08', expected_to: '2027-01-12', tracking: null, ...p });

test('the plain question is known in the ways people type it', () => {
  for (const t of ['Where is my order?', 'wheres my order', 'where’s my order Z-10001', 'Any update on my order?', 'status of my order', 'track my package', 'has my order shipped yet', 'When will my hoodies arrive?', 'order status', 'is my order ready'])
    expect(asksMyOrder(t), t).toBe(true);
});
test('anything beside it goes on to the assistant or a person', () => {
  for (const t of ['My order is late, where is my order', 'where is my order, the last one came damaged', 'when will my order arrive if I pay today', 'How long does an order take?', 'I want to change my order', 'where is my order confirmation for the payment', 'Where are you located?', 'I want to order 50 shirts'])
    expect(asksMyOrder(t), t).toBe(false);
});
test('it says what each order of theirs is, and when it comes', () => {
  expect(myOrderAnswer('where is my order', [o({})], '2027-01-02')).toMatch(/^Order Z-10001: in production\. We expect it with you between January 8, 2027 and January 12, 2027\./);
  expect(myOrderAnswer('where is my order', [o({ status: 'new', expected_to: null })], '2027-01-02')).toMatch(/waits for its payment/);
  expect(myOrderAnswer('where is my order', [o({ status: 'shipped', tracking: '1Z999AA10123456784' })], '2027-01-02')).toMatch(/Tracking number 1Z999AA10123456784 with UPS: https:\/\/www\.ups\.com\/track\?tracknum=1Z999AA10123456784\n/);
  const two = myOrderAnswer('where is my order', [o({ number: 'Z-10002' }), o({}), o({ number: 'Z-9000', status: 'delivered' })], '2027-01-02')!;
  expect(two).toContain('Z-10002'); expect(two).toContain('Z-10001'); expect(two).not.toContain('Z-9000');
  expect(myOrderAnswer('where is my order z10001', [o({ number: 'Z-10002' }), o({})], '2027-01-02')).not.toContain('Z-10002');
  expect(myOrderAnswer('where is my order', [o({ status: 'delivered' })], '2027-01-20')).toMatch(/delivered\./);
});
test('a person looks when there is no order, when the number is not theirs, and when the promised day is over', () => {
  expect(myOrderAnswer('where is my order', [], '2027-01-02')).toBeNull();
  expect(myOrderAnswer('where is my order Z-77777', [o({})], '2027-01-02')).toBeNull();
  expect(myOrderAnswer('where is my order', [o({})], '2027-01-13')).toBeNull();
});
