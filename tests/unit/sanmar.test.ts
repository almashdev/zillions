import { describe, expect, it } from 'vitest';
import { parseBulk, toCatalogue, cleanName, colorHex, productType, costOf } from '@/integrations/sanmar/parse';
import { bulkRequest, syncSanmar } from '@/integrations/sanmar';
import { fakeBulkXml, fakeConfig } from '@/integrations/sanmar/fake';

const NOW = new Date('2026-12-06T12:00:00Z');
describe('SanMar Canada feed', () => {
  const xml = fakeBulkXml(3);
  it('reads every part and the service message', () => {
    const r = parseBulk(xml);
    expect(r.parts).toHaveLength(18);
    expect(r.code).toBe(200);
    expect(r.parts[0]).toMatchObject({ style: 'TS001', color: 'Black', size: 'S', quantity: 101, price: 4 });
  });
  it('shapes one product per style with colours, ordered sizes and a SanMar picture', () => {
    const c = toCatalogue(parseBulk(xml).parts, NOW);
    expect(c.products).toHaveLength(3);
    expect(c.skus).toHaveLength(18);
    expect(c.products[0]).toMatchObject({ style: 'TS001', name: 'ATC Test Tee 1', product_type: 't-shirt', cost_cents: 400 });
    expect(c.products[0].variants.map((v) => v.color)).toEqual(['Black', 'White']);
    expect(c.products[0].variants[0].sizes).toEqual(['S', 'M', 'L']);
    expect(c.products[0].variants[0].images[0]).toMatch(/^https:\/\/media\.sanmarcanada\.com\//);
  });
  it('uses the sale price only while the sale runs', () => {
    const p = { partId: '1', style: 'S', name: 'n', description: '', brand: 'b', color: 'c', size: 'M', image: '', hex: '', quantity: 1, price: 10, salePrice: 8, saleEnd: '2026-12-31' };
    expect(costOf(p, NOW)).toBe(800);
    expect(costOf({ ...p, saleEnd: '2026-12-01' }, NOW)).toBe(1000);
    expect(costOf({ ...p, salePrice: 0 }, NOW)).toBe(1000);
  });
  it('drops parts with no price, colour or size', () => {
    const c = toCatalogue([{ partId: '1', style: 'S', name: 'n', description: '', brand: '', color: '', size: 'M', image: '', hex: '', quantity: 1, price: 5, salePrice: 0, saleEnd: '' }], NOW);
    expect(c.skus).toHaveLength(0);
  });
  it('cleans names, types and colours', () => {
    expect(cleanName('ATCTM YUPOONG® YP CLASSICS® RETRO TRUCKER CAP')).toBe('ATC Yupoong YP Classics Retro Trucker Cap');
    expect(productType('Everyday Insulated Jacket')).toBe('jacket');
    expect(productType('ATC Pro Spun Hooded Sweatshirt')).toBe('hoodie');
    expect(productType('Water bottle')).toBe('promo');
    expect(colorHex('', 'Heather White')).toBe('#F2F2F2');
    expect(colorHex('', 'Navy')).toBe('#444444');
    expect(colorHex('1b2a4a', 'Navy')).toBe('#1B2A4A');
  });
  it('asks for the feed the way the guide shows, escaping the login', () => {
    const q = bulkRequest({ ...fakeConfig, password: 'a&b<c' });
    expect(q).toContain('<wsVersion>1.0.0</wsVersion>');
    expect(q).toContain('<password>a&amp;b&lt;c</password>');
    expect(q).toContain('xmlns="https://edi.atc-apparel.com/bulk-data/"');
  });
});

describe('SanMar sync run', () => {
  const calls: Array<[string, unknown[]]> = [];
  const db = (due: boolean) => ({ call: (async (fn: string, ...a: unknown[]) => { calls.push([fn, a]); return fn === 'sanmar_begin' ? { due } : fn === 'sanmar_products' ? { held: [] } : { ok: true }; }) as never });
  it('does nothing without a login', async () => { expect((await syncSanmar({ config: null, db: db(true) })).status).toBe('off'); });
  it('does nothing when it is not due', async () => { calls.length = 0; expect((await syncSanmar({ config: fakeConfig, db: db(false) })).status).toBe('not_due'); expect(calls).toHaveLength(1); });
  it('loads stock, then products, then finishes ok', async () => {
    calls.length = 0;
    const r = await syncSanmar({ config: fakeConfig, db: db(true), fetchXml: async () => fakeBulkXml(3), now: NOW });
    expect(r.status).toBe('ok');
    expect(calls.map((c) => c[0])).toEqual(['sanmar_begin', 'sanmar_skus', 'sanmar_products', 'sanmar_finish']);
    expect((calls[3][1][0] as { ok: boolean; styles: string[] }).styles).toEqual(['TS001', 'TS002', 'TS003']);
  });
  it('records a failure and keeps the data', async () => {
    calls.length = 0;
    const r = await syncSanmar({ config: fakeConfig, db: db(true), fetchXml: async () => { throw new Error('SanMar answered 500'); } });
    expect(r.status).toBe('error');
    expect(calls.map((c) => c[0])).toEqual(['sanmar_begin', 'sanmar_finish']);
    expect(calls[1][1][0]).toMatchObject({ ok: false, error: 'SanMar answered 500' });
  });
  it('treats a SanMar error message as a failure', async () => {
    calls.length = 0;
    const bad = '<r><ServiceMessage><code>105</code><description>Authentication Credentials failed</description></ServiceMessage></r>';
    expect((await syncSanmar({ config: fakeConfig, db: db(true), fetchXml: async () => bad })).status).toBe('error');
  });
});

import { buildSendPo, parseSendPo, poProblem, submitNextPo, type PoJob } from '@/integrations/sanmar/po';
describe('SanMar purchase order', () => {
  const job: PoJob = { po_id: 'p1', number: 'PO-1001', mode: 'check', tries: 1, now: '2026-12-06T15:00:00.000Z', carrier: 'PURO',
    ship_to: { name: 'Print & Co (Toronto)', contact: 'Sam Printer', phone: '(416) 555-0100', line1: '12 Example St', city: 'Toronto', province: 'on', postal_code: 'm5v2t6' },
    lines: [{ part_id: '28619-2', qty: 12 }, { part_id: '28619-3', qty: 6 }], contact: { name: 'Orders Desk', phone: '416-555-0111', email: 'orders@example.test' } };
  const cfg = { id: '1234', password: 'x@example.test', url: '' };
  it('builds the order the guide shows, check mode as Sample', () => {
    const x = buildSendPo(cfg, job);
    expect(x).toContain('<SendPORequest xmlns="http://www.promostandards.org/WSDL/PO/1.0.0/">');
    expect(x).toContain('<orderType>Sample</orderType>');
    expect(x).toContain('<currency>CAD</currency>');
    expect(x).toContain('<productId>28619-2</productId>');
    expect(x).toContain('<value xmlns="http://www.promostandards.org/WSDL/PO/1.0.0/SharedObjects/">12.0</value>');
    expect(x).toContain('<postalCode>M5V 2T6</postalCode>');
    expect(x).toContain('<region>ON</region>');
    expect(x).toContain('<companyName>Print Co Toronto</companyName>');
    expect(x).not.toContain('Print &amp; Co');
    expect(buildSendPo(cfg, { ...job, mode: 'live' })).toContain('<orderType>Configured</orderType>');
  });
  it('reads the answer', () => {
    expect(parseSendPo('<r><transactionId>77123</transactionId></r>')).toMatchObject({ ok: true, transactionId: '77123' });
    expect(parseSendPo('<r><transactionId>0</transactionId><ServiceMessage><code>210</code><description>Data Violation</description></ServiceMessage></r>')).toMatchObject({ ok: false, message: '210 Data Violation' });
    expect(parseSendPo('<r/>').ok).toBe(false);
  });
  it('catches a missing part number or address before the call', () => {
    expect(poProblem(job)).toBeNull();
    expect(poProblem({ ...job, lines: [{ part_id: null, qty: 1 }] })).toMatch(/part number/);
    expect(poProblem({ ...job, ship_to: { ...job.ship_to, postal_code: '123' } })).toMatch(/ship-to/);
  });
  const run = async (answer: () => Promise<Response>, j: PoJob | null = job) => {
    const calls: Array<[string, unknown[]]> = [];
    const db = { call: (async (fn: string, ...a: unknown[]) => { calls.push([fn, a]); return fn === 'sanmar_po_next' ? j : { ok: true }; }) as never };
    const r = await submitNextPo({ config: cfg, db, fetchImpl: answer as never });
    return { r, calls };
  };
  it('does nothing when no order waits', async () => { expect((await run(async () => new Response(''), null)).r).toBe('none'); });
  it('records a pass', async () => {
    const { r, calls } = await run(async () => new Response('<r><transactionId>1</transactionId></r>'));
    expect(r).toBe('ok');
    expect(calls[1]).toEqual(['sanmar_po_result', ['p1', { ok: true, mode: 'check', transaction_id: '1', message: '' }]]);
  });
  it('records a refusal as final', async () => {
    const { r, calls } = await run(async () => new Response('<r><transactionId>0</transactionId><ServiceMessage><code>230</code><description>Part not found</description></ServiceMessage></r>'));
    expect(r).toBe('refused');
    expect((calls[1][1][1] as { ok: boolean }).ok).toBe(false);
  });
  it('tries a network failure again later', async () => {
    const { r, calls } = await run(async () => { throw new Error('socket'); });
    expect(r).toBe('retry');
    expect(calls[1][1][1]).toMatchObject({ ok: false, retry: true });
  });
  it('refuses an order with a bad address without calling SanMar', async () => {
    let called = false;
    const { r } = await run(async () => { called = true; return new Response(''); }, { ...job, lines: [{ part_id: null, qty: 1 }] });
    expect(r).toBe('refused'); expect(called).toBe(false);
  });
});
