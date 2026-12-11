import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { actFields, deskAddress, matches, missing, type DAct } from './desk.ts';

const between = (f: string) => { const s = readFileSync(join(import.meta.dirname, f), 'utf8'); return s.slice(s.indexOf('// desk-types:begin'), s.indexOf('// desk-types:end')); };

test('the app and the site describe a desk with the same types', () => {
  assert.equal(between('./desk.ts'), between('../../../src/features/mobile/desk.ts'));
});
test('search needs every word', () => {
  const r = { id: '1', title: 'Order Z-1042', detail: 'Pia Print, paid' };
  assert.ok(matches(r, 'z-1042 pia'));
  assert.ok(!matches(r, 'z-1042 omar'));
  assert.ok(matches(r, ''));
});
test('required inputs are listed by label', () => {
  const inputs = [{ name: 'note', label: 'Note', kind: 'long' as const, required: true }, { name: 'tag', label: 'Tag', kind: 'text' as const }];
  assert.deepEqual(missing(inputs, { note: '  ' }), ['Note']);
  assert.deepEqual(missing(inputs, { note: 'x' }), []);
});
test('an action sends its fixed fields and what was typed; a check is on or absent', () => {
  const a: DAct = { action: 'x', label: 'X', fields: { id: '7' }, inputs: [{ name: 'note', label: 'Note', kind: 'text' }, { name: 'all', label: 'All', kind: 'check' }, { name: 'n', label: 'N', kind: 'number', value: '3' }] };
  assert.deepEqual(actFields(a, { note: 'hi', all: 'true' }), { id: '7', note: 'hi', all: 'on', n: '3' });
  assert.deepEqual(actFields(a, { all: 'false' }), { id: '7', n: '3' });
});
test('the desk address joins a query', () => {
  assert.equal(deskAddress('/staff/money', { month: '2026-11-01' }), '/staff/money?month=2026-11-01');
  assert.equal(deskAddress('/staff/orders?status=paid', { q: 'a b' }), '/staff/orders?status=paid&q=a%20b');
});
