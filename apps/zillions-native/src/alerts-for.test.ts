import { test } from 'node:test';
import assert from 'node:assert/strict';
import { alertsFor } from './alerts-for.ts';

test('alerts follow the person who turned them on', () => {
  assert.equal(alertsFor(null, true, false), 'customer');
  assert.equal(alertsFor('staff', true, true), 'staff', 'opening the app again does not hand staff alerts to the customer sign-in');
  assert.equal(alertsFor('customer', true, true), 'customer');
  assert.equal(alertsFor(null, false, true), null, 'staff turn alerts on themselves');
});
test('when that person is signed out, nothing meant for them reaches the phone', () => {
  assert.equal(alertsFor('staff', false, false), 'forget');
  assert.equal(alertsFor('customer', false, false), 'forget');
  assert.equal(alertsFor('customer', false, true), 'forget', 'a staff sign-in never takes over a customer\'s alerts');
  assert.equal(alertsFor('staff', true, false), 'customer', 'registering again changes the owner, and the server drops what waited');
  assert.equal(alertsFor('forget', false, false), 'forget', 'a sign-out without a connection is finished at the next start');
});
test('alerts stopped by hand stay stopped until the next person', () => {
  assert.equal(alertsFor('off', true, true), null);
  assert.equal(alertsFor('off', false, false), 'forget');
});
