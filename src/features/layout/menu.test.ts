import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { validateMenu } from '@almash/kit/site-menu/rules';
import type { MenuItem } from '@almash/kit/site-menu';
import { menuFor, PRINT_SHOP_SIDE } from './menu.ts';

const flat = (l: MenuItem[]): MenuItem[] => l.flatMap((i) => [i, ...flat(i.children ?? [])]);

test('both menus pass the kit rules and never link the print-shop side (REQ-082)', () => {
  for (const p of [true, false]) assert.deepEqual(validateMenu(menuFor(p), { forbid: PRINT_SHOP_SIDE }), []);
});
test('every menu link has a page', () => {
  for (const i of flat(menuFor(true))) assert.ok(existsSync(new URL(`../../app${i.href.split('?')[0]}/page.tsx`, import.meta.url)), `${i.href} has no page`);
});

test('customer pages, footer and homepage never link the print-shop side (REQ-082)', async () => {
  const { readFileSync } = await import('node:fs');
  for (const f of ['../layout/Footer.tsx', '../../app/page.tsx', '../../app/about/page.tsx']) {
    assert.ok(!/href=["'{`]*\/(for-)?print-shops/.test(readFileSync(new URL(f, import.meta.url), 'utf8')), `${f} links the print-shop side`);
  }
});
