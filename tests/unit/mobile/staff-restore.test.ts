import { beforeEach, describe, expect, test, vi } from 'vitest';
import { createHash } from 'node:crypto';

// A paused staff member asks for access back from the app (site: /staff-restore, askRestore). The app staff token names
// who asks; the database (0078) checks the person is really paused. Words and the 5 an hour limit are the site's.
const calls: Array<[string, unknown[]]> = [];
let limit = true;
let dbError: Error | null = null;
vi.mock('@/server/db', () => ({
  call: vi.fn(async (fn: string, ...a: unknown[]) => { calls.push([fn, a]); if (dbError && fn === 'staff_app_restore_ask') throw dbError; return { ok: true }; }),
  clearCache: vi.fn(), dbMessage: (e: unknown) => (e as Error).message
}));
vi.mock('@/server/session', () => ({
  STAFF_ROLES: ['admin', 'sales'], newToken: () => 'T'.repeat(43), sha256: (s: string) => createHash('sha256').update(s).digest('hex'),
  allowed: vi.fn(async () => limit), hubPost: vi.fn(), door: vi.fn()
}));
vi.mock('@/server/mobile/desks', () => ({ buildDesk: vi.fn(async () => null) }));
vi.mock('@/features/staff/nav', () => ({ staffNav: () => [] }));

const post = (b: unknown) => new Request('https://zillions.test/api/m/v1/staff/restore', { method: 'POST', body: JSON.stringify(b) });
const body = async (r: Response) => (await r.json()) as { ok: boolean; error?: string; code?: string; data?: { message: string } };
beforeEach(() => { calls.length = 0; limit = true; dbError = null; });

describe('staff restore', () => {
  test('the note goes to the database with the token hash, never the token', async () => {
    const { staffHandlers } = await import('@/server/mobile/staff');
    const r = await staffHandlers.restore(post({ note: 'I was away on leave' }), 'x'.repeat(43));
    expect(await body(r)).toEqual({ ok: true, data: { message: 'Sent. An Admin will restore your access and you get an email.' } });
    expect(calls).toEqual([['staff_app_restore_ask', [createHash('sha256').update('x'.repeat(43)).digest('hex'), 'I was away on leave']]]);
  });
  test('no token, no ask', async () => {
    const { staffHandlers } = await import('@/server/mobile/staff');
    const r = await staffHandlers.restore(post({ note: 'abcde' }), null);
    expect(r.status).toBe(401);
    expect(calls).toEqual([]);
  });
  test('the sixth try in an hour gets the site words and reaches nothing', async () => {
    const { staffHandlers } = await import('@/server/mobile/staff');
    limit = false;
    const r = await staffHandlers.restore(post({ note: 'abcde' }), 'x'.repeat(43));
    expect(r.status).toBe(429);
    expect((await body(r)).error).toBe('Your request was sent. An Admin will answer.');
    expect(calls).toEqual([]);
  });
  test('a refusal of the database is shown in its own words', async () => {
    const { staffHandlers } = await import('@/server/mobile/staff');
    dbError = new Error('Your access is not suspended. Open the staff portal.');
    const r = await staffHandlers.restore(post({ note: 'abcde' }), 'x'.repeat(43));
    expect(r.status).toBe(422);
    expect((await body(r)).error).toBe('Your access is not suspended. Open the staff portal.');
  });
  test('a long note is cut before it travels', async () => {
    const { staffHandlers } = await import('@/server/mobile/staff');
    await staffHandlers.restore(post({ note: 'a'.repeat(5000) }), 'x'.repeat(43));
    expect((calls[0]![1][1] as string).length).toBe(2000);
  });
});
