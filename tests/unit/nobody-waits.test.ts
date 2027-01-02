import { expect, test } from 'vitest';
import { canGet, emailTo, GROUPS, moreWords, type FollowUp } from '@/features/staff/follow-ups';
import { answeringWords, callFirst, phoneHidden, phoneWords, turnWords } from '@/features/staff/leads';
import { callLine } from '@/server/calls';

const row = (o: Partial<FollowUp> = {}): FollowUp => ({ kind: 'quote_over', ref: 'r1', name: 'Wes Wait', email: 'wes@example.test', since: '2027-01-02T15:00:00Z', about: '40 x Mugs', number: 'Q-1', url: '/staff/quotes/1', skip: null,
  vars: { kind: 'quote_over', first_name: 'Wes', quote_number: 'Q-1', quote_token: 't'.repeat(32), about: '40 x Mugs', signer: 'Ana' }, ...o });

test('the preview is the email itself, with the name, the number and who signs', () => {
  const m = emailTo(row(), 'https://site.example.test');
  expect(m.subject).toBe('Do you still want quote Q-1?');
  expect(m.lines).toContain('Hi Wes,');
  expect(m.lines.join(' ')).toContain('Your quote Q-1 for 40 x Mugs');
  expect(m.lines).toContain('Ana, Zillions');
  for (const [kind] of GROUPS) expect(emailTo(row({ vars: { kind } }), 'https://site.example.test').lines.join(' ')).not.toMatch(/undefined|null| ,/);
});
test('who cannot get it is in no preview, and a press holds 50 at most', () => {
  const rows = [row({ ref: 'x', skip: 'They asked for no more emails.' }), row({ ref: 'y', kind: 'waiting' }), ...Array.from({ length: 60 }, (_, i) => row({ ref: `q${i}` }))];
  expect(canGet({ day: true, rows, more: 0 }, 'quote_over').map((r) => r.ref)).toEqual(Array.from({ length: 50 }, (_, i) => `q${i}`));
});
test('a long list says how many more wait', () => {
  const rows = [row()];
  expect(moreWords({ day: true, rows, more: 0 })).toBeNull();
  expect(moreWords({ day: true, rows, more: 1 })).toBe('The newest 1 are here. 1 more waits and comes up when these are dealt with.');
  expect(moreWords({ day: true, rows, more: 43 })).toContain('43 more wait and come up');
});
test('whose turn a lead is', () => {
  const until = '2027-01-02T15:25:00Z';
  expect(turnWords({ held: { name: 'Ana', mine: false, until }, owner_id: null }, 'me')).toBe('Held for Ana until 10:25 a.m. After that it is open.');
  expect(turnWords({ held: { name: 'Ana', mine: true, until }, owner_id: null }, 'me')).toContain('yours first until 10:25 a.m.');
  expect(turnWords({ claim_until: until, owner_id: 'me' }, 'me')).toContain('Make contact until 10:25 a.m.');
  expect(turnWords({ claim_until: until, owner_id: 'other' }, 'me')).toBeNull();
  expect(answeringWords({ answering: { name: 'Ana', mine: true, since: until } })).toBeNull();
  expect(answeringWords({ answering: { name: 'Ana', mine: false, since: until } })).toContain('Ana is answering this lead since 10:25 a.m.');
});
test('a hidden number stays as the database wrote it and is not read out', () => {
  const p = '(555) \u2022\u2022\u2022 \u2022\u202243';
  expect(phoneHidden(p)).toBe(true);
  expect(phoneHidden('+15555550143')).toBe(false);
  expect(phoneWords(p)).toBe(p);
  expect(callFirst(p)).toBe('Can you call first? A call settles most questions at once. Then write what you agreed.');
});
test('calls and texts of the shared line in words', () => {
  const e = { id: '1', number: '', channel: 'call' as const, direction: 'in' as const, status: 'completed', at: '2027-01-02T15:25:00Z', duration: 190, body: null, media: [], summary: ['Wants 40 mugs'], next_steps: ['Send a quote'], voicemail_text: null, voicemail_url: null, recordings: [], transcript: [] };
  expect(callLine(e)).toMatchObject({ what: 'Call from them, 3 min', words: 'Wants 40 mugs\nNext: Send a quote', ours: false });
  expect(callLine({ ...e, duration: null, summary: [], next_steps: [], voicemail_text: 'Call me back' })).toMatchObject({ what: 'Missed call', words: 'Voicemail: Call me back' });
  expect(callLine({ ...e, channel: 'text', direction: 'out', body: 'On its way', summary: [], next_steps: [] })).toMatchObject({ what: 'Text from us', words: 'On its way', ours: true });
});
