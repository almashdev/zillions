import { beforeEach, expect, test, vi } from 'vitest';
const m = vi.hoisted(() => ({ calls: [] as Array<[string, unknown]>, owner: null as string | null }));
vi.mock('server-only', () => ({}));
vi.mock('@/server/db', () => ({ call: async (name: string, p: Record<string, unknown>) => {
  m.calls.push([name, p]);
  if (name === 'chat_mine') return m.owner === null || m.owner === p.client;
  return name === 'chat_open' ? { ok: true, token: 'a'.repeat(64), messages: [] } : { ok: true, messages: [{ id: 1, sender: 'staff', body: 'Hi Rory' }] };
} }));
vi.mock('@/server/site-ai', () => ({ siteAi: () => null }));
import { chatVisitor } from '@/server/chat';
import { fixable, type StaffPayment } from '@/features/orders/payment-words';

const token = 'b'.repeat(64);
beforeEach(() => { m.calls.length = 0; m.owner = null; });
test('a signed-in customer opens the chat as themselves, whatever the phone says', async () => {
  await chatVisitor({ action: 'open', email: 'other@example.test', name: 'Somebody', client: 'x@example.test', page: '/chat' }, 'rory@example.test');
  expect(m.calls.at(-1)![1]).toMatchObject({ client: 'rory@example.test', name: undefined, email: undefined });
});
test('a visitor cannot name a customer', async () => {
  await chatVisitor({ action: 'open', client: 'rory@example.test', page: '/' }, null);
  expect(m.calls.at(-1)![1]).not.toHaveProperty('client');
});
test("every action on a customer's chat is refused to anybody else, before it is read or written", async () => {
  m.owner = 'rory@example.test';
  for (const action of ['poll', 'typing', 'taste', 'send', 'contact', 'person']) for (const who of [null, 'sam@example.test']) {
    m.calls.length = 0;
    expect(await chatVisitor({ action, token, text: 'Hi', email: 'sam@example.test' }, who), action).toEqual({ ok: false, error: 'not_found' });
    expect(m.calls.map((c) => c[0])).toEqual(['chat_mine']);
  }
  expect(await chatVisitor({ action: 'poll', token }, 'rory@example.test')).toMatchObject({ ok: true });
});
test('a credited payment is not offered to be put right', () => {
  const p = { id: '1', kind: 'payment', method: 'etransfer' } as StaffPayment;
  expect(fixable({ status: 'new', payments: [p, { ...p, id: '2', credit_from: 'ZL-1' }] }).map((x) => x.id)).toEqual(['1']);
});
