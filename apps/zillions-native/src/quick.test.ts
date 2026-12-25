import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { quickItems } from '@almash/kit/native-app/glance';
import { matchPath, type RouteDef } from './routes.ts';
import { QUICK } from './quick.ts';

// the slices import React Native, so their addresses are read as text
const dir = new URL('./slices/', import.meta.url).pathname;
const defs: RouteDef[] = readdirSync(dir).flatMap((f) => [...readFileSync(dir + f, 'utf8').matchAll(/(?:pattern|address): '(\/[^']*)'/g)].map((m) => ({ pattern: m[1]!, screen: f })));
test('every quick action opens a page of the app, at most four a role', () => {
  assert.ok(defs.length > 30);
  for (const [role, list] of QUICK) {
    assert.ok(list.length > 0 && list.length <= 4, role);
    for (const q of list) assert.ok(matchPath(defs, q.path), `${role}: ${q.path}`);
  }
});
test('staff who also buy get the staff list, a visitor the public one', () => {
  assert.equal(quickItems(QUICK, ['production', 'customer'], 'ios')[2]!.params.path, '/staff/fulfilment');
  assert.equal(quickItems(QUICK, ['customer', 'shop'], 'ios')[0]!.id, 'jobs');
  assert.equal(quickItems(QUICK, [], 'android')[1]!.id, 'quote');
});
