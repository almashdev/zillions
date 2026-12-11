import { beforeEach, describe, expect, test, vi } from 'vitest';

// The Admin actions that are not one door call (src/server/mobile/admin-custom.ts): Admin only, and each runs the site's own code.
const calls: Array<[string, unknown[]]> = [];
const saved: unknown[] = [];
vi.mock('@/server/db', () => ({ call: vi.fn(async (fn: string, ...a: unknown[]) => { calls.push([fn, a]); return {}; }), dbMessage: (e: unknown) => (e as Error).message, clearCache: vi.fn() }));
vi.mock('@/server/env', () => ({ env: { origin: 'https://zillions.test' } }));
vi.mock('@/server/settings', () => ({ setting: vi.fn(async () => ({ enabled: true, yearly_bps: 3000, lockup_months: 6, payment_day: 15, min_cents: 1_000_000 })) }));
vi.mock('@/features/learn/server', () => ({ learn: { save: vi.fn(async (...a: unknown[]) => { saved.push(a); }) } }));
vi.mock('@/server/investor', () => ({ investorDeps: () => ({}) }));

const admin = { id: 'a1', role: 'admin' } as never;
const sales = { id: 's1', role: 'sales' } as never;
beforeEach(() => { calls.length = 0; saved.length = 0; });

describe('Admin custom actions', () => {
  test('every one refuses a role that is not Admin before it reads or writes anything', async () => {
    const { ADMIN_CUSTOM } = await import('@/server/mobile/admin-custom');
    for (const [name, run] of Object.entries(ADMIN_CUSTOM)) await expect(run(sales, {}), name).rejects.toThrow('This page is for Admin.');
    expect(calls).toEqual([]);
    expect(saved).toEqual([]);
  });
  test('the academy edit is the kit change the site form makes, for the signed-in Admin', async () => {
    const { ADMIN_CUSTOM } = await import('@/server/mobile/admin-custom');
    await ADMIN_CUSTOM.academy_setup!(admin, { op: 'settings', pass_pct: '85', gate: 'on' });
    expect(saved).toEqual([['a1', { op: 'settings', pass_bps: 8500, gate: true }]]);
    await expect(ADMIN_CUSTOM.academy_setup!(admin, { op: 'nothing' })).rejects.toThrow('That change was not understood.');
  });
  test('self-healing runs the three database calls of the site actions with the Admin id', async () => {
    const { ADMIN_CUSTOM } = await import('@/server/mobile/admin-custom');
    await ADMIN_CUSTOM.heal_do!(admin, { what: 'resolve', incident: 'i1', note: 'Restarted it' });
    await ADMIN_CUSTOM.heal_do!(admin, { what: 'fix', incident: 'i1', action: 'restart' });
    expect(await ADMIN_CUSTOM.heal_do!(admin, { what: 'toggle', id: 'p1', enabled: 'false' })).toEqual({ message: 'Switched off.' });
    expect(calls).toEqual([['heal_resolve', ['a1', { incident: 'i1', note: 'Restarted it' }]], ['heal_save_fix', ['a1', { incident: 'i1', action: 'restart' }]], ['heal_playbook_toggle', ['a1', { id: 'p1', enabled: false }]]]);
    await expect(ADMIN_CUSTOM.heal_do!(admin, { what: 'other' })).rejects.toThrow('That action is not available.');
  });
  test('an email rule with no choice goes back to the default', async () => {
    const { ADMIN_CUSTOM } = await import('@/server/mobile/admin-custom');
    await ADMIN_CUSTOM.email_rule_set!(admin, { template: 'staff_claim' });
    expect(calls).toEqual([['admin_email_rule_set', ['a1', { template: 'staff_claim', mode: null }]]]);
  });
  test('Google connects in the phone browser through the site route', async () => {
    const { ADMIN_CUSTOM } = await import('@/server/mobile/admin-custom');
    expect(await ADMIN_CUSTOM.gsc_connect!(admin, {})).toEqual({ message: 'Google opens in your browser.', url: 'https://zillions.test/admin/seo/connect' });
  });
  test('the return calculator follows the agreement and refuses an amount under the minimum', async () => {
    const { ADMIN_CUSTOM } = await import('@/server/mobile/admin-custom');
    const r = await ADMIN_CUSTOM.deck_calc!(admin, { amount: '25,000', returns: 'pay', years: '3', date: '2027-01-01' });
    expect(r.message).toMatch(/^Lockup ends 2027-07-01\. First payment 2027-08-15\. Paid to you \$/);
    await expect(ADMIN_CUSTOM.deck_calc!(admin, { amount: '500', returns: 'pay', years: '3', date: '2027-01-01' })).rejects.toThrow('Give at least $10,000.00 and a date.');
  });
});
