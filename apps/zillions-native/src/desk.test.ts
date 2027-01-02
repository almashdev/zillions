import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { actFields, blockKeys, deskAddress, fileAddress, fileNameFrom, fileOf, matches, missing, numberKeys, packFile, pickedOf, type DAct, type DBlock } from './desk.ts';

const between = (f: string) => { const s = readFileSync(join(import.meta.dirname, f), 'utf8'); return s.slice(s.indexOf('// desk-types:begin'), s.indexOf('// desk-types:end')); };

test('the app and the site describe a desk with the same types', () => {
  assert.equal(between('./desk.ts'), between('../../../src/features/mobile/desk.ts'));
});
test('a field that asks for a minus number gets a keyboard with a minus', () => {
  assert.deepEqual(numberKeys('Points (minus to take)'), { keyboardType: 'numbers-and-punctuation' });
  assert.deepEqual(numberKeys('Points'), { keyboardType: 'decimal-pad', inputMode: 'decimal' });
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
  const tick = [{ name: 'accepted', label: 'The money is in the bank', kind: 'check' as const, required: true }];
  assert.deepEqual(missing(tick, {}), ['The money is in the bank']);
  assert.deepEqual(missing(tick, { accepted: 'true' }), []);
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

test('a picked file travels as the file part, never as a text field', () => {
  const a: DAct = { action: 'proof_upload', label: 'Send', fields: { order_id: 'o1' }, inputs: [{ name: 'file', label: 'Proof', kind: 'file', required: true }, { name: 'note', label: 'Note', kind: 'long' }] };
  const p = { uri: 'file:///c/p.pdf', name: 'p.pdf', type: 'application/pdf' };
  const vals = { file: packFile(p), note: 'Check' };
  assert.deepEqual(actFields(a, vals), { order_id: 'o1', note: 'Check' });
  assert.deepEqual(fileOf(a, vals), p);
  assert.deepEqual(missing(a.inputs!, { file: '' }), ['Proof']);
  assert.equal(pickedOf('not json'), null);
  assert.equal(fileOf(a, {}), null);
});

test('a file link becomes a /staff/file address with the name first, and the token is never in it', () => {
  assert.equal(fileAddress('money_export', { month: '2026-11-01', what: 'expenses' }), '/staff/file?name=money_export&month=2026-11-01&what=expenses');
  assert.equal(fileAddress('model_excel'), '/staff/file?name=model_excel');
  assert.ok(!/token|authorization/i.test(fileAddress('design', { key: 'designs/2026/11/a.png' })));
});
test('a download is saved under the server file name, or the link label with its type', () => {
  assert.equal(fileNameFrom({ 'Content-Disposition': 'attachment; filename="zillions-statement-2026-11.pdf"' }, 'Statement PDF'), 'zillions-statement-2026-11.pdf');
  assert.equal(fileNameFrom({ 'content-type': 'application/pdf' }, 'Invoice PDF Z-1'), 'Invoice-PDF-Z-1.pdf');
  assert.equal(fileNameFrom({ 'content-disposition': 'attachment; filename="../../x.csv"' }, 'x'), 'x.csv');
  assert.equal(fileNameFrom({}, '///'), 'file');
});

test('a button that opens fields says so, and dates and empty lists read as words', async () => {
  const { emptyWords, openLabel, plainDates, startCase } = await import('./desk.ts');
  const inputs = [{ name: 'a', label: 'A', kind: 'text' as const }];
  assert.deepEqual(['Save', 'Save the edit', 'Save Gold', 'Save my choices', 'Send'].map((label) => openLabel({ label, inputs })), ['Edit', 'Edit', 'Edit Gold', 'Change my choices', 'Send']);
  assert.equal(openLabel({ label: 'Save' }), 'Save');
  assert.deepEqual(['in production', 'jo@example.test', 'Paid'].map(startCase), ['In production', 'jo@example.test', 'Paid']);
  assert.deepEqual(['Due 2026-12-24', '2026-11-24 to 2026-12-21', '2026-07 (22 days)', 'paid ET-2026-12-01', '/x?m=2026-12'].map(plainDates), ['Due Dec 24, 2026', 'Nov 24, 2026 to Dec 21, 2026', 'Jul 2026 (22 days)', 'paid ET-2026-12-01', '/x?m=2026-12']);
  assert.deepEqual(emptyWords('No jobs yet.'), { title: 'No jobs yet', body: undefined });
  assert.deepEqual(emptyWords('None yet. A payout is scheduled when a job ships.'), { title: 'None yet', body: 'A payout is scheduled when a job ships.' });
  assert.deepEqual(emptyWords('No shops have joined through their link yet.'), { body: 'No shops have joined through their link yet.' });
});

test('a form keeps its key when a line comes in above it, and the form of another record has another key', () => {
  const note = (id: string): DBlock => ({ t: 'form', act: { action: 'lead_note', label: 'Add note', fields: { id } } }), words: DBlock = { t: 'text', text: 'New' };
  assert.equal(blockKeys([note('a')])[0], blockKeys([words, words, note('a')])[2]);
  assert.notEqual(blockKeys([note('a')])[0], blockKeys([note('b')])[0]);
  const card = (title: string): DBlock => ({ t: 'card', title, blocks: [] });
  assert.equal(blockKeys([card('Orders (12)')])[0], blockKeys([card('Orders (13)')])[0]);
  const all = blockKeys([words, note('a'), words, note('a'), { t: 'card', title: 'Notes', blocks: [] }, { t: 'card', title: 'Notes', blocks: [] }]);
  assert.equal(new Set(all).size, all.length);
});
