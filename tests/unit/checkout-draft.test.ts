import { expect, test } from 'vitest';
import { EMPTY, filled, keepDraft, openDraft, type Known } from '@/lib/cart/checkout-draft';

const ada: Known = { email: 'ada@example.test', name: 'Ada Example', phone: null, address: { line1: '1 Example St', line2: null, city: 'Toronto', province: 'ON', postal_code: 'M5V 2T6' } };
const bo: Known = { email: 'bo@example.test', name: 'Bo Example', phone: null, address: null };

test('a signed-in customer finds the form filled in, a visitor finds it empty', () => {
  expect(openDraft(null, ada)).toMatchObject({ name: 'Ada Example', line1: '1 Example St', city: 'Toronto' });
  expect(openDraft(null, null)).toEqual(EMPTY);
  expect(openDraft('not json', null)).toEqual(EMPTY);
});
test('what was typed comes back on a reload, whichever field it was, also one that was cleared', () => {
  expect(openDraft(keepDraft({ ...EMPTY, notes: 'Ring twice' }, null), null).notes).toBe('Ring twice');
  expect(openDraft(keepDraft({ ...filled(ada), line1: '' }, ada), ada).line1).toBe('');
});
test('a draft is never shown to the next person on the same computer', () => {
  const kept = keepDraft(filled(ada), ada);
  expect(openDraft(kept, null)).toEqual(EMPTY);
  expect(openDraft(kept, bo)).toMatchObject({ name: 'Bo Example', email: 'bo@example.test', line1: '' });
});
test('typed before signing in goes over what we know, and an address is never mixed', () => {
  const d = openDraft(keepDraft({ ...EMPTY, name: 'A. Example', city: 'Ottawa' }, null), ada);
  expect(d).toMatchObject({ name: 'A. Example', email: 'ada@example.test', city: 'Ottawa', line1: '' });
  expect(openDraft(keepDraft({ ...EMPTY, notes: 'Hi' }, null), ada)).toMatchObject({ notes: 'Hi', line1: '1 Example St' });
});
