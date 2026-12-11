import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { countriesFor, EMPTY_FORM, formProblems } from './careers.ts';

const between = (f: string) => { const s = readFileSync(join(import.meta.dirname, f), 'utf8'); return s.slice(s.indexOf('// careers-form:begin'), s.indexOf('// careers-form:end')); };
const ok = { name: 'Sam Doe', email: 'sam@example.test', phone: '', country: 'CA', experience: 'Two years on a print crew.', about: '' };

test('the app and the site share the same rules and country list', () => {
  assert.equal(between('./careers.ts'), between('../../../src/features/mobile/careers-contract.ts'));
});
test('an empty form lists every missing answer in the site words', () => {
  assert.deepEqual(formProblems(EMPTY_FORM, []), ['Name: add your full name.', 'Email: add an email address so we can reply.', 'Country: choose where you live.', 'Experience: tell us about your experience in a few sentences.']);
});
test('a good form has no problems', () => { assert.deepEqual(formProblems(ok, []), []); });
test('experience needs 20 characters, answers stop at 2000', () => {
  assert.equal(formProblems({ ...ok, experience: 'x'.repeat(19) }, []).length, 1);
  assert.deepEqual(formProblems({ ...ok, experience: 'x'.repeat(20) }, []), []);
  assert.deepEqual(formProblems({ ...ok, about: 'x'.repeat(2001) }, []), ['Keep each answer under 2,000 characters.']);
});
test('a role that lists countries refuses the others by name', () => {
  assert.deepEqual(formProblems({ ...ok, country: 'US' }, ['CA', 'PH']), ['Country: this role is not open to applicants in United States right now.']);
  assert.deepEqual(countriesFor(['PH', 'CA']).map((c) => c.code), ['CA', 'PH']);
  assert.ok(countriesFor([]).length > 30);
});
test('a bad email is refused', () => { assert.deepEqual(formProblems({ ...ok, email: 'sam@' }, []), ['That email address does not look right. Check it and try again.']); });
