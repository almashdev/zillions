import { expect, test, vi } from 'vitest';

// Platform REQ-150: the app's inbox reads the same doors as the site's and answers the way they wrote.
const may = { can_take: true, can_done: true };
const ID = 'customer:11111111-1111-4111-8111-111111111111', asked: Array<Record<string, unknown>> = [];
const line = { conv: 'lead:1', at: '2027-01-01T15:00:00Z', channel: 'email', sent: false, subject: 'My order', body: 'Is it on its way?' };
vi.mock('@/server/inbox', () => ({ INBOX_SUBJECT: 'Your message to Zillions' }));
vi.mock('@/server/session', () => ({ door: async (_s: unknown, _k: string, n: string, p: Record<string, unknown>) => {
  if (n === 'replies') return { replies: [], scripts: [] };
  if (n === 'follow_ups') return { day: true, more: 43, rows: [['a', 'Wes'], ['b', 'Ida']].map(([ref, name]) => ({ kind: 'waiting', ref, name, email: `${name}@example.test`, since: line.at, about: 'Caps', number: null, url: '/staff/inbox', skip: null, vars: { kind: 'waiting', first_name: name } })) };
  asked.push(p);
  if (p.what === 'history') return { rows: [], more: false };
  if (p.what === 'thread') return { c: p.c, name: 'Olive', channels: ['email'], words: '', waits: true, since: line.at, person: p.c, card: null, parts: [], guess: null, can_link: true, ...may, mine: false, with: null, lead: null, email: 'olive@example.test', phone: null, more: false, lines: [line], ways: [{ channel: 'email', id: 'inbox:x', to: 'olive@example.test' }] };
  return { rows: [{ c: ID, name: 'Olive', channels: ['email'], words: 'Is it on its way?', ours: false, at: line.at, waits: true, since: line.at, unread: true, linked: true, with: null }], more: false, counts: { waiting: 1, mine: 0, link: 0 } };
} }));
const open = async (q: string, role = 'support') => (await import('@/server/mobile/desks/inbox')).inbox({ staff: { id: 's1', role } as never, segs: [], path: '/staff/inbox', query: new URLSearchParams(q) });

test('the list opens the conversation, and the answer goes by email with their subject', async () => {
  const list = (await open(''))!.blocks.find((b) => b.t === 'list') as { rows: Array<{ path: string }> };
  expect(list.rows[0]!.path).toBe(`/staff/inbox?c=${encodeURIComponent(ID)}`);
  const d = (await open(`c=${ID}`))!, thread = d.blocks.find((b) => b.t === 'thread') as { reply: { fields: Record<string, string>; inputs: Array<{ name: string; value?: string }> } };
  expect(d.title).toBe('Olive');
  expect(thread.reply.fields).toMatchObject({ action: 'email', id: 'inbox:x', to: 'olive@example.test' });
  expect(thread.reply.inputs[0]).toMatchObject({ name: 'subject', value: 'Re: My order' });
});
test('the buttons are for who may answer', async () => {
  const labels = async () => (await open(`c=${ID}`))!.blocks.flatMap((b) => (b.t === 'buttons' ? b.acts.map((a) => a.label) : []));
  expect(await labels()).toEqual(['Take it', 'No answer needed']);
  Object.assign(may, { can_take: false, can_done: false });
  expect(await labels()).toEqual([]);
  Object.assign(may, { can_take: true, can_done: true });
});
test('the whole history asks for no kind, not for an empty one', async () => {
  await open(`c=${ID}&history=`);
  expect(asked.at(-1)).toMatchObject({ what: 'history', person: ID, only: undefined });
});
test('Production and Finance read nothing', async () => {
  asked.length = 0;
  for (const role of ['production', 'finance']) expect((await open('', role))!.blocks).toHaveLength(1);
  expect(asked).toEqual([]);
});
test('follow-ups in the app: nothing is sent before the emails were on the screen, and a person can be left out', async () => {
  const { followUps } = await import('@/server/mobile/desks/inbox');
  const at = async (q: string, role = 'sales') => (await followUps({ staff: { id: 's1', role } as never, segs: [], path: '/staff/follow-ups', query: new URLSearchParams(q) }))!;
  expect(JSON.stringify(await at(''))).not.toContain('follow_ups_send');
  expect(JSON.stringify(await at(''))).toContain('43 more wait');
  const both = JSON.stringify(await at('kind=waiting'));
  expect(both).toContain('Send to 2 people');
  expect(both).toContain('Hi Wes,');
  expect(both).toContain('"refs":"a b"');
  expect(JSON.stringify(await at('kind=waiting&out=a'))).toContain('"refs":"b"');
  expect(JSON.stringify(await at('kind=waiting&out=a b'))).toContain('Nobody is chosen.');
  expect((await at('', 'finance')).blocks).toHaveLength(1);
});
