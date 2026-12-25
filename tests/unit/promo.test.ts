import { describe, expect, it } from 'vitest';
import { promoDetail, promoWords } from '@/lib/promo';

// REQ-009: the site, the app and the Admin page say the same thing about a promo
const promo = { code: 'BOXING15', headline: 'Boxing Week', percent: 15, min_subtotal_cents: 10000, ends_on: '2026-12-31' };
describe('the words of a promo', () => {
  it('names the percentage, the smallest order and the last day', () => {
    expect(promoWords(promo)).toBe('Boxing Week: 15% off orders of $100 or more, until December 31.');
    expect(promoWords({ ...promo, min_subtotal_cents: 0 })).toBe('Boxing Week: 15% off, until December 31.');
  });
  it('counts its paid orders for Admin', () => {
    const row = { ...promo, id: 'x', starts_on: '2026-12-26', state: 'on' as const, orders: 1, sales_cents: 45050, given_cents: 7950 };
    expect(promoDetail(row)).toBe('Code BOXING15. December 26 to December 31. Orders of $100 or more. 1 paid order for $450.50, $79.50 given off.');
    expect(promoDetail({ ...row, orders: 0 })).toContain('No paid order yet.');
  });
});
