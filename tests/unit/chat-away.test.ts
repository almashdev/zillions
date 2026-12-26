import { beforeEach, expect, test, vi } from 'vitest';

// A visitor who left gets every answer by email, and a second press of the same words sends one (REQ-035).
const keys: string[] = [];
vi.mock('@/server/db', () => ({ call: async (fn: string, ...a: unknown[]) => {
  if (fn === 'chat_thread') return { email: 'gone@example.test', name: 'Gia Gone', visitor_online: false };
  if (fn === 'email_enqueue') keys.push(a[4] as string);
  return { ok: true };
} }));
const { staffAction } = await import('@almash/kit/chat');
const { staffChatDb } = await import('@/server/chat');
const say = (body: string) => staffAction(staffChatDb, 's1', { action: 'reply', id: '11111111-1111-4111-8111-111111111111', body });
beforeEach(() => { keys.length = 0; vi.useFakeTimers({ now: Date.UTC(2026, 11, 26, 15, 1) }); });

test('two answers in ten minutes are two emails, the same words twice are one', async () => {
  await say('Yes, on caps too.'); await say('From 12 pieces.'); await say('From 12 pieces.');
  expect(keys).toHaveLength(3);
  expect(new Set(keys).size).toBe(2);
});
