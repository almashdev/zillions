import { afterEach, describe, expect, test, vi } from 'vitest';
import { typedSums } from '@/features/money/invoice-sums';
import { missingWords, paidByWords, receiptWord } from '@/features/money/expenses';
import { standWords, totalRows, writtenInvoiceBody, type WrittenInvoice } from '@/features/money/written-invoice';

const door = vi.hoisted(() => vi.fn());
const store = vi.hoisted(() => ({ put: vi.fn(async () => {}), delete: vi.fn(async () => {}) }));
vi.mock('@/server/session', () => ({ door, currentStaff: vi.fn() }));
vi.mock('@/server/storage', () => ({ files: () => store, roomForFiles: async () => true }));
afterEach(() => { door.mockReset(); store.put.mockClear(); store.delete.mockClear(); });

const ON = { tax_bps: 1300, pst_bps: 0 }, BC = { tax_bps: 500, pst_bps: 700 };
const INV: WrittenInvoice = { number: 'ZI-1001', token: 'a'.repeat(48), state: 'open', name: 'Sam Lee', company: 'Lake Events', email: 'sam@example.test', address: '1 Test Street\nToronto', po: 'PO 7', note: 'Thank you.',
  lines: [{ what: 'Booth set up', qty: 2, unit_cents: 21000, cents: 42000 }, { what: 'Discount', qty: 1, unit_cents: -2000, cents: -2000 }], subtotal_cents: 40000, tax_cents: 5200, pst_cents: 0, total_cents: 45200, tax_label: 'HST 13% (Ontario)', no_tax_why: null,
  paid_cents: 0, refunded_cents: 0, credited_cents: 0, balance_cents: 45200, due_on: '2027-01-16', date: '2027-01-02', void_reason: null, seller: 'Zillions', seller_address: null, tax_number: '12345 RT0001', contact: null, etransfer_email: 'pay@example.test', answer: null, payments: [] };

describe('the total while typing is the one the database makes', () => {
  test('worked by hand', () => {
    expect(typedSums([{ qty: '2', price: '210' }, { qty: '1', price: '-20' }], ON)).toEqual({ subtotal: 40000, tax: 5200, total: 45200 });
    expect(typedSums([{ qty: '1', price: '99.99' }], BC)).toEqual({ subtotal: 9999, tax: 1200, total: 11199 }); // 5.00 and 7.00
    expect(typedSums([{ qty: '1', price: '$1,200.50' }], null)).toEqual({ subtotal: 120050, tax: 0, total: 120050 });
  });
  test('half a cent goes away from zero, also on a discount; nothing typed is nothing', () => {
    expect(typedSums([{ qty: '2.5', price: '1.01' }], null).subtotal).toBe(253);
    expect(typedSums([{ qty: '10', price: '1' }, { qty: '2.5', price: '-1.01' }], null).subtotal).toBe(747);
    expect(typedSums([{ qty: '', price: '' }], ON)).toEqual({ subtotal: 0, tax: 0, total: 0 });
  });
});

describe('the words of an invoice', () => {
  test('the file has the lines, the tax, how to pay and the due day', () => {
    const t = writtenInvoiceBody(INV);
    for (const x of ['Invoice ZI-1001', 'GST/HST number: 12345 RT0001', 'Lake Events', 'Booth set up: 2 x $210.00 = $420.00', 'Discount: 1 x -$20.00 = -$20.00', 'HST 13% (Ontario): $52.00', 'Total (CAD): $452.00', '$452.00 is still to pay, by', 'pay@example.test with ZI-1001']) expect(t).toContain(x);
  });
  test('each state says what it means for the customer', () => {
    expect(standWords({ ...INV, state: 'draft' })).toBe('This is a draft. It was not sent.');
    expect(standWords({ ...INV, state: 'void', void_reason: 'Written twice' })).toBe('This invoice is void. You owe nothing on it. Written twice.');
    expect(standWords({ ...INV, state: 'paid', paid_cents: 45200, balance_cents: 0 })).toBe('Paid in full. Thank you.');
    expect(standWords({ ...INV, state: 'credited', credited_cents: 45200, balance_cents: 0 })).toBe('You owe nothing on this invoice.');
    expect(standWords({ ...INV, state: 'give_back', paid_cents: 46200, balance_cents: -1000 })).toBe('$10.00 comes back to you.');
    expect(writtenInvoiceBody({ ...INV, state: 'void', balance_cents: 0 })).not.toContain('e-Transfer');
  });
  test('no tax says why', () => { expect(totalRows({ ...INV, no_tax_why: 'Outside Canada', tax_cents: 0 })).toContainEqual(['Tax', 'none (Outside Canada)']); });
});

describe('saving a draft', () => {
  const staff = { id: 's', role: 'finance' } as never;
  test('the rows become numbered lines, and a discount of the app gets its minus once', async () => {
    door.mockResolvedValue({ id: 'x', message: 'Saved.' });
    const { saveInvoice } = await import('@/server/invoices');
    await saveInvoice(staff, { id: 'x', name: 'Sam', what_9: 'smuggled', lines: JSON.stringify([{ what: 'A', qty: '1', price: '20', less: '' }, { what: 'B', qty: '1', price: '5', less: 'on' }, { what: 'C', qty: '1', price: '-5', less: 'on' }]) });
    expect(door).toHaveBeenCalledWith(staff, 'staff_do', 'invoice_save', { id: 'x', name: 'Sam', what_1: 'A', qty_1: '1', price_1: '20', what_2: 'B', qty_2: '1', price_2: '-5', what_3: 'C', qty_3: '1', price_3: '-5' });
    await expect(saveInvoice(staff, { lines: '{' })).rejects.toThrow('could not be read');
  });
});

describe('expenses', () => {
  test('words', () => {
    expect(missingWords({ repeats: 1, receipts: 2 })).toBe('1 bill to add, 2 receipts are missing'); expect(missingWords({ repeats: 0, receipts: 0 })).toBe('');
    expect(paidByWords({ paid_by: null, repaid_on: null })).toBeNull(); expect(paidByWords({ paid_by: 'Alex', repaid_on: null })).toBe('Paid by Alex, to pay back'); expect(paidByWords({ paid_by: 'Alex', repaid_on: '2027-01-02' })).toBe('Paid by Alex, paid back January 2, 2027');
    expect(receiptWord({ receipt: false, no_receipt: true, receipt_due: false })).toBe('not needed');
  });
  const pdf = new Uint8Array(Buffer.from('%PDF-1.4 x')), finance = { id: 's', role: 'finance' } as never;
  test('what a receipt is comes from its bytes, and its size is capped', async () => {
    const { MAX_RECEIPT_BYTES, readReceipt } = await import('@/server/receipts');
    expect((await readReceipt(new File(['<svg/>'], 'bill.pdf', { type: 'application/pdf' }))).message).toBe('The receipt must be a PDF, PNG or JPEG file.');
    expect((await readReceipt(new File([new Uint8Array(MAX_RECEIPT_BYTES + 1)], 'big.pdf'))).message).toContain('larger than 15 MB');
    expect(await readReceipt(new File([pdf], 'x.bin'))).toMatchObject({ ok: true }); expect(await readReceipt(null)).toMatchObject({ ok: true, bytes: null });
  });
  test('a saved receipt replaces the old file; a refusal leaves no file behind; other roles never store one', async () => {
    const { attachReceipt } = await import('@/server/receipts');
    door.mockResolvedValueOnce({ old: 'receipts/old.pdf' });
    expect((await attachReceipt(finance, 'e1', pdf)).ok).toBe(true); expect(store.delete).toHaveBeenCalledWith('receipts/old.pdf');
    store.delete.mockClear(); store.put.mockClear(); door.mockRejectedValueOnce(Object.assign(new Error('That expense is gone.'), { code: '22023' }));
    expect((await attachReceipt(finance, 'e1', pdf)).ok).toBe(false); expect(store.delete).toHaveBeenCalledTimes(1);
    store.put.mockClear(); expect((await attachReceipt({ id: 's', role: 'sales' } as never, 'e1', pdf)).ok).toBe(false); expect(store.put).not.toHaveBeenCalled();
  });
});
