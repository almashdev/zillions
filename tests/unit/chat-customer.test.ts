import { expect, test, vi } from 'vitest';
vi.mock('server-only', () => ({}));
import { fromCustomer } from '@/server/chat';

const me = { id: 'c1', name: 'Rory Points', email: 'rory@example.test' };
test('a signed-in customer opens the chat as themselves, whatever the phone says', () => {
  expect(fromCustomer({ action: 'open', email: 'other@example.test', page: '/chat' }, me)).toEqual({ action: 'open', page: '/chat', name: 'Rory Points', email: 'rory@example.test' });
});
test('a visitor and every other action stay as they came', () => {
  expect(fromCustomer({ action: 'open', page: '/' }, null)).toEqual({ action: 'open', page: '/' });
  expect(fromCustomer({ action: 'send', text: 'Hi' }, me)).toEqual({ action: 'send', text: 'Hi' });
});
