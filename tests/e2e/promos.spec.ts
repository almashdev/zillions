import { expect, test } from '@playwright/test';
import { checkPage, signInAs } from './helpers';

// REQ-009: an Admin plans a promo for today, the site shows it, checkout takes its code, and it ends when the Admin says so.
test('a promo runs from the Admin page to checkout', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const code = `BOX${String(Date.now()).slice(-7)}`, day = (n: number) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' }).format(Date.now() + n * 86_400_000);
  const end = async () => { await page.goto('/admin/promos'); page.once('dialog', (d) => void d.accept()); const row = page.getByRole('listitem').filter({ hasText: code }); await row.getByRole('button', { name: 'End it now' }).click(); await expect(row).toHaveCount(0); }; // no order used it, so it leaves the list
  await signInAs(page, 'admin');
  await page.goto('/admin/promos');
  await page.getByLabel('What the site says').fill('Boxing Week');
  await page.getByLabel('Code').fill(code);
  await page.getByLabel('Percent off (5 to 25)').fill('15');
  await page.getByLabel('First day').fill(day(0)); await page.getByLabel('Last day').fill(day(1));
  await page.getByLabel('Smallest order ($, optional)').fill('100');
  await page.getByRole('button', { name: 'Plan the promo' }).click();
  await expect(page.getByRole('listitem').filter({ hasText: code })).toContainText('Running');
  await checkPage(page, 'admin promos');
  const visitor = await (await browser.newContext({ ...test.info().project.use })).newPage();
  try {
    await visitor.context().setExtraHTTPHeaders({ 'x-real-ip': `192.0.2.${Date.now() % 250}` });
    await visitor.addInitScript(() => localStorage.setItem('cookie_consent', 'essential'));
    await expect(async () => { await visitor.goto('/catalog'); await expect(visitor.getByTestId('promo')).toContainText(`Boxing Week: 15% off orders of $100 or more`, { timeout: 2000 }); }).toPass({ timeout: 75_000 }); // the site keeps its settings for a minute
    await checkPage(visitor, 'catalogue with a promo');
    await visitor.locator('main a[href^="/product/"]').first().click();
    await visitor.getByLabel('M quantity', { exact: true }).fill('24');
    await visitor.getByRole('button', { name: 'Add Text' }).first().click();
    await visitor.locator('button[data-bm=primary]').filter({ hasText: /Add to Cart/ }).click();
    await expect(visitor.getByText(/added to cart/i).first()).toBeVisible({ timeout: 30_000 });
    await visitor.goto('/checkout');
    await visitor.getByRole('button', { name: `Use ${code}` }).click();
    await expect(visitor.getByLabel(/discount code/i)).toHaveValue(code);
    await expect(visitor.getByText('Discount', { exact: true })).toBeVisible();
    await checkPage(visitor, 'checkout with a promo');
  } finally { await visitor.context().close(); await end(); }
});
