import { expect, test, vi } from 'vitest';

vi.mock('server-only', () => ({}));
const { dbMessage } = await import('@/server/db');
const say = (message: string, code: string, routine?: string) => dbMessage(Object.assign(new Error(message), { code, routine }));

test('a refusal our own functions raise is said in its own words, whatever code it carries (REQ-037)', () => {
  expect(say('A reminder went out in the last day. Try again tomorrow.', 'P0001')).toBe('A reminder went out in the last day. Try again tomorrow.');
  expect(say('Another team member has this chat', '23505', 'exec_stmt_raise')).toBe('Another team member has this chat');
});
test('words of Postgres itself never reach a person', () => {
  expect(say('duplicate key value violates unique constraint "x"', '23505', '_bt_check_unique')).toBe('That already exists.');
  expect(say('canceling statement due to statement timeout', '57014', 'ProcessInterrupts')).toBe('Something went wrong. Try again.');
});
test('a value the database refuses names its field', () => {
  const refused = (table: string, constraint: string) => dbMessage(Object.assign(new Error('x'), { code: '23514', table, constraint }));
  expect(refused('listings', 'listings_posted_url_check')).toBe('Posted link is not in the allowed form.');
  expect(refused('products', 'products_cost_cents_check1')).toBe('Cost is not in the allowed form.');
  expect(refused('orders', 'orders_check1')).toBe('A value is not in the allowed form.');
  expect(refused('expenses', 'no_money')).toBe('A value is not in the allowed form.');
});
