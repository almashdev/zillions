import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const ROLES = ['admin', 'sales', 'support', 'production', 'finance'] as const;
export type Role = (typeof ROLES)[number];

/** The fake hub signs in whoever the control address names (scripts/e2e-server.mjs). */
export async function signInAs(page: Page, role: Role): Promise<void> {
  const control = (JSON.parse(readFileSync('.next/e2e-control.json', 'utf8')) as { url: string }).url;
  const r = await fetch(`${control}/as/${role}`, { method: 'POST' });
  expect(r.ok, `the fake hub accepts the role ${role}`).toBe(true);
  await page.context().clearCookies();
  await page.goto('/sso/start?next=/staff');
  await expect(page).toHaveURL(/\/staff$/);
  await expect(page.getByRole('heading', { level: 1, name: 'Today' })).toBeVisible();
}

/** What every page must hold at both widths: one h1, no sideways scroll, no error screen, and no serious or critical
 *  accessibility problem (WCAG 2.1 A and AA rules). */
export async function checkPage(page: Page, what: string): Promise<void> {
  await expect(page.locator('h1'), `${what}: exactly one h1`).toHaveCount(1);
  await expect(page.getByText('Something went wrong'), `${what}: no error screen`).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${what}: no sideways scroll`).toBeLessThanOrEqual(1);
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(' ')}`);
  expect(bad, `${what}: accessibility`).toEqual([]);
}

/** Same-origin links of the page, without fragments, sign-out and files. */
export async function linksOf(page: Page, keep: RegExp): Promise<string[]> {
  const hrefs = await page.locator('a[href]').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
  const origin = new URL(page.url()).origin;
  const out = new Set<string>();
  for (const h of hrefs) { try { const u = new URL(h); if (u.origin === origin && keep.test(u.pathname)) out.add(u.pathname + u.search); } catch { /* not an address */ } }
  return [...out];
}
