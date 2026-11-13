import { expect, test } from '@playwright/test';
import { checkPage, signInAs } from './helpers';

// R2 acceptance: request a quote, staff sends it, the customer approves and pays by the link, staff see each step.
test('a quote request becomes a staff quote, which the customer approves and pays', async ({ page, request, browser }) => {
  test.setTimeout(120_000);
  const stamp = Date.now(), base = test.info().project.use.baseURL!;
  const lead = await request.post('/api/lead', { headers: { origin: base, 'sec-fetch-site': 'same-origin' },
    data: { kind: 'quote', name: `Uma Example ${stamp}`, email: `uma-${stamp}@example.test`, phone: '416 555 0142', detail: { product_type: 'hoodie', quantity: 50, method: 'embroidery' } } });
  expect(lead.ok()).toBe(true);

  await signInAs(page, 'sales');
  await page.goto('/staff/leads');
  await page.getByRole('link', { name: new RegExp(`Uma Example ${stamp}`) }).first().click();
  await page.getByRole('link', { name: 'Make a quote' }).click();
  await checkPage(page, 'new quote');
  await page.getByLabel('Item').fill('Heavy hoodie, left chest logo');
  await page.getByLabel('Print method').selectOption('embroidery');
  await page.getByLabel('Pieces').fill('50');
  await page.getByLabel('Price each ($)').fill('32');
  await page.getByLabel('Setup fee ($)').fill('90');
  await expect(page.getByText('Total before shipping and tax:')).toContainText('$1,690.00');
  await page.getByRole('button', { name: 'Save the draft' }).click();
  await expect(page).toHaveURL(/\/staff\/quotes\/[0-9a-f-]{36}$/);
  await checkPage(page, 'quote draft');
  await page.getByRole('button', { name: 'Send to the customer' }).click();
  await expect(page.getByText('Sent. The customer has the link by email.')).toBeVisible();
  const link = (await page.getByText(/^\/q\/[0-9a-f]{48}$/).textContent())!;

  // the customer, in a browser of their own
  const customer = await (await browser.newContext({ viewport: page.viewportSize() ?? undefined })).newPage();
  await customer.goto(base + link);
  await checkPage(customer, 'customer quote page');
  await customer.getByRole('button', { name: 'Approve and pay' }).click();
  await expect(customer.getByRole('alert')).toContainText('the street address');
  await customer.getByLabel('Street address').fill('100 Example St');
  await customer.getByLabel('City').fill('Toronto');
  await customer.getByLabel('Postal code').fill('M5V 2T6');
  await expect(customer.getByText('Total to pay')).toBeVisible();
  await customer.getByRole('button', { name: 'Approve and pay' }).click();
  await expect(customer).toHaveURL(/\/checkout\/test-pay/);
  await customer.getByRole('button', { name: /pay/i }).first().click();
  await expect(customer).toHaveURL(/\/order\/[0-9a-f]{48}/);
  await customer.goto(base + link);
  await expect(customer.getByText('You approved and paid this quote.')).toBeVisible();

  // staff see it without a reload
  await expect(page.getByText('(paid)')).toBeVisible({ timeout: 10_000 });
  await page.goto('/staff/quotes?status=approved');
  await checkPage(page, 'quotes list');
});
