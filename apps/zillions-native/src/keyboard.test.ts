import test from 'node:test';
import assert from 'node:assert/strict';
import { amountShown, amountText } from '@almash/kit/native-app/typing';
import { globSync, readFileSync } from 'node:fs';

const files = globSync(`${import.meta.dirname}/**/*.tsx`).map((f) => [f, readFileSync(f, 'utf8')] as const);

// Without it an iPhone spends the first tap on closing the keyboard, and the button needs a second one.
test('a tap works the first time while the keyboard is up', () => {
  const missed = files.flatMap(([f, s]) => s.split(/(?=<(?:Animated\.)?(?:ScrollView|FlatList|SectionList)[\s>])/).slice(1).map((x) => [x.slice(0, 400)] as const)
    .filter(([tag]) => !tag.includes('keyboardShouldPersistTaps="handled"')).map(([tag]) => `${f}: ${tag.slice(0, 80)}`));
  assert.deepEqual(missed, []);
});

// An iPhone's number keys have no point, no colon and no dash: 12.50, 08:00 and 2027-01-01 cannot be typed on them.
test('an amount gets keys with a point, a date or a time keys with a dash and a colon', () => {
  const fields = files.flatMap(([, s]) => [...s.matchAll(/label=(?:"([^"]*)"|\{`([^`]*)`\})[^]*?\/>/g)].map((m) => ({ label: m[1] ?? m[2] ?? '', keys: /keyboardType="([^"]*)"/.exec(m[0])?.[1] })));
  const wrong = fields.filter(({ label, keys }) => (/\$\)|inches|percent/.test(label) && keys !== 'decimal-pad') || (/HH:MM|YYYY/.test(label) && keys !== 'numbers-and-punctuation'));
  assert.ok(fields.length > 40); assert.deepEqual(wrong, []);
});

test('on a phone with a comma on its number keys an amount still gets a point', () => {
  assert.equal(amountText('12,50'), '12.50'); assert.equal(amountText('1,250'), '1250'); assert.equal(amountShown('12,', amountText('12,')), '12,');
  assert.match(readFileSync(new URL('./ui.tsx', import.meta.url), 'utf8'), /amount = useAmount\(p\)[\s\S]*\{\.\.\.p\} \{\.\.\.amount\}/);
});
