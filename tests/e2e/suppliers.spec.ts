import { expect, test } from '@playwright/test';
import { checkPage, fitsPhone, signInAs } from './helpers';

// Supplier prices (0171) at 375 and 1440 with axe: Production asks two suppliers, one answers by email and one by phone, each price is
// confirmed, and the lowest is marked. Sales has no such page.
test('two suppliers stand side by side and the lowest confirmed price is marked', async ({ page }) => {
  test.setTimeout(120_000);
  const tag = `${page.viewportSize()!.width}${Date.now().toString(36)}`, title = `Black hoodies ${tag}`;
  await signInAs(page, 'production');
  await page.goto('/staff/supplier-prices');
  await page.getByTestId('item-add').click();
  await page.getByLabel('The product').fill(title);
  await page.getByLabel('How many we want').fill('100');
  await page.getByRole('button', { name: 'Add it' }).click();
  const item = page.getByRole('region', { name: title });
  await expect(item.getByText('No quote yet.')).toBeVisible();

  const quote = async (name: string, fill: () => Promise<void>) => {
    await item.getByTestId('quote-add').click();
    const form = item.getByTestId('quote-form');
    await form.locator('select').first().selectOption({ label: 'A new supplier' });
    await form.getByLabel('Their name').fill(name);
    await form.getByLabel('Kind of supplier').selectOption('blanks');
    await fill();
    await checkPage(page, 'a quote to add'); await fitsPhone(page, 'a quote to add');
    await form.getByRole('button', { name: 'Save the quote' }).click();
    await item.getByRole('button', { name: `Confirm the price of ${name}` }).click();
    await item.getByRole('button', { name: 'The price is right' }).click();
    await expect(item.getByRole('button', { name: `Confirm the price of ${name}` })).toHaveCount(0);
  };
  const form = item.getByTestId('quote-form');
  await quote(`North Blanks ${tag}`, async () => {
    await form.getByLabel('Or paste their email or chat').fill('Hello, our price is CAD 11.50 each DDP, MOQ 50 pcs, lead time 5 days.');
    await form.getByRole('button', { name: 'Fill in the form from it' }).click();
    await expect(form.getByLabel('Price for one, before tax')).toHaveValue('11.5');
    await expect(form.getByLabel('Smallest order')).toHaveValue('50');
  });
  await quote(`South Blanks ${tag}`, async () => {
    await form.getByLabel('Price for one, before tax').fill('12.25');
    await form.getByLabel('Currency').selectOption('CAD');
    await form.getByLabel('What the price includes').selectOption('ddp');
  });
  await expect(item.locator('[data-best]')).toHaveCount(1);
  await expect(item.locator('[data-best]')).toContainText(`North Blanks ${tag}`);
  await checkPage(page, 'supplier prices'); await fitsPhone(page, 'supplier prices');
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/prices-${page.viewportSize()!.width}.png`, fullPage: true });

  await signInAs(page, 'sales');
  await page.goto('/staff/supplier-prices');
  await expect(page.getByRole('heading', { level: 1 })).not.toHaveText('Supplier prices');
  await expect(page.getByTestId('supplier-quotes')).toHaveCount(0);
  expect((await page.request.post('/api/staff/supplier-quotes', { headers: { origin: new URL(page.url()).origin, 'sec-fetch-site': 'same-origin' }, data: { what: 'item', title: 'Not mine', work: false } })).status()).toBe(422);
});
