import { beforeEach, expect, test, vi } from 'vitest';
vi.mock('server-only', () => ({}));
const { call } = vi.hoisted(() => ({ call: vi.fn() }));
vi.mock('@/server/db', () => ({ call }));
vi.mock('@/server/my-orders', () => ({ myOrders: async () => [{ number: 'Z-10001', token: 'tok', status: 'in_production', owed_cents: 0, expected_from: null, expected_to: null, tracking: null }] }));
import { customerChat } from '@/server/chat';

const me = { id: 'c1', name: 'Rory Points', email: 'rory@example.test' }, token = 'a'.repeat(64);
const calls = (name: string) => call.mock.calls.filter((c) => c[0] === name).map((c) => c.slice(1));
beforeEach(() => { call.mockReset(); call.mockImplementation(async (name: string) => (name === 'chat_open_to' ? true : name === 'chat_open' ? { ok: true, token } : { ok: true, messages: [] })); });

test('a signed-in customer opens the chat as themselves, whatever the phone says, and it is theirs', async () => {
  await customerChat({ action: 'open', email: 'other@example.test', page: '/chat' }, me);
  expect(calls('chat_open')[0][0]).toMatchObject({ name: 'Rory Points', email: 'rory@example.test' });
  expect(calls('chat_mine')).toEqual([[token, 'c1']]);
});
test('a chat begun before they signed in becomes theirs with their next message', async () => {
  await customerChat({ action: 'send', token, text: 'Hi' }, me);
  expect(calls('chat_mine')).toEqual([[token, 'c1']]);
});
test('a visitor and reading stay as they came', async () => {
  await customerChat({ action: 'open', page: '/', email: 'me@example.test' }, null);
  expect(calls('chat_open')[0][0]).toMatchObject({ email: 'me@example.test' });
  await customerChat({ action: 'poll', token }, me);
  expect(calls('chat_mine')).toEqual([]);
});
test('the chat goes on when the note fails', async () => {
  call.mockImplementation(async (name: string) => { if (name === 'chat_mine') throw new Error('down'); return name === 'chat_open_to' ? true : { ok: true, token }; });
  expect(await customerChat({ action: 'open' }, me)).toMatchObject({ ok: true, token });
});
test("after the session ended nobody reads or writes in it with the key that stayed, and opening makes a new chat (0230)", async () => {
  call.mockImplementation(async (name: string, _t: unknown, who: unknown) => (name === 'chat_open_to' ? who === 'c1' : { ok: true, token, messages: [] }));
  for (const action of ['poll', 'typing', 'taste', 'send', 'contact', 'person']) for (const who of [null, { ...me, id: 'c2' }]) {
    call.mockClear();
    expect(await customerChat({ action, token, text: 'Hi', email: 'sam@example.test' }, who), action).toEqual({ ok: false, error: 'not_found' });
    expect(call.mock.calls.map((c) => c[0]), action).toEqual(['chat_open_to']);
  }
  await customerChat({ action: 'open', token }, null);
  expect(calls('chat_open')[0][0]).toMatchObject({ token: '' });
  expect(await customerChat({ action: 'poll', token }, me)).toMatchObject({ ok: true });
});
test('"where is my order" is answered from the orders of the account, and never for a visitor', async () => {
  call.mockImplementation(async (name: string) => (name === 'chat_open_to' ? true : name === 'chat_visitor_message' ? { ok: true, ai: true, history: [], messages: [] } : name === 'order_progress' ? { status: 'in_production' } : { ok: true, token, messages: [] }));
  await customerChat({ action: 'send', token, text: 'Where is my order?' }, me);
  expect(calls('chat_ai_reply')[0][1]).toMatchObject({ body: expect.stringContaining('Order Z-10001: Your order is being made.') });
  expect(calls('chat_handoff')).toEqual([]);
  call.mockClear();
  await customerChat({ action: 'send', token, text: 'Where is my order?' }, null);
  expect(JSON.stringify(calls('chat_ai_reply'))).not.toContain('Z-10001');
  call.mockClear();
  call.mockImplementation(async (name: string) => { if (name === 'chat_mine') throw new Error('down'); return name === 'chat_open_to' ? true : name === 'chat_visitor_message' ? { ok: true, ai: true, history: [], messages: [] } : { ok: true, token, messages: [] }; });
  await customerChat({ action: 'send', token, text: 'Where is my order?' }, me);
  expect(JSON.stringify(calls('chat_ai_reply')), 'a chat that is not theirs yet').not.toContain('Z-10001');
});
