import { spawnSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { checkPage, signInAs } from './helpers';

// R4 acceptance: a print shop applies, Admin approves it and sets its rates, the shop signs in with the email link,
// signs the partner agreement (and is then active), and opens its own branded store.
const DB = `${(process.env.ZIL_PGURL ?? '').replace(/\/[^/]*$/, '')}/${process.env.ZIL_E2E_DB ?? 'zillions_e2e'}`;
const sql = (q: string) => { const r = spawnSync('psql', ['-X', '-q', '-At', DB, '-c', q], { encoding: 'utf8' }); return r.stdout.trim(); };

test('a print shop is approved, signs in, signs the agreement and opens its store', async ({ page, request, browser }) => {
  test.setTimeout(150_000);
  expect(process.env.ZIL_PGURL, 'reads the emailed sign-in link from the database (ZIL_PGURL, as scripts/e2e.sh has)').toBeTruthy();
  const stamp = Date.now(), base = test.info().project.use.baseURL!, email = `press-${stamp}@example.test`, name = `Pria Press ${stamp}`;
  // its own caller address, so the public form's rate limit is not shared with the other specs
  const apply = await request.post('/api/lead', { headers: { origin: base, 'sec-fetch-site': 'same-origin', 'x-forwarded-for': `198.51.100.${stamp % 250}` },
    data: { kind: 'supplier', name, email, detail: { business_name: `Press ${stamp}`, location: 'Hamilton', decoration_types: ['screen_print'] } } });
  expect(apply.ok()).toBe(true);

  await signInAs(page, 'admin');
  await page.goto('/staff/print-shops?status=applied');
  await checkPage(page, 'print shop applications');
  await page.getByRole('link', { name: `Press ${stamp}` }).click();
  await page.getByRole('button', { name: 'Approve' }).click();
  // the status buttons change with the status: the page now offers Activate
  await expect(page.getByRole('button', { name: 'Activate' })).toBeVisible();
  await page.getByLabel('Street').fill('2 Ink Rd');
  await page.getByLabel('City').fill('Hamilton');
  await page.getByLabel('Postal code').fill('L8P 1A1');
  await page.getByLabel('Screen printing per piece').fill('3.50');
  await page.getByRole('button', { name: 'Save', exact: true }).click();
  await expect(page.getByText('Saved.')).toBeVisible();
  await checkPage(page, 'print shop page');

  // the shop, in a browser of its own: the sign-in link from its email
  const shop = await (await browser.newContext({ viewport: page.viewportSize() ?? undefined })).newPage();
  const ask = await shop.request.post(`${base}/api/account/signin`, { headers: { origin: base, 'sec-fetch-site': 'same-origin', 'x-forwarded-for': `198.51.100.${stamp % 250}` }, data: { email, next: '/shop' } });
  expect(ask.ok()).toBe(true);
  const link = sql(`select substring(html from '/account/verify[?]t=[A-Za-z0-9_-]+') from app.notification_outbox where to_address = '${email}' and html like '%/account/verify%' order by created_at desc limit 1`);
  expect(link).toMatch(/^\/account\/verify\?t=/);
  await shop.goto(base + link);
  await expect(shop).toHaveURL(/\/shop$/);
  await expect(shop.getByText('Set up your shop')).toBeVisible();
  await checkPage(shop, 'shop home');
  await shop.goto(`${base}/shop/agreement`);
  await checkPage(shop, 'agreement');
  await shop.getByRole('button', { name: 'Read and sign' }).click();
  await expect(shop).toHaveURL(/\/shop\/agreement\/[A-Za-z0-9_-]+$/);
  await expect(shop.getByText(/screen print \$3\.50 a piece/).first()).toBeVisible();
  await checkPage(shop, 'agreement text');
  await shop.getByLabel(/Type your full name/).fill(name);
  await shop.getByRole('checkbox').check();
  await shop.getByRole('button', { name: 'Sign the agreement' }).click();
  await expect(shop.getByText(/Signed\. Thank you/)).toBeVisible();
  await shop.goto(`${base}/shop`);
  await expect(shop.getByText('Active', { exact: true })).toBeVisible();

  await shop.goto(`${base}/shop/store`);
  await checkPage(shop, 'store setup');
  await shop.getByLabel(/Store address/).fill(`press${stamp}`);
  await shop.getByLabel('Store name').fill(`Press Store ${stamp}`);
  await shop.getByRole('button', { name: 'Open my store' }).click();
  await expect(shop.getByText(/Store saved/)).toBeVisible();
  await shop.goto(`${base}/shop/guide`);
  await checkPage(shop, 'shop guide');
});
