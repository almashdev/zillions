import assert from 'node:assert/strict';
import { test } from 'node:test';
import { longDay } from './dates.ts';

test('a moment is the day it is in Toronto, a plain date stays itself', () => {
  assert.equal(longDay('2026-12-27T00:05:00Z'), 'December 26, 2026');
  assert.equal(longDay('2026-07-02T03:59:00+00:00'), 'July 1, 2026');
  assert.equal(longDay('2026-12-27T15:00:00Z'), 'December 27, 2026');
  assert.equal(longDay('2027-01-04'), 'January 4, 2027');
  assert.equal(longDay(null), '');
});
