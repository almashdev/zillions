import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { alertOf, checkPage, signInAs } from './helpers';

const sql = (q: string) => execFileSync('psql', ['-X', '-At', '-c', q, `${process.env.ZIL_PGURL!.replace(/\/[^/]*$/, '')}/${process.env.ZIL_E2E_DB}`], { encoding: 'utf8' }).trim();
const cents = (t: string | null) => Math.round(Number((t ?? '').replace(/[^0-9.]/g, '')) * 100);

// REQ-112: a quote changes while the customer has it, a price changes after the payment, and the customer sees what is still
// to pay on the account's first page, on the order and on the quote.
test('a changed quote, a later charge, Still to pay, money that comes back, and a quote asked for again', async ({ page, request, browser }) => {
  test.setTimeout(180_000);
  const stamp = Date.now(), base = test.info().project.use.baseURL!, email = `ona-${stamp}@example.test`, origin = { origin: base, 'sec-fetch-site': 'same-origin' };
  const mails = (code: string) => Number(sql(`select count(*) from zil.email_jobs where to_address = '${email}' and template = '${code}'`));
  expect((await request.post('/api/lead', { headers: { ...origin, 'x-real-ip': `198.18.6.${stamp % 250}` }, data: { kind: 'quote', name: `Ona Example ${stamp}`, email, phone: `416 555 0${100 + (stamp % 99)}`, detail: { product_type: 'hoodie', quantity: 50, method: 'embroidery' } } })).ok()).toBe(true);
  await signInAs(page, 'sales');
  await page.goto('/staff/leads');
  await page.getByRole('link', { name: new RegExp(`Ona Example ${stamp}`) }).first().click();
  await page.getByRole('link', { name: 'Make a quote' }).click();
  await page.getByLabel('Item').fill('Heavy hoodie, left chest logo');
  await page.getByLabel('Pieces').fill('50');
  await page.getByLabel('Price each ($)').fill('30');
  await page.getByRole('button', { name: 'Save the draft' }).click();
  await page.getByRole('button', { name: 'Send to the customer' }).click();
  await expect(page.getByText('Sent. The customer has the link by email.')).toBeVisible();
  const link = (await page.getByText(/^\/q\/[0-9a-f]{48}$/).textContent())!, quotePage = page.url();

  const customer = await (await browser.newContext({ viewport: page.viewportSize() ?? undefined })).newPage();
  await customer.goto(base + link);
  await customer.getByLabel('Street address').fill('100 Example St');
  await customer.getByLabel('City').fill('Toronto');
  await customer.getByLabel('Postal code').fill('M5V 2T6');
  await expect(customer.getByText('Total to pay')).toBeVisible();

  // a quiet change while the customer has the old price on screen: no email, and the old price is refused with one button to go on
  await page.getByLabel('Price each ($)').fill('32');
  await page.getByLabel('Tell the customer by email').selectOption('off');
  // shot:staff-quote-change
  await page.getByRole('button', { name: 'Save the change' }).click();
  await expect(page.getByText('The customer was not emailed about the last change.')).toBeVisible();
  await checkPage(page, 'changed quote');
  // shot:staff-quote-untold
  expect(mails('customer_quote_changed')).toBe(0);
  await customer.getByRole('button', { name: 'Approve and pay' }).click();
  await expect(alertOf(customer)).toContainText('We changed this quote while you had it open');
  // shot:customer-quote-changed
  await customer.getByRole('button', { name: 'Show the quote as it is now' }).click();
  await expect(customer.getByText('$1,600.00').first()).toBeVisible();
  await expect(customer.getByLabel('City')).toHaveValue('Toronto');
  await page.getByRole('button', { name: 'Send the email again' }).click();
  await expect(page.getByText('The customer was not emailed about the last change.')).toHaveCount(0);
  await expect.poll(() => mails('customer_quote_changed')).toBe(1);
  await customer.getByRole('button', { name: 'Approve and pay' }).click();
  await expect(customer).toHaveURL(/\/checkout\/test-pay/);
  const orderToken = sql(`select o.token from zil.orders o join zil.customers c on c.id = o.customer_id where c.email = '${email}'`);

  // approved and not paid: it is on the account's first page, and staff still change the quote
  await customer.request.post(`${base}/api/account/signin`, { headers: { ...origin, 'x-real-ip': `198.18.7.${stamp % 250}` }, data: { email, next: '/account/orders' } });
  let signIn = '';
  await expect.poll(() => (signIn = sql(`select substring(html from '/account/verify[?]t=[A-Za-z0-9_-]+') from app.notification_outbox where to_address = '${email}' and html like '%/account/verify%' order by created_at desc limit 1`)), { timeout: 20_000 }).toContain('/account/verify');
  await customer.goto(base + signIn);
  const confirm = customer.getByRole('button', { name: /sign in/i });
  if (await confirm.count()) await confirm.first().click();
  await expect(customer).toHaveURL(/\/account\/orders/);
  await expect(customer.getByTestId('owed').getByRole('link', { name: /^Pay \$/ })).toBeVisible();
  await checkPage(customer, 'account with an open amount');
  // shot:account-still-to-pay-new
  await page.goto(quotePage);
  await page.getByLabel('Setup fee ($)').fill('100');
  // shot:staff-quote-approved
  await page.getByRole('button', { name: 'Save and change the order' }).click();
  await expect.poll(() => mails('customer_order_price_changed')).toBe(1);
  await customer.goto(`${base}/order/${orderToken}`);
  await customer.getByRole('link', { name: 'Finish the payment' }).click();
  await expect(customer).toHaveURL(/\/checkout\/test-pay/);
  await customer.getByRole('button', { name: /pay/i }).first().click();
  await expect(customer).toHaveURL(/\/order\/[0-9a-f]{48}/);

  // a charge after the payment: a balance with its own Pay button
  await page.goto(quotePage);
  await page.getByRole('link', { name: 'Change the price on its order' }).click();
  const price = page.getByTestId('change-price');
  await price.getByLabel('Amount before tax ($)').fill('60');
  await price.getByLabel('What it is for (the customer reads it)').fill('Back print added on 24 pieces');
  await price.getByRole('button', { name: 'Change the price' }).click();
  await expect(page.getByTestId('order-charges')).toContainText('Back print added on 24 pieces');
  await checkPage(page, 'order with a later charge');
  // shot:staff-order-price
  await expect.poll(() => mails('customer_order_price_changed')).toBe(2);
  await customer.goto(`${base}/account/orders`);
  await expect(customer.getByTestId('owed')).toContainText('The price changed after you paid.');
  await expect(customer.getByTestId('owed').getByRole('link', { name: 'Pay $67.80' })).toBeVisible();   // what is left, not the full price
  // shot:account-still-to-pay
  await customer.goto(base + link);
  await expect(customer.getByText('The price changed since.')).toContainText('$67.80');
  await customer.goto(`${base}/order/${orderToken}`);
  await expect(customer.getByTestId('balance')).toContainText('$67.80');
  await checkPage(customer, 'order with a balance');
  // shot:customer-order-balance
  await customer.getByRole('link', { name: 'Finish the payment' }).click();
  await expect(customer).toHaveURL(/\/checkout\/test-pay/);
  const payPage = customer.url();
  await customer.getByRole('button', { name: /pay/i }).first().click();
  await expect(customer).toHaveURL(/\/order\/[0-9a-f]{48}/);
  await expect(customer.getByTestId('balance')).toHaveCount(0);
  await customer.goto(payPage);   // the old tab: the page that shows it is paid, not an error
  await expect(customer).toHaveURL(/\/order\/[0-9a-f]{48}/);
  await customer.goto(`${base}/account/orders`);
  await expect(customer.getByTestId('owed')).toHaveCount(0);

  // money off after the payment: it waits as one To do, nothing is refunded
  await page.reload();
  await price.getByLabel('What changes').selectOption('less');
  await price.getByLabel('Amount before tax ($)').fill('20');
  await price.getByLabel('What it is for (the customer reads it)').fill('Two pieces were late');
  await price.getByRole('button', { name: 'Change the price' }).click();
  await expect(page.getByText('goes back to the customer: it waits as a To do for Finance.')).toBeVisible();
  // shot:staff-order-credit
  await customer.goto(`${base}/order/${orderToken}`);
  await expect(customer.getByTestId('credit')).toContainText('$22.60');
  // shot:customer-order-credit
  expect(cents(sql(`select title from app.todo where source like 'price_refund:%' and title like '%' || (select number from zil.orders where token = '${orderToken}') || '%' and done_at is null`).match(/\$[\d.,]+/)?.[0] ?? '')).toBe(2260);
  expect(sql(`select refunded_cents from zil.orders where token = '${orderToken}'`)).toBe('0');

  // a second quote, withdrawn: the page says so and asks again in one tap
  await page.goto(`/staff/quotes/new?customer=${sql(`select customer_id from zil.orders where token = '${orderToken}'`)}`);
  await page.getByLabel('Item').fill('Tote bag, one colour');
  await page.getByLabel('Pieces').fill('40');
  await page.getByLabel('Price each ($)').fill('9');
  await page.getByRole('button', { name: 'Save the draft' }).click();
  await page.getByRole('button', { name: 'Send to the customer' }).click();
  const second = (await page.getByText(/^\/q\/[0-9a-f]{48}$/).textContent())!;
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Withdraw the quote' }).click();
  await expect(page.getByRole('button', { name: 'Send it again' })).toBeVisible();
  await customer.goto(base + second);
  await expect(customer.getByText('We withdrew this quote.')).toBeVisible();
  await checkPage(customer, 'withdrawn quote');
  // shot:customer-quote-withdrawn
  await customer.getByRole('button', { name: 'Ask for this quote again' }).click();
  await expect(customer.getByText('We look at your quote and email it to you again')).toBeVisible();
  await page.reload();
  await expect(page.getByText('The customer asks for this quote again.')).toBeVisible();
  // shot:staff-quote-asked-again
  await page.getByRole('button', { name: 'Send it again' }).click();
  await expect(page.getByText('Sent. The customer can approve it again.')).toBeVisible();
  await customer.reload();
  await expect(customer.getByRole('button', { name: 'Approve and pay' })).toBeVisible();
});

// A refund that no lower price asked for is a gift: the form says so, and not while a refund waits.
test('the refund form warns when no refund waits', async ({ page }) => {
  const n = `Z-GIFT-${Date.now()}`, id = sql(`with c as (select app.customer_upsert('${n.toLowerCase()}@example.test', 'Gia Example', null) id)
    insert into zil.orders (number, token, tenant_id, customer_id, customer_name, shipping_address, province, subtotal_cents, shipping_cents, tax_cents, total_cents)
    select '${n}', encode(public.gen_random_bytes(24), 'hex'), (select id from zil.tenants where is_zillions), c.id, 'Gia Example', '{"line1": "100 Example St", "city": "Toronto", "province": "ON", "postal_code": "M5V 2T6"}', 'ON', 10000, 0, 1300, 11300 from c returning id`).split('\n')[0];
  await signInAs(page, 'admin');
  await page.goto(`/staff/orders/${id}`);
  const paid = page.getByTestId('record-payment'), refund = page.getByTestId('record-refund'), warning = page.getByTestId('refund-warning');
  await paid.getByLabel(/^Amount received/).fill('113');
  await paid.getByLabel(/reference/i).fill(`CA${n}`);
  await paid.getByRole('checkbox', { name: /^I accepted it/ }).check();
  await paid.getByRole('button', { name: 'Record an e-Transfer' }).click();
  await expect(refund).toBeVisible();
  await expect(warning).toContainText('the customer does not owe it again');
  await checkPage(page, 'order with a refund form');
  // shot:staff-refund-warning
  const price = page.getByTestId('change-price');
  await price.getByLabel('What changes').selectOption('less');
  await price.getByLabel('Amount before tax ($)').fill('20');
  await price.getByLabel('What it is for (the customer reads it)').fill('One piece short');
  await price.getByRole('button', { name: 'Change the price' }).click();
  await expect(page.getByText('goes back to the customer: it waits as a To do for Finance.')).toBeVisible();
  await expect(warning).toHaveCount(0);
  await expect(refund).toBeVisible();
});
