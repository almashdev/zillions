import { readFileSync } from 'node:fs';
import AxeBuilder from '@axe-core/playwright';
import { expect, type Page } from '@playwright/test';

export const ROLES = ['admin', 'sales', 'support', 'production', 'finance'] as const;
export type Role = (typeof ROLES)[number];

/** The fake hub signs in whoever the control address names (scripts/e2e-server.mjs). */
export async function signInAs(page: Page, role: Role): Promise<void> {
  const control = (JSON.parse(readFileSync(process.env.E2E_CONTROL_FILE ?? '.next/e2e-control.json', 'utf8')) as { url: string }).url;
  const r = await fetch(`${control}/as/${role}`, { method: 'POST' });
  expect(r.ok, `the fake hub accepts the role ${role}`).toBe(true);
  await page.context().clearCookies();
  // the What's new pop-up opens once per person and release and makes the page inert; the portal pages are checked behind it
  await page.addInitScript(() => { const t = setInterval(() => {
    const notes = document.querySelector('.aknew[open] .aknew__body');   // the button opens once the notes were read to the end
    if (notes) { notes.scrollTop = notes.scrollHeight; document.querySelector<HTMLButtonElement>('.aknew__ok')?.click(); }
  }, 200); setTimeout(() => clearInterval(t), 5000); });
  await page.goto('/sso/start?next=/staff');
  await expect(page).toHaveURL(/\/staff$/);
  await expect(page.getByRole('heading', { level: 1, name: /^Good (morning|afternoon|evening)$/ })).toBeVisible();
  // the notes open when React takes over the page: wait for that, for them to be closed and for the "seen" marks to be saved
  await page.waitForFunction(() => { const b = document.querySelector('[data-testid="whats-new-link"]'); return !b || Object.keys(b).some((k) => k.startsWith('__reactProps')); });
  await expect(page.locator('.aknew[open]')).toHaveCount(0);
  await page.waitForLoadState('networkidle');
}

/** What every page must hold at both widths: one h1, no sideways scroll, no error screen, and no serious or critical
 *  accessibility problem (WCAG 2.1 A and AA rules). */
export async function checkPage(page: Page, what: string): Promise<void> {
  await expect(page.locator('h1'), `${what}: exactly one h1`).toHaveCount(1);
  await expect(page.getByText('Something went wrong'), `${what}: no error screen`).toHaveCount(0);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${what}: no sideways scroll`).toBeLessThanOrEqual(1);
  await page.emulateMedia({ reducedMotion: 'reduce' }); // axe reads colours: the cookie bar must not be mid fade-in
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  const axe = await new AxeBuilder({ page }).withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa']).analyze();
  const bad = axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical').map((v) => `${v.id} (${v.nodes.length}): ${v.nodes[0]?.target.join(' ')}`);
  expect(bad, `${what}: accessibility`).toEqual([]);
}

/** Same-origin links of the page, without fragments, sign-out and files. */
export async function linksOf(page: Page, keep: RegExp): Promise<string[]> {
  // a link marked download (a CSV or PDF) is a file, not a page to crawl
  const hrefs = await page.locator('a[href]:not([download])').evaluateAll((as) => as.map((a) => (a as HTMLAnchorElement).href));
  const origin = new URL(page.url()).origin;
  const out = new Set<string>();
  for (const h of hrefs) { try { const u = new URL(h); if (u.origin === origin && keep.test(u.pathname)) out.add(u.pathname + u.search); } catch { /* not an address */ } }
  return [...out];
}

/** No sideways scroll, and each label of the staff menu inside the screen and its own line (ported from the reference platform's Release 46). */
export async function fitsPhone(page: Page, what: string): Promise<void> {
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
  expect(overflow, `${what}: no sideways scroll`).toBeLessThanOrEqual(1);
  const out = await page.evaluate(() => [...document.querySelectorAll('nav[aria-label="Staff"] a, header button')].filter((b) => (b as HTMLElement).offsetParent).map((b) => {
    const lbl = b.querySelector('.gm-lbl'); // kit Guide me: under 40rem the label is visually hidden (icon only), so there is no visible label to fit
    if (lbl && getComputedStyle(lbl).position === 'absolute') return null;
    const range = document.createRange(); range.selectNodeContents(b);
    const lr = range.getBoundingClientRect(); const br = b.getBoundingClientRect();
    if (lr.width <= 1) return null;
    return lr.left < br.left - 0.5 || lr.right > br.right + 0.5 || br.right > window.innerWidth + 0.5 ? `"${b.textContent}" ${Math.round(lr.left)}..${Math.round(lr.right)} in ${Math.round(br.left)}..${Math.round(br.right)}` : null;
  }).filter(Boolean));
  expect(out, `${what}: menu labels inside their buttons`).toEqual([]);
}

/** The page's own alert. Next.js keeps an empty route announcer with role alert on every page, so a bare getByRole('alert') matches two. */
export const alertOf = (page: Page) => page.getByRole('alert').and(page.locator(':not(#__next-route-announcer__)'));
