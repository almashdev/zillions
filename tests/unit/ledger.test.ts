import { describe, expect, it } from 'vitest';
import { ledgerCsv, ledgerQuery, ledgerTables } from '@/features/money/ledger';

describe('ledger views', () => {
  it('checks the query from the address', () => {
    expect(ledgerQuery({ view: 'gl', from: '2026-10-01', to: 'nope', account: '6400' })).toEqual({ view: 'gl', from: '2026-10-01', account: '6400' });
    expect(ledgerQuery({ view: 'drop table', account: '64' })).toEqual({ view: 'tb' });
  });
  it('writes the trial balance with debit and credit columns and totals', () => {
    const [t] = ledgerTables({ view: 'tb', rows: [{ code: '1000', name: 'Card provider balance', debit_cents: 11300, credit_cents: 0 }, { code: '4000', name: 'Sales', debit_cents: 0, credit_cents: 10000 }, { code: '2200', name: 'GST/HST payable', debit_cents: 0, credit_cents: 1300 }] }, true);
    expect(t.rows[0]).toEqual(['1000', 'Card provider balance', '113.00', '']);
    expect(t.rows.at(-1)).toEqual(['', 'Total', '113.00', '113.00']);
  });
  it('keeps the CRA lines of the return in order', () => {
    const [t] = ledgerTables({ view: 'tax', lines: [{ line: '101', label: 'Sales', cents: 10000 }, { line: '109', label: 'Net tax', cents: 1300 }] }, true);
    expect(t.rows.map((r) => r[0])).toEqual(['101', '109']);
  });
  it('quotes CSV cells and writes formulas as text, numbers as numbers', () => {
    const csv = ledgerCsv([{ title: 'T', head: ['a', 'b'], rows: [['=1+1', '-12.50'], ['Shop, Inc', 'x']] }]);
    expect(csv).toBe("T\na,b\n'=1+1,-12.50\n\"Shop, Inc\",x\n");
  });
});
