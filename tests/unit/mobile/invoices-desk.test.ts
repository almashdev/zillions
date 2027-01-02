import { beforeEach, describe, expect, test, vi } from 'vitest';
import { ALLOWED, MONEY_ACTIONS } from '@/server/staff-allowed';
import type { DAct, DBlock, Desk } from '@/features/mobile/desk';

// The app's invoice desks (src/server/mobile/desks/invoices.ts): who may write, what each state offers, and that every action is one the act path knows.
const reads: Record<string, unknown> = {};
vi.mock('@/server/session', () => ({ door: vi.fn(async (...a: unknown[]) => { const n = String(a[2]); if (n in reads) return reads[n]; throw Object.assign(new Error('no'), { code: '42501' }); }) }));
const ID = '11111111-1111-4111-8111-111111111111';
const START = { new_id: ID, due_on: '2027-01-16', today: '2027-01-02', name: 'Sam Lee', company: null, email: 'sam@example.test', province: 'ON', provinces: [{ code: 'ON', name: 'Ontario', tax_bps: 1300, pst_bps: 0 }] };
const INV = { id: ID, number: 'ZI-1001', token: 'a'.repeat(48), status: 'sent', state: 'part_paid', name: 'Sam Lee', company: null, email: 'sam@example.test', address: null, province: 'ON', po: null, note: null, customer_id: null,
  lines: [{ what: 'Booth', qty: 1, unit_cents: 42000, cents: 42000 }, { what: 'Less', qty: 1, unit_cents: -2000, cents: -2000 }], subtotal_cents: 40000, tax_cents: 5200, pst_cents: 0, total_cents: 45200, tax_label: 'HST 13% (Ontario)', no_tax_why: null, paid_cents: 20000, refunded_cents: 0, credited_cents: 0, balance_cents: 25200,
  due_on: '2027-01-16', date: '2027-01-02', void_reason: null, seller: 'Zillions', seller_address: null, tax_number: null, contact: null, etransfer_email: null, answer: null, payments: [], created_at: '2027-01-02T10:00:00Z', sent_at: '2027-01-02T10:00:00Z', reminded_at: null, voided_at: null, by: 'Alex', bounced: false,
  events: [{ id: 'e1', kind: 'payment', amount_cents: 20000, at: '2027-01-02T11:00:00Z', note: null, undone: false, by: 'Alex', ref: 'B1', bank: false }] };
const desk = async (role: string, path: string): Promise<Desk | null> => {
  const d = await import('@/server/mobile/desks/invoices'), [p, q] = path.split('?'), last = p!.split('/').pop()!;
  const b = last === 'new' ? d.invoiceNew : last === 'owing' ? d.invoicesOwing : last === 'invoices' ? d.invoices : d.invoice;
  return b({ staff: { id: 's', role } as never, segs: [last], query: new URLSearchParams(q), path: p! });
};
const acts = (bs: DBlock[]): DAct[] => bs.flatMap((b) => (b.t === 'card' ? acts(b.blocks) : b.t === 'form' ? [b.act] : b.t === 'buttons' ? b.acts : b.t === 'list' ? b.rows.flatMap((r) => r.acts ?? []) : []));
const labels = (d: Desk | null) => acts(d!.blocks).map((a) => a.label);
beforeEach(() => { for (const k of Object.keys(reads)) delete reads[k]; });

describe('invoice desks', () => {
  test('Finance records, credits and reminds; money on it means no void', async () => {
    reads.invoice = INV;
    const l = labels(await desk('finance', `/staff/invoices/${ID}`));
    expect(l).toEqual(expect.arrayContaining(['Record the payment', 'Send a reminder now', 'Move the due day', 'Give a credit', 'It never arrived: take it off', 'Copy as a draft'])); expect(l).not.toContain('Make it void');
    const pay = acts((await desk('finance', `/staff/invoices/${ID}`))!.blocks).find((a) => a.label === 'Record the payment')!;
    expect(pay.inputs!.find((i) => i.name === 'how')!.options!.map((o) => o.label)).toEqual(['e-Transfer', 'Bank transfer', 'Cheque']); expect(pay.inputs!.some((i) => i.name === 'another')).toBe(true);
  });
  test('Sales read it and get no button', async () => { reads.invoice = INV; expect(labels(await desk('sales', `/staff/invoices/${ID}`))).toEqual([]); });
  test('a draft has its form, with a discount as a line of its own kind; a closed role gets words, a wrong id nothing', async () => {
    reads.invoice = { ...INV, number: null, status: 'draft', state: 'draft', paid_cents: 0, balance_cents: 0, events: [] }; reads.invoice_start = START;
    const form = acts((await desk('finance', `/staff/invoices/${ID}`))!.blocks).find((a) => a.action === 'invoice_save')!;
    expect(JSON.parse(form.inputs!.find((i) => i.name === 'lines')!.value!)).toEqual([{ what: 'Booth', qty: '1', price: '420.00', less: '' }, { what: 'Less', qty: '1', price: '20.00', less: 'on' }]);
    delete reads.invoice_start; expect(acts((await desk('sales', '/staff/invoices/new'))!.blocks)).toEqual([]); expect(await desk('finance', '/staff/invoices/nope')).toBeNull();
  });
  test('every action is known, and each that moves money is marked', async () => {
    const { CUSTOM } = await import('@/server/mobile/custom'); reads.invoice = INV;
    for (const s of [INV, { ...INV, paid_cents: 46200, balance_cents: -1000 }, { ...INV, paid_cents: 0, balance_cents: 45200, events: [] }]) { reads.invoice = s;
      for (const a of acts((await desk('admin', `/staff/invoices/${ID}`))!.blocks)) { expect(a.action in ALLOWED || a.action in CUSTOM, a.action).toBe(true); if (['payment', 'refund', 'credit', 'mistake', 'void'].includes(a.fields?.do ?? '')) { expect(a.money, a.label).toBe(true); expect(MONEY_ACTIONS.has(a.action)).toBe(true); } } }
  });
  test('the list opens an order or an invoice, and who owes its rows', async () => {
    const r = { id: 'i', number: 'ZI-1001', name: 'Sam', email: 'sam@example.test', status: 'late', date: '2027-01-02T10:00:00Z', total_cents: 100, paid_cents: 0, refunded_cents: 0, balance_cents: 100, due_on: '2027-01-01' };
    reads.invoices = { owing_count: 1, owing_cents: 100, drafts: 0, rows: [{ ...r, kind: 'invoice', url: '/staff/invoices/i' }, { ...r, id: 'o', kind: 'order', status: 'new', url: '/staff/orders/o', due_on: null }] };
    const list = (await desk('support', '/staff/invoices?show=owing'))!.blocks.find((b) => b.t === 'list')!;
    expect(list.t === 'list' && list.rows.map((x) => [x.path, x.badge?.text])).toEqual([['/staff/invoices/i', 'Late'], ['/staff/orders/o', expect.any(String)]]);
    reads.invoices_owing = { on: '2027-01-02', total_cents: 100, not_due_cents: 0, d30_cents: 100, d60_cents: 0, older_cents: 0, people: [{ name: 'Sam', email: 'sam@example.test', customer_id: null, owed_cents: 100, oldest: '2027-01-01', not_due_cents: 0, d30_cents: 100, d60_cents: 0, older_cents: 0, items: [{ kind: 'invoice', number: 'ZI-1001', url: '/staff/invoices/i', owed_cents: 100, due: '2027-01-01', days: 1 }] }] };
    expect(JSON.stringify(await desk('sales', '/staff/invoices/owing'))).toContain('1 day late');
  });
});
