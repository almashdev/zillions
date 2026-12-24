import { spawnSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { checkPage } from './helpers';

// R5 Zillions Rewards: a customer with points signs in, saves the birthday, turns points into a code and gives it back.
const DB = `${(process.env.ZIL_PGURL ?? '').replace(/\/[^/]*$/, '')}/${process.env.ZIL_E2E_DB ?? 'zillions_e2e'}`;
const sql = (q: string) => { const r = spawnSync('psql', ['-X', '-q', '-At', DB, '-c', q], { encoding: 'utf8' }); return r.stdout.trim(); };

test('a customer uses Zillions Rewards', async ({ page }) => {
  test.setTimeout(90_000);
  expect(process.env.ZIL_PGURL, 'reads the emailed sign-in link from the database (ZIL_PGURL, as scripts/e2e.sh has)').toBeTruthy();
  const stamp = Date.now(), base = test.info().project.use.baseURL!, email = `rewards-${stamp}@example.test`;
  sql(`insert into zil.customers (email, name) values ('${email}', 'Rita Rewards')`);
  sql(`insert into zil.reward_ledger (customer_id, kind, points, label) select id, 'adjust', 1200, 'Welcome points' from zil.customers where email = '${email}'`);
  const ask = await page.request.post(`${base}/api/account/signin`, { headers: { origin: base, 'sec-fetch-site': 'same-origin', 'x-real-ip': `192.0.2.${stamp % 250}` }, data: { email, next: '/account/rewards' } });
  expect(ask.ok()).toBe(true);
  const link = sql(`select substring(html from '/account/verify[?]t=[A-Za-z0-9_-]+') from app.notification_outbox where to_address = '${email}' and html like '%/account/verify%' order by created_at desc limit 1`);
  expect(link).toMatch(/^\/account\/verify\?t=/);
  await page.goto(base + link);
  await page.goto('/account/rewards');
  await expect(page.getByText('1,200 points to use')).toBeVisible();
  await checkPage(page, 'rewards page');

  await page.getByLabel('Date of birth').fill('1990-06-15');
  await page.getByRole('button', { name: 'Save my birthday' }).click();
  await expect(page.getByText('On file: June 15.', { exact: false })).toBeVisible();  // the form gives way to the date on file

  await page.getByLabel('Points', { exact: true }).fill('500');
  await page.getByRole('button', { name: 'Make a code' }).click();
  await expect(page.getByText(/Your code is RW[0-9A-F]{8}/)).toBeVisible();
  await page.reload();
  await expect(page.getByText('700 points to use')).toBeVisible();
  await page.getByRole('button', { name: 'Give it back' }).click();
  await expect(page.getByText('1,200 points to use')).toBeVisible();  // the code leaves the list, the points are back
});
