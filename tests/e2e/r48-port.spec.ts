import { spawnSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { alertOf, checkPage, signInAs } from './helpers';

// The release 48 port: the new staff and Admin pages fit every width, the Admin publishes a terms update (the email is
// queued), a customer agrees in the pop-up and saves notification choices.
const DB = `${(process.env.ZIL_PGURL ?? '').replace(/\/[^/]*$/, '')}/${process.env.ZIL_E2E_DB ?? 'zillions_e2e'}`;
const sql = (q: string) => { const r = spawnSync('psql', ['-X', '-q', '-At', DB, '-c', q], { encoding: 'utf8' }); return r.stdout.trim(); };
const WIDTHS = [320, 375, 768, 1280, 1440];
const PAGES = ['/staff/notifications', '/staff/listings', '/staff/social', '/staff/evidence', '/staff/disputes', '/staff/data-checks', '/staff/work-chats', '/staff/agreement', '/admin/staff-access', '/admin/terms'];

/** No text wider than its box: every heading, cell, label and button keeps its words inside (no squished or clipped text). */
async function noClippedText(page: Page, what: string): Promise<void> {
  const bad = await page.evaluate(() => [...document.querySelectorAll('main h1, main h2, main th, main td, main label, main button, main a, main p')]
    .filter((e) => (e as HTMLElement).offsetParent && getComputedStyle(e).overflowX !== 'auto' && getComputedStyle(e).textOverflow !== 'ellipsis')
    .filter((e) => e.scrollWidth > e.clientWidth + 1 && !e.closest('[role="region"]'))
    .map((e) => `${e.tagName} "${(e.textContent ?? '').trim().slice(0, 40)}"`).slice(0, 5));
  expect(bad, `${what}: text inside its box`).toEqual([]);
}

test.describe('release 48 port', () => {
  test.skip(({ viewport }) => (viewport?.width ?? 0) !== 1440, 'runs once; it sets each width itself');

  test('the new working pages fit every width', async ({ page }) => {
    test.setTimeout(180_000);
    await signInAs(page, 'admin');
    for (const path of PAGES) {
      for (const width of WIDTHS) {
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        await expect(page.locator('h1')).toHaveCount(1);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
        expect(overflow, `${path} at ${width}: no sideways scroll`).toBeLessThanOrEqual(1);
        await noClippedText(page, `${path} at ${width}`);
        await page.screenshot({ path: test.info().outputPath(`${path.replace(/\//g, '_')}-${width}.png`), fullPage: true });
      }
      await page.setViewportSize({ width: 1440, height: 900 });
      await checkPage(page, path);
    }
  });

  test('a terms update is emailed and a customer agrees, then saves their choices', async ({ page }) => {
    test.setTimeout(120_000);
    expect(process.env.ZIL_PGURL, 'reads the database (ZIL_PGURL, as scripts/e2e.sh has)').toBeTruthy();
    const stamp = Date.now(), base = test.info().project.use.baseURL!, email = `terms-${stamp}@example.test`;
    sql(`insert into zil.customers (email, name, email_verified) values ('${email}', 'Tess Terms', true)`);

    await signInAs(page, 'admin');
    await page.goto('/admin/terms');
    await page.getByLabel('Who it is for').selectOption('customer');
    await page.getByLabel('What changed, in a sentence or two').fill(`Returns now have 30 days (${stamp}).`);
    await page.getByRole('button', { name: 'Publish the update' }).click();
    // a done answer is a status, not an alert (src/features/staff/Act.tsx)
    await expect(page.getByRole('status').filter({ hasText: 'Published' })).toBeVisible();
    await expect.poll(() => sql(`select count(*) from zil.email_jobs where template = 'account_terms_updated' and to_address = '${email}'`), { timeout: 15_000 }).toBe('1');

    await page.context().clearCookies();
    const ask = await page.request.post(`${base}/api/account/signin`, { headers: { origin: base, 'sec-fetch-site': 'same-origin', 'x-real-ip': `192.0.2.${(stamp + 7) % 250}` }, data: { email, next: '/account/notifications' } });
    expect(ask.ok()).toBe(true);
    const link = sql(`select substring(html from '/account/verify[?]t=[A-Za-z0-9_-]+') from app.notification_outbox where to_address = '${email}' and html like '%/account/verify%' order by created_at desc limit 1`);
    expect(link).toMatch(/^\/account\/verify\?t=/);
    await page.goto(base + link);
    await page.goto('/account/notifications');
    await expect(page.getByText('We have updated our terms')).toBeVisible();
    await page.getByRole('button', { name: 'I agree' }).click();
    await expect(page.getByText('We have updated our terms')).toHaveCount(0);
    expect(sql(`select count(*) from zil.terms_accept where who = app.nwho('customer', '${email}') and audience = 'customer'`)).toBe('1');

    await checkPage(page, 'notification choices');
    await page.getByRole('radio', { name: /one email a day/i }).check();
    await page.getByRole('button', { name: 'Save my choices' }).click();
    // a saved answer is a status (src/features/r48/SelfForm.tsx), not an alert
    await expect(page.locator('[data-saved]')).toBeVisible();
    await expect.poll(() => sql(`select cadence from zil.notify_profile where who = app.nwho('customer', '${email}')`)).toBe('daily');
  });
});
