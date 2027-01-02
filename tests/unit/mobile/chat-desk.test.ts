import { expect, test, vi } from 'vitest';

// REQ-112: an alert's address (/staff/chat?c=) opens the chat in the app, which is what reads the alert for everybody (0138).
const ID = '11111111-1111-4111-8111-111111111111', opened: unknown[] = [];
vi.mock('@/server/chat', () => ({ staffChatDb: { inbox: async () => ({ chats: [] }), thread: async (_: string, p: { id: string }) => { opened.push(p.id); return { id: p.id, number: 'LC-1', status: 'waiting', name: null, email: null, phone: null, page: null, reason: null, visitor_online: false, messages: [] }; } } }));
vi.mock('@/server/db', () => ({ call: async () => ({}), callNamed: async () => ({}) }));

test('the alert of a waiting chat and its row in the list open the same chat', async () => {
  const { chat } = await import('@/server/mobile/desks/misc');
  const at = (q: string) => chat({ staff: { id: 's1', role: 'sales' } as never, segs: [], path: '/staff/chat', query: new URLSearchParams(q) });
  expect((await at(`c=${ID}`))?.title).toBe('LC-1');
  expect((await at(`id=${ID}`))?.title).toBe('LC-1');
  expect(opened).toEqual([ID, ID]);
  expect((await at(''))?.title).toBe('Live chat');
});

test('the chats are kept from Production and Finance, as on the site', async () => {
  const { chat } = await import('@/server/mobile/desks/misc');
  const at = (role: string, q: string) => chat({ staff: { id: 's1', role } as never, segs: [], path: '/staff/chat', query: new URLSearchParams(q) });
  const before = opened.length;
  for (const role of ['production', 'finance']) { expect(await at(role, '')).toBeNull(); expect(await at(role, `c=${ID}`)).toBeNull(); }
  expect(opened).toHaveLength(before);
  for (const role of ['admin', 'support']) expect((await at(role, ''))?.title).toBe('Live chat');
});
