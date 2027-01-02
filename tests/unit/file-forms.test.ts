import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { beforeEach, describe, expect, test, vi } from 'vitest';

const who = vi.hoisted(() => ({ staff: null as null | { id: string; role: string }, customer: null as null | { id: string } }));
const door = vi.hoisted(() => vi.fn());
const store = vi.hoisted(() => ({ put: vi.fn(async () => {}), delete: vi.fn(async () => {}) }));
vi.mock('@/server/session', () => ({ currentStaff: async () => who.staff, currentCustomer: async () => who.customer, door, allowed: async () => true }));
vi.mock('@/server/storage', async (real) => ({ ...(await real<object>()), files: () => store, roomForFiles: async () => true }));
import { POST } from '@/app/api/form/[name]/route';

const pdf = (bytes: number) => { const b = Buffer.alloc(bytes, 32); b.write('%PDF-1.4'); return new File([b], 'bill.pdf', { type: 'application/pdf' }); };
async function post(name: string, fields: Record<string, string | File>, headers: Record<string, string> = {}) {
  const f = new FormData(); for (const [k, v] of Object.entries(fields)) f.append(k, v);
  const r = await POST(new Request(`http://localhost/api/form/${name}`, { method: 'POST', body: f, headers }), { params: Promise.resolve({ name }) });
  return { status: r.status, ...(await r.json() as { ok: boolean; message: string }) };
}
beforeEach(() => { who.staff = { id: 's', role: 'finance' }; who.customer = null; door.mockReset(); store.put.mockClear(); });

describe('forms with a file', () => {
  test('a receipt of 3 MB is saved with its expense', async () => {
    door.mockResolvedValueOnce({ id: 'e1' }).mockResolvedValueOnce({ old: null });
    expect(await post('expense', { vendor: 'Tape', amount: '45,20', file: pdf(3_000_000) })).toEqual({ status: 200, ok: true, message: 'Added with its receipt.' });
    expect(door.mock.calls[0]![3]).toMatchObject({ vendor: 'Tape', amount: '45.20' }); expect(store.put).toHaveBeenCalledTimes(1);
  });
  test('who may send: Finance and Admin for money, Admin for the company, a shop member for the store', async () => {
    who.staff = { id: 's', role: 'sales' };
    for (const n of ['expense', 'receipt', 'payout-file', 'company-document', 'customers', 'catalogue']) expect((await post(n, { file: pdf(100) })).status).toBe(403);
    who.staff = { id: 's', role: 'finance' };
    for (const n of ['company-document', 'customers', 'catalogue']) expect((await post(n, { file: pdf(100) })).status).toBe(403);
    for (const n of ['shop-store', 'shop-document']) expect((await post(n, { name: 'x' })).status).toBe(401);
    who.staff = null; expect((await post('expense', { file: pdf(100) })).status).toBe(401);
    expect(door).not.toHaveBeenCalled(); expect(store.put).not.toHaveBeenCalled();
  });
  test('too large is said before the body is read, and again from the file itself', async () => {
    expect(await post('receipt', { file: pdf(100) }, { 'content-length': '99000000' })).toMatchObject({ status: 413, message: 'The receipt is larger than 15 MB. Take a smaller photo.' });
    expect((await post('payout-file', { file: pdf(10_000_001) })).status).toBe(413);
    expect((await post('constructor', {})).status).toBe(404);
  });
  test('no server action takes a file: Next.js stops those at 1 MB', () => {
    const bad = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((f) => /[.]tsx?$/.test(f)).map((f) => [f, readFileSync(join('src', f), 'utf8')] as const)
      .filter(([, s]) => /^["']use server["']/.test(s) && /instanceof File|formFile|readReceipt|shopStoreSave|shopDocumentAdd/.test(s)).map(([f]) => f);
    expect(bad).toEqual([]);
  });
});
