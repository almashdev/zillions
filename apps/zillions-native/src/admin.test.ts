import { test } from 'node:test';
import assert from 'node:assert/strict';
import { staffRoles } from './staff-state.ts';
import { createStaffApi } from './api.ts';
import type { StaffMe } from './desk.ts';

const me = (role: string): StaffMe => ({ id: '1', name: 'Ada', role, nav: [], work: [], money_ok: true, hub_ok: true });

test('an Admin staff token gets the Staff and Admin portals, other roles only Staff, nobody none', () => {
  assert.deepEqual(staffRoles(me('admin')), ['staff', 'admin']);
  for (const r of ['sales', 'support', 'production', 'finance']) assert.deepEqual(staffRoles(me(r)), ['staff']);
  assert.deepEqual(staffRoles(null), []);
});

test('asking for access back posts the note to the staff restore route with the staff token', async () => {
  const seen: Array<{ url: string; method: string; auth: string | undefined; body: string | undefined }> = [];
  const f = async (url: string, init: { method: string; headers: Record<string, string>; body?: string }) => { seen.push({ url, method: init.method, auth: init.headers.authorization, body: init.body }); return { status: 200, json: async () => ({ ok: true, data: { message: 'Sent.' } }) }; };
  const api = createStaffApi('https://zillions.test/api/m/v1', 1, async () => 'tok', f);
  const r = await api.restore('I was away on leave');
  assert.equal(r.ok, true);
  assert.deepEqual(seen, [{ url: 'https://zillions.test/api/m/v1/staff/restore', method: 'POST', auth: 'Bearer tok', body: '{"note":"I was away on leave"}' }]);
});

test('a paused answer is its own code, so the app keeps the token to ask', async () => {
  const f = async () => ({ status: 403, json: async () => ({ ok: false, code: 'suspended', error: 'Your access is paused. Ask for it back.' }) });
  const api = createStaffApi('https://zillions.test/api/m/v1', 1, async () => 'tok', f);
  const r = await api.me();
  assert.equal(r.ok, false);
  assert.equal(!r.ok && r.code, 'suspended');
});
