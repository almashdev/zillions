import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { nearPostal, withPostal } from '@/lib/postal';

describe('a postal code fills in the city and the province', () => {
  test.each([['k1a0b1', 'K1A 0B1', 'ON', 'Ottawa'], ['M5V 2T6', 'M5V 2T6', 'ON', 'Toronto'], ['H2X-1Y4', 'H2X 1Y4', 'QC', 'Montréal'], ['v6b 1a1', 'V6B 1A1', 'BC', 'Vancouver'], ['T3A 0A1', 'T3A 0A1', 'AB', 'Calgary'],
    ['L3X 1A1', 'L3X 1A1', 'ON', null], ['H3Y 1A1', 'H3Y 1A1', 'QC', null], ['X0A 0H0', 'X0A 0H0', 'NU', null], ['X1A 1A1', 'X1A 1A1', 'NT', 'Yellowknife']])('%s', (typed, postal_code, province, city) => expect(nearPostal(typed)).toEqual({ postal_code, province, city }));
  test.each(['', 'K1A', 'K1A 0B', 'D1A 0B1', 'K1O 0B1', '90210', 'K1A 0B12'])('"%s" is no whole postal code', (v) => expect(nearPostal(v)).toBeNull());
  const a = { line1: '1 Main St', city: '', province: 'ON', postal_code: '' };
  test('an empty city and the province follow', () => expect(withPostal(a, 'v6b1a1')).toEqual({ ...a, city: 'Vancouver', province: 'BC', postal_code: 'V6B 1A1' }));
  test('a town the person wrote stays', () => expect(withPostal({ ...a, city: 'Westmount' }, 'H2X 1Y4')).toMatchObject({ city: 'Westmount', province: 'QC' }));
  test('the city of the code before follows the new one', () => expect(withPostal({ ...a, city: 'Toronto', postal_code: 'M5V 2T' }, 'K1A 0B1')).toMatchObject({ city: 'Ottawa' }));
  test('a code with several towns keeps what stands there', () => expect(withPostal({ ...a, city: 'Newmarket' }, 'L3X 1A1')).toMatchObject({ city: 'Newmarket', province: 'ON' }));
  test('half a code changes nothing else', () => expect(withPostal({ ...a, city: 'Toronto' }, 'V6B')).toEqual({ ...a, city: 'Toronto', postal_code: 'V6B' }));
  test('the app has the same file', () => expect(readFileSync('apps/zillions-native/src/postal.ts', 'utf8')).toBe(readFileSync('src/lib/postal.ts', 'utf8')));
});
