import { beforeEach, describe, expect, test, vi } from 'vitest';

// The Admin's two CSV files from the app (customers, a provider's catalogue): the same code as the site's forms.
const doors: Array<[string, string, Record<string, unknown>]> = [];
vi.mock('@/server/db', () => ({ call: vi.fn(async () => ({})), dbMessage: (e: unknown) => (e as Error).message, clearCache: vi.fn() }));
vi.mock('@/server/session', () => ({ door: vi.fn(async (_s: unknown, kind: string, name: string, p: Record<string, unknown>) => { doors.push([kind, name, p]);
  return name === 'customers_import' ? { created: 1, updated: 1, skipped_count: 1, skipped: [{ row: 3, reason: 'email' }] } : { saved: 2, skipped_count: 0, skipped_rows: [], turned_off: 3 }; }) }));
vi.mock('@almash/kit/comms', () => ({ requestHubCall: vi.fn() }));
vi.mock('@/server/env', () => ({ env: { origin: 'https://zillions.test' } }));
vi.mock('@/server/mobile/admin-custom', () => ({ ADMIN_CUSTOM: {} }));
vi.mock('@/server/mobile/desk-custom', () => ({ DESK_CUSTOM: {} }));
const admin = { id: 'a1', role: 'admin', name: 'A' } as never;
const file = (t: string) => ({ name: 'x.csv', bytes: new TextEncoder().encode(t) });
beforeEach(() => { doors.length = 0; });

describe('CSV files from the app', () => {
  test('customers: a file or pasted rows go through the Admin door, and the answer says what was skipped', async () => {
    const { CUSTOM } = await import('@/server/mobile/custom');
    const r = await CUSTOM.customers_import!(admin, {}, file('email,name\njo@example.test,Jo\nsam@example.test,Sam'));
    expect(r.message).toBe('1 new, 1 already known. 1 skipped (no valid email): row 4. Nobody was added to marketing.');
    await CUSTOM.customers_import!(admin, { rows: 'email\njo@example.test' }, null);
    expect(doors.map(([k, n, p]) => [k, n, (p.rows as unknown[]).length])).toEqual([['admin_do', 'customers_import', 2], ['admin_do', 'customers_import', 1]]);
  });
  test('customers: nothing chosen, no email column and a file that is too big are refused before the door', async () => {
    const { CUSTOM } = await import('@/server/mobile/custom');
    await expect(CUSTOM.customers_import!(admin, {}, null)).rejects.toThrow('Choose a CSV file or paste the rows first.');
    await expect(CUSTOM.customers_import!(admin, {}, file('name\nJo'))).rejects.toThrow('The file needs a column named email.');
    await expect(CUSTOM.customers_import!(admin, {}, { name: 'x.csv', bytes: new Uint8Array(1_000_001).fill(65) })).rejects.toThrow('larger than 1 MB');
    expect(doors).toEqual([]);
  });
  test('a catalogue file keeps its provider and the switch that turns the rest off', async () => {
    const { CUSTOM } = await import('@/server/mobile/custom');
    const r = await CUSTOM.skus_import!(admin, { provider_id: 'p1', replace: 'on' }, file('style,color,size,cost\nA,Black,M,3.10\nA,Black,L,3.10'));
    expect(r.message).toBe('2 items saved. 3 not in the file are now off.');
    expect(doors[0]![2]).toMatchObject({ provider_id: 'p1', replace: true });
  });
});

test('a sentence built from parts never shows two full stops, and what a form sends is left alone', async () => {
  const { tidyDesk, tidyWords } = await import('@/features/mobile/desk');
  expect([tidyWords('Placed Dec 24, 3:31 p.m..'), tidyWords('. DTG. ON'), tidyWords('Wait... now')]).toEqual(['Placed Dec 24, 3:31 p.m.', 'DTG. ON', 'Wait... now']);
  const act = { action: 'x', label: 'X', fields: { note: 'a..b' } };
  expect(tidyDesk({ path: '/staff', title: 'A..', blocks: [{ t: 'buttons', acts: [act] }] })).toEqual({ path: '/staff', title: 'A.', blocks: [{ t: 'buttons', acts: [act] }] });
});
