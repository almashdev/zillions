import { describe, expect, it, vi } from 'vitest';
import { settingFields, settingValue } from '@/features/staff/setting-fields';
import { staffMenu, staffNav } from '@/features/staff/nav';
import { askedLine, askedRows, fillReply, leadFilter, phoneWords } from '@/features/staff/leads';
import { topAlerts } from '@/features/staff/today';
import { matchPages } from '@/features/search/staff-pages';
vi.mock('server-only', () => ({}));
const { ALLOWED, doneWords, prepareFields } = await import('@/server/staff-allowed');
const staff = { id: 's1', name: 'Pat', role: 'admin' } as never;
const typed = (fields: ReturnType<typeof settingFields>, change: Record<string, string> = {}) => Object.fromEntries(fields.map((f) => [f.name, change[f.label] ?? (f.kind === 'bool' ? (f.value === 'true' ? 'on' : '') : f.value)]));

describe('staff menu', () => {
  it.each(['admin', 'sales', 'support', 'production', 'finance'])('%s: at most seven main items, every page once', (role) => {
    const m = staffMenu(role), all = staffNav(role).map(([h]) => h);
    expect(m.main.length).toBeLessThanOrEqual(7);
    expect(m.main[0]![0]).toBe('/staff');
    expect(new Set(all).size).toBe(all.length);
    if (role !== 'admin') expect(all.some((h) => h.startsWith('/admin'))).toBe(false);
  });
  it('the search finds only the pages of the role', () => {
    expect(matchPages(staffNav('admin'), 'sett')[0]?.rows[0]?.href).toBe('/admin/settings');
    expect(matchPages(staffNav('sales'), 'settings')).toEqual([]);
  });
});

describe('settings as fields', () => {
  const base = { enabled: true, flat_cents: 2500, yearly_bps: 1500, names: ['a', 'b'], days: [2, 5], text: 'x', rate: null, table: [{ a: 1 }], sub: { max_days: 3 } };
  it('nothing typed changes nothing', () => { expect(settingValue('x', base, typed(settingFields('x', base)))).toEqual({ ok: true, value: base }); });
  it('dollars, percentages, lists and switches come back as stored', () => {
    const r = settingValue('x', base, typed(settingFields('x', base), { Flat: '$1,019.99', Yearly: '12.5', Days: '1, 9', Enabled: '', Rate: '0.8', 'Sub: max days': '7' }));
    expect(r).toEqual({ ok: true, value: { ...base, flat_cents: 101999, yearly_bps: 1250, days: [1, 9], enabled: false, rate: 0.8, sub: { max_days: 7 } } });
  });
  it('a wrong value names its field', () => {
    expect(settingValue('x', base, typed(settingFields('x', base), { Flat: 'ten' }))).toEqual({ ok: false, message: 'Flat: give a number.' });
    expect(settingValue('x', base, typed(settingFields('x', base), { Days: '1, two' })).ok).toBe(false);
  });
  it('the action sends the whole group to the database', () => {
    const f = settingFields('shipping', { flat_cents: 2500 });
    expect(prepareFields('setting_set', { key: 'shipping', base: '{"flat_cents":2500}', [f[0]!.name]: '30' }, staff)).toEqual({ ok: true, p: { key: 'shipping', value: { flat_cents: 3000 } } });
  });
});

describe('actions', () => {
  it('a refund is typed in dollars and sent in cents', () => {
    expect(prepareFields('claim_act', { do: 'refund', amount: '$1,049.95' }, staff)).toEqual({ ok: true, p: { do: 'refund', amount_cents: '104995' } });
    for (const amount of ['', '0', '-5', '4.999', 'all']) expect(prepareFields('claim_act', { do: 'refund', amount }, staff).ok).toBe(false);
  });
  it('the words of the database win over the words of the form', () => { expect(doneWords({ message: '3 leads changed.' }, 'Saved.')).toBe('3 leads changed.'); expect(doneWords({ ok: true }, 'Saved.')).toBe('Saved.'); });
  it('moving orders needs the ops door', () => { expect(ALLOWED.orders_bulk).toBe('ops_do'); });
});

describe('leads', () => {
  it('opens on the work list', () => { expect(leadFilter(undefined)).toBe('open'); expect(leadFilter('won')).toBe('won'); expect(leadFilter('x')).toBe('open'); });
  it('a saved reply takes the first name and the number', () => { expect(fillReply('Hi {name}, order {number}.', 'Ana Lopez', 'Z-1')).toBe('Hi Ana, order Z-1.'); expect(fillReply('Hi {name}.', null)).toBe('Hi there.'); });
  it('a quote starts from what was asked', () => {
    expect(askedLine({ product_type: 'hoodies', quantity: 60, method: 'embroidery', locations: ['front', 'left_sleeve'] })).toEqual({ description: 'Hoodies, print on front and left sleeve', print_method: 'embroidery', quantity: '60' });
    expect(askedLine({ company: 'X' })).toBeNull();
  });
  it('shows what was asked in words', () => { expect(askedRows({ method: 'dtf', estimate_low_cents: 38000, locations: ['front'], empty: '', ref: 'abc' })).toEqual([['Method', 'DTF'], ['Estimate low', '$380.00'], ['Locations', 'front']]); expect(phoneWords('+14165550102')).toBe('(416) 555-0102'); });
  it('alerts of one kind are one line', () => { const a = (id: string, title: string) => ({ id, title, body: null, url: '/', tier: 'urgent', created_at: '' }); expect(topAlerts([a('1', 'A'), a('2', 'A'), a('3', 'B')]).map((x) => [x.title, x.n])).toEqual([['A', 2], ['B', 1]]); });
});
