import { expect, test } from 'vitest';
import { canPrint, isSourcing, shopIssue } from '@/features/shop/labels';

test('a shop is told to print only when the artwork is approved and the blanks are in', () => {
  expect(canPrint({ status: 'routed', ready_to_print: true })).toBe(false);
  expect(canPrint({ status: 'blanks_shipped', ready_to_print: true })).toBe(false);
  expect(canPrint({ status: 'blanks_received', ready_to_print: false })).toBe(false);
  expect(canPrint({ status: 'blanks_received', ready_to_print: true })).toBe(true);
  expect(canPrint({ status: 'printed', ready_to_print: true })).toBe(false);
});
test('trouble finding blanks is our work, a problem of the shop keeps its name', () => {
  expect(shopIssue('no_blanks_source')).toBe('We are sourcing the blanks');
  expect(isSourcing('blanks_short')).toBe(false);
  expect(shopIssue('misprint')).toBe('Misprint');
});
