import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createHash } from 'node:crypto';

// The staff side of the native app: the token's standing (database first, then the hub every 5 minutes), the money
// step-up, and the action door. The database and the hub are faked; the rules under test are the server's own.
const calls: Array<[string, unknown[]]> = [];
let state: Record<string, unknown> = {};
let hub: 'ok' | 'down' | 'inactive' = 'ok';
const doorCalls: unknown[][] = [];
vi.mock('@/server/db', () => ({
  call: vi.fn(async (fn: string, ...a: unknown[]) => { calls.push([fn, a]); if (fn === 'staff_app_token_state') return state; return {}; }),
  clearCache: vi.fn(), dbMessage: (e: unknown) => (e as Error).message
}));
vi.mock('@/server/session', () => {
  return {
    STAFF_ROLES: ['admin', 'sales', 'support', 'production', 'finance'], newToken: () => 'T'.repeat(43), sha256: (s: string) => createHash('sha256').update(s).digest('hex'),
    hubPost: vi.fn(async () => { if (hub === 'down') throw new Error('hub 500'); return hub === 'inactive' ? { active: false } : { active: true, sfa: Math.floor(Date.now() / 1000) }; }),
    door: vi.fn(async (...a: unknown[]) => { doorCalls.push(a); return {}; }),
  };
});
vi.mock('@/server/mobile/desks', () => ({ buildDesk: vi.fn(async () => null) }));
vi.mock('@/features/staff/nav', () => ({ staffNav: () => [['/staff', 'Today']] }));

const now = () => Math.floor(Date.now() / 1000);
const base = (o: Record<string, unknown> = {}) => ({ ok: true, staff_id: 's1', name: 'Sam', role: 'sales', sid: 'sid-1', sfa: now(), mv: 1, checked_at: now(), exp: now() + 3600, ...o });
beforeEach(() => { calls.length = 0; doorCalls.length = 0; hub = 'ok'; state = base(); });

describe('staff token standing', () => {
  test('a refused token is no staff', async () => {
    const { staffFromToken } = await import('@/server/mobile/staff');
    state = { ok: false };
    expect(await staffFromToken('x')).toBeNull();
  });
  test('a fresh token is aal2, never asks the hub inside 5 minutes and may move money', async () => {
    const { staffFromToken } = await import('@/server/mobile/staff');
    const r = await staffFromToken('x');
    expect(r?.staff).toMatchObject({ id: 's1', role: 'sales', aal: 'aal2' });
    expect(r?.money.allowed).toBe(true);
    expect(calls.map((c) => c[0])).toEqual(['staff_app_token_state']);
  });
  test('after 5 minutes the hub is asked and the answer is stored', async () => {
    const { staffFromToken } = await import('@/server/mobile/staff');
    state = base({ checked_at: now() - 400 });
    expect(await staffFromToken('x')).not.toBeNull();
    expect(calls.map((c) => c[0])).toContain('staff_app_token_checked');
  });
  test('a person the hub says is inactive loses the token at once', async () => {
    const { staffFromToken } = await import('@/server/mobile/staff');
    hub = 'inactive'; state = base({ checked_at: now() - 400 });
    expect(await staffFromToken('x')).toBeNull();
    expect(calls.map((c) => c[0])).toContain('staff_app_token_end');
  });
  test('while the hub is down the app works for 30 minutes but money is refused, then it ends', async () => {
    const { staffFromToken } = await import('@/server/mobile/staff');
    hub = 'down'; state = base({ checked_at: now() - 400 });
    const g = await staffFromToken('x');
    expect(g?.hubOk).toBe(false);
    expect(g?.money).toMatchObject({ allowed: false, reason: 'hub_unavailable' });
    state = base({ checked_at: now() - 2000 });
    expect(await staffFromToken('x')).toBeNull();
  });
  test('an old second step needs a step-up for money only', async () => {
    const { staffFromToken } = await import('@/server/mobile/staff');
    state = base({ sfa: now() - 1000 });
    expect((await staffFromToken('x'))?.money).toMatchObject({ allowed: false, reason: 'step_up' });
  });
  test('a role this business does not know is refused', async () => {
    const { staffFromToken } = await import('@/server/mobile/staff');
    state = base({ role: 'supplier' });
    expect(await staffFromToken('x')).toBeNull();
  });
});

describe('staff actions', () => {
  const ctx = (money: { allowed: true } | { allowed: false; reason: 'step_up' | 'hub_unavailable' }, body: unknown) => ({
    req: new Request('https://zillions.test/api/m/v1/staff/act', { method: 'POST', body: JSON.stringify(body) }), url: new URL('https://zillions.test/x'),
    staff: { id: 's1', role: 'finance' as const, name: 'Fin', aal: 'aal2' as const, sid: 'sid-1' }, money, hubOk: true, token: 'x'
  });
  test('an action the door does not list is refused before the door', async () => {
    const { staffHandlers } = await import('@/server/mobile/staff');
    const r = await staffHandlers.act(ctx({ allowed: true }, { action: 'drop_everything', fields: {} }));
    expect(r.status).toBe(400); expect(doorCalls).toHaveLength(0);
  });
  test('a listed action goes through the door as this person with aal2', async () => {
    const { staffHandlers } = await import('@/server/mobile/staff');
    const r = await staffHandlers.act(ctx({ allowed: true }, { action: 'alert_read', fields: { id: 'a1' } }));
    expect(r.status).toBe(200);
    expect(doorCalls[0]).toMatchObject([{ id: 's1', aal: 'aal2' }, 'staff_do', 'alert_read', { id: 'a1' }]);
  });
  test('a money action needs the step-up and says why in plain words', async () => {
    const { staffHandlers } = await import('@/server/mobile/staff');
    const r = await staffHandlers.act(ctx({ allowed: false, reason: 'step_up' }, { action: 'partner_pay', fields: { id: 'p1' } }));
    expect(r.status).toBe(403);
    expect(await r.json()).toMatchObject({ ok: false, code: 'step_up' });
    expect(doorCalls).toHaveLength(0);
  });
  test('the same money action runs once the step-up is fresh', async () => {
    const { staffHandlers } = await import('@/server/mobile/staff');
    expect((await staffHandlers.act(ctx({ allowed: true }, { action: 'partner_pay', fields: { id: 'p1' } }))).status).toBe(200);
    expect(doorCalls).toHaveLength(1);
  });
  test('the small fixes of the site form apply: lead owner "me" becomes the person; setting JSON is parsed', async () => {
    const { staffHandlers } = await import('@/server/mobile/staff');
    await staffHandlers.act(ctx({ allowed: true }, { action: 'lead_assign', fields: { id: 'l1', owner: 'me' } }));
    expect(doorCalls[0]![3]).toMatchObject({ owner: 's1' });
    const bad = await staffHandlers.act(ctx({ allowed: true }, { action: 'setting_set', fields: { key: 'k', value: '{oops' } }));
    expect(bad.status).toBe(400);
  });
  test('the work shortcuts of every function stay inside /staff', async () => {
    const { workFor } = await import('@/features/mobile/desk');
    for (const r of ['sales', 'support', 'production', 'finance', 'admin']) expect(workFor(r).length >= 4 && workFor(r).every((w) => w.path.startsWith('/staff/'))).toBe(true);
  });
});
