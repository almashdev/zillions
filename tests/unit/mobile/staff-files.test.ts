import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, test, vi } from 'vitest';

// Staff file transfer in the app: GET /staff/file serves what the site's routes serve (src/server/staff-files.ts), and the
// two new uploads (a company document, an investor library PDF) keep the site's size cap and byte-based type check.
const reads: Array<[string, string, string, unknown]> = [];
const stored: Array<[string, number, string]> = [];
const doors: Array<[string, string, unknown]> = [];
const savedForms: FormData[] = [];
let readResult: unknown = null;
vi.mock('@/server/db', () => ({ call: vi.fn(async () => ({})), dbMessage: (e: unknown) => (e as Error).message, clearCache: vi.fn() }));
vi.mock('@/server/session', () => ({
  door: vi.fn(async (_s: unknown, kind: string, name: string, p: unknown) => { reads.push(['door', kind, name, p]); doors.push([kind, name, p]); if (name === 'company_documents') return { rows: [] }; return readResult; })
}));
vi.mock('@/server/storage', () => ({
  files: () => ({ put: vi.fn(async (k: string, b: Uint8Array, t: string) => { stored.push([k, b.length, t]); }), get: vi.fn(async () => null) }),
  ownFile: vi.fn(async (k: string) => new Response(k)), serveStored: vi.fn(async (f: unknown) => (f ? new Response('bytes') : new Response('Not found', { status: 404 })))
}));
vi.mock('@almash/kit/security', () => ({ storageKey: (dir: string, ext: string) => `${dir}/k.${ext}` }));
vi.mock('@almash/kit/investor', () => ({
  adminSaveDocument: vi.fn(async (_d: unknown, _s: string, f: FormData) => { savedForms.push(f); return { ok: true, message: 'Version 2 is in the library.' }; }),
  adminArchive: vi.fn(), adminSaveInvestor: vi.fn(), adminSendLink: vi.fn()
}));
vi.mock('@/server/investor', () => ({ investorDeps: () => ({}) }));
vi.mock('@/server/env', () => ({ env: { origin: 'https://zillions.test' } }));

const admin = { id: 'a1', role: 'admin', name: 'A' } as never;
const support = { id: 's1', role: 'support', name: 'S' } as never;
const finance = { id: 'f1', role: 'finance', name: 'F' } as never;
const ID = '11111111-1111-4111-8111-111111111111';
const pdf = new TextEncoder().encode('%PDF-1.4 test');
beforeEach(() => { reads.length = 0; stored.length = 0; doors.length = 0; savedForms.length = 0; readResult = null; });

describe('GET /staff/file contract', () => {
  test('the dispute kit of Finance asks for the hidden number, so that the look is written down; an Admin has it already', async () => {
    const { STAFF_FILES } = await import('@/server/staff-files');
    const kit = (phone: string) => ({ message: '(555) 555-0142', dispute: { id: 'dp_test_1', status: 'needs_response', amount_cents: 100, reason: 'general', evidence_due_at: null }, business: { name: 'Zillions', origin: 'https://zillions.test', support_email: 'hello@example.test' },
      order: { id: ID, number: 'Z-1', placed_at: '2026-11-01T15:00:00Z', paid_at: null, status: 'paid', total_cents: 100, paid_cents: 100, refunded_cents: 0, subtotal_cents: 100, shipping_cents: 0, tax_cents: 0, discount_cents: 0, customer_name: 'Sam', customer_email: 'sam@example.test', customer_phone: phone, shipping_address: null, tracking: null },
      items: [], timeline: [], proofs: [], jobs: [], emails: [], claims: [], payments: [] });
    readResult = kit('(555) \u2022\u2022\u2022 \u2022\u202242');
    expect((await STAFF_FILES.dispute_kit!(finance, { id: 'dp_test_1' })).status).toBe(200);
    expect(doors.at(-1)).toEqual(['staff_do', 'phone_show', { order: ID }]);
    doors.length = 0; readResult = kit('+15555550142');
    expect((await STAFF_FILES.dispute_kit!(admin, { id: 'dp_test_1' })).status).toBe(200);
    expect(doors.map((d) => d[1])).toEqual(['dispute_kit']);
  });
  test('every file name a desk link uses has a function, and the route is a staff route', async () => {
    const { STAFF_FILE_NAMES, MOBILE_ROUTES } = await import('@/features/mobile/contract');
    const { STAFF_FILES } = await import('@/server/staff-files');
    expect([...STAFF_FILE_NAMES].sort()).toEqual(Object.keys(STAFF_FILES).sort());
    expect(MOBILE_ROUTES.find((r) => r.path === '/staff/file')).toMatchObject({ method: 'GET', auth: 'staff' });
    // every `file:` name a desk builder writes is one the route serves
    for (const f of ['admin', 'people', 'finance', 'queues', 'ops']) for (const m of readFileSync(`${process.cwd()}/src/server/mobile/desks/${f}.ts`, 'utf8').matchAll(/file: [`']([a-z_]+)[`']/g)) expect(STAFF_FILE_NAMES, `${f}: ${m[1]}`).toContain(m[1]);
  });
  test('readStaffFile takes a known name and a few short plain parts, nothing else', async () => {
    const { readStaffFile } = await import('@/features/mobile/contract');
    expect(readStaffFile(new URLSearchParams('name=money_export&month=2026-11-01&what=expenses'))).toEqual({ name: 'money_export', query: { month: '2026-11-01', what: 'expenses' } });
    expect(readStaffFile(new URLSearchParams('name=../etc/passwd'))).toBeNull();
    expect(readStaffFile(new URLSearchParams('month=2026-11-01'))).toBeNull();
    expect(readStaffFile(new URLSearchParams(`name=design&key=${'x'.repeat(201)}`))).toBeNull();
    expect(readStaffFile(new URLSearchParams('name=design&A=1'))).toBeNull();
    expect(readStaffFile(new URLSearchParams('name=design&__proto__=1'))).toBeNull();
    expect(readStaffFile(new URLSearchParams('name=design&a=1&b=1&c=1&d=1&e=1&f=1&g=1'))).toBeNull();
  });
  test('the site routes and the app route call the same functions (no second copy)', () => {
    const root = process.cwd();
    for (const p of ['staff/money/export', 'staff/money/pdf', 'staff/money/model/excel', 'staff/accounting/export', 'staff/orders/[id]/invoice', 'staff/disputes/[id]/kit', 'admin/company-documents/file/[id]', 'staff/orders/[id]/files/[doc]', 'staff/fulfilment/[id]/qc/[photo]', 'staff/claims/[id]/photo/[photo]'])
      expect(readFileSync(`${root}/src/app/${p}/route.ts`, 'utf8'), p).toMatch(/STAFF_FILES\./);
    expect(readFileSync(`${root}/src/server/mobile/staff.ts`, 'utf8')).toMatch(/STAFF_FILES\[r\.name\]/);
  });
});

describe('the shared staff files keep the site role checks', () => {
  test('money and accounting files are Finance and Admin only, and read nothing for anyone else', async () => {
    const { STAFF_FILES } = await import('@/server/staff-files');
    for (const [n, q] of [['money_export', { month: '2026-11-01' }], ['money_pdf', { month: '2026-11-01' }], ['model_excel', {}], ['accounting_export', { view: 'tb' }]] as const)
      expect((await STAFF_FILES[n]!(support, q)).status, n).toBe(404);
    expect(doors).toEqual([]);
  });
  test('a statement needs a month, a ledger needs a view', async () => {
    const { STAFF_FILES } = await import('@/server/staff-files');
    expect((await STAFF_FILES.money_export!(finance, { month: 'later' })).status).toBe(400);
    expect((await STAFF_FILES.accounting_export!(finance, { view: 'nope' })).status).toBe(400);
  });
  test('the statement CSV is the same file the site sends, with a formula cell written as text', async () => {
    const { STAFF_FILES } = await import('@/server/staff-files');
    readResult = { expenses: [{ spent_on: '2026-11-02', gl: '5100', category: 'Ink', vendor: '=BAD()', note: '', amount_cents: 1250 }], statement: { lines: [] } };
    const r = await STAFF_FILES.money_export!(finance, { month: '2026-11-01', what: 'expenses' });
    expect(r.headers.get('content-disposition')).toBe('attachment; filename="zillions-expenses-2026-11.csv"');
    expect(await r.text()).toContain("'=BAD()");
    expect(doors[0]).toEqual(['staff_read', 'money', { month: '2026-11-01' }]);
  });
  test('ids are checked before any read', async () => {
    const { STAFF_FILES } = await import('@/server/staff-files');
    for (const [n, q] of [['order_invoice', { id: 'x' }], ['order_document', { order_id: ID, id: 'x' }], ['qc_photo', { id: '../x' }], ['claim_photo', {}], ['company_document_file', { id: 'x' }], ['dispute_kit', { id: 'a b' }]] as const)
      expect((await STAFF_FILES[n]!(admin, q)).status, n).toBe(404);
    expect(doors).toEqual([]);
  });
  test('a photo and an order document go through the door read the site route uses', async () => {
    const { STAFF_FILES } = await import('@/server/staff-files');
    readResult = { storage_key: 'k', content_type: 'image/png', filename: 'a.png' };
    expect((await STAFF_FILES.qc_photo!(support, { id: ID })).status).toBe(200);
    expect((await STAFF_FILES.order_document!(support, { order_id: ID, id: ID })).status).toBe(200);
    expect(doors).toEqual([['staff_read', 'qc_photo', { id: ID }], ['staff_read', 'order_document', { order_id: ID, id: ID }]]);
  });
});

describe('uploads from the app', () => {
  test('both are file actions, and nothing else was widened', async () => {
    const { FILE_ACTIONS } = await import('@/features/mobile/contract');
    expect([...FILE_ACTIONS].sort()).toEqual(['company_document_add', 'customers_import', 'expense_add', 'expense_receipt', 'investor_admin', 'payout_file_import', 'proof_upload', 'skus_import']);
  });
  test('a company document is Admin only, needs a real document id and a file', async () => {
    const { ADMIN_CUSTOM } = await import('@/server/mobile/admin-custom');
    const file = { name: 'a.pdf', bytes: pdf };
    await expect(ADMIN_CUSTOM.company_document_add!(support, { document: ID }, file)).rejects.toThrow('This page is for Admin.');
    await expect(ADMIN_CUSTOM.company_document_add!(admin, { document: 'x' }, file)).rejects.toThrow('That document was not found.');
    await expect(ADMIN_CUSTOM.company_document_add!(admin, { document: ID }, null)).rejects.toThrow('Choose a PDF, PNG or JPEG file first.');
    expect(stored).toEqual([]);
  });
  test('the type is read from the bytes and the size is capped at 20 MB, before anything is stored', async () => {
    const { ADMIN_CUSTOM } = await import('@/server/mobile/admin-custom');
    await expect(ADMIN_CUSTOM.company_document_add!(admin, { document: ID }, { name: 'a.pdf', bytes: new TextEncoder().encode('MZ not a pdf') })).rejects.toThrow('Upload a PDF, PNG or JPEG file.');
    await expect(ADMIN_CUSTOM.company_document_add!(admin, { document: ID }, { name: 'a.pdf', bytes: new Uint8Array(20 * 1024 * 1024 + 1).fill(1) })).rejects.toThrow('The file is larger than 20 MB.');
    expect(stored).toEqual([]);
  });
  test('a PDF is stored under a server key, then recorded as the next version', async () => {
    const { ADMIN_CUSTOM } = await import('@/server/mobile/admin-custom');
    const r = await ADMIN_CUSTOM.company_document_add!(admin, { document: ID, note: 'Renewed' }, { name: '../../evil.exe', bytes: pdf });
    expect(r).toEqual({ message: 'Saved as the new version.' });
    expect(stored).toEqual([['company-documents/k.pdf', pdf.length, 'application/pdf']]);
    expect(doors.map((d) => d[1])).toEqual(['company_documents', 'company_document_file_add']);
    expect(doors[1]![2]).toMatchObject({ document: ID, key: 'company-documents/k.pdf', content_type: 'application/pdf', size: pdf.length, note: 'Renewed' });
  });
  test('an investor PDF goes to the kit save as the form file; with no file it is the link as before', async () => {
    const { ADMIN_CUSTOM } = await import('@/server/mobile/admin-custom');
    await expect(ADMIN_CUSTOM.investor_admin!(support, { what: 'document' }, { name: 'd.pdf', bytes: pdf })).rejects.toThrow('This page is for Admin.');
    await ADMIN_CUSTOM.investor_admin!(admin, { what: 'document', kind: 'deck', title: 'Deck' }, { name: 'd.pdf', bytes: pdf });
    const f = savedForms[0]!.get('file') as File;
    expect(f.size).toBe(pdf.length);
    expect(savedForms[0]!.get('title')).toBe('Deck');
    await ADMIN_CUSTOM.investor_admin!(admin, { what: 'document', link_url: 'https://x.test/d' }, null);
    expect(savedForms[1]!.get('file')).toBeNull();
  });
});

describe('an investor library version', () => {
  test('only an Admin with a real id gets it', async () => {
    const { STAFF_FILES } = await import('@/server/staff-files');
    expect((await STAFF_FILES.investor_version!(support, { id: ID })).status).toBe(404);
    expect((await STAFF_FILES.investor_version!(admin, { id: 'nope' })).status).toBe(404);
  });
});
