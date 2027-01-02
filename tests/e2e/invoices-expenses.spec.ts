import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { checkPage, signInAs } from './helpers';

const sql = (q: string) => execFileSync('psql', ['-X', '-At', '-c', q, `${process.env.ZIL_PGURL!.replace(/\/[^/]*$/, '')}/${process.env.ZIL_E2E_DB}`], { encoding: 'utf8' }).trim();
const PDF = { name: 'bill.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%EOF') };

test('an invoice without an order: written, sent, read by the customer, part paid, paid and a copy made', async ({ page }) => {
  test.setTimeout(150_000);
  const stamp = `${Date.now()}`.slice(-9), email = `inv-${stamp}@example.test`;
  await signInAs(page, 'finance');
  await page.goto('/staff/invoices');
  await page.getByRole('link', { name: 'New invoice' }).click();
  const form = page.getByTestId('invoice-form');
  await form.getByLabel('Name', { exact: true }).fill('Ivy Invoice');
  await form.getByLabel('Email', { exact: true }).fill(email);
  await form.getByLabel('What it is for').fill('Booth set up');
  await form.getByLabel('How many').fill('2');
  await form.getByLabel(/^Price each/).fill('210');
  await form.getByRole('button', { name: 'Add a line' }).click();
  await form.getByLabel('What it is for').nth(1).fill('Discount for two days');
  await form.getByLabel(/^Price each/).nth(1).fill('-20');
  await expect(page.getByTestId('invoice-total')).toContainText('Total: $452.00');
  await checkPage(page, 'new invoice');
  await form.getByRole('button', { name: 'Save the draft' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Draft invoice/);
  await checkPage(page, 'draft invoice');
  const url = page.url(), id = url.split('/').pop()!;
  expect(sql(`select count(*) from zil.email_jobs where to_address = '${email}'`)).toBe('0');
  page.once('dialog', (d) => void d.accept());
  await page.getByRole('button', { name: 'Send the invoice' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Invoice ZI-\d+/);
  expect(sql(`select string_agg(template, ',') from zil.email_jobs where to_address = '${email}'`)).toBe('customer_invoice');
  await checkPage(page, 'sent invoice');

  // what the customer sees, signed out
  const token = sql(`select token from zil.invoices where id = '${id}'`);
  const guest = await page.context().browser()!.newContext({ viewport: page.viewportSize() });
  const theirs = await guest.newPage();
  await theirs.goto(`${new URL(url).origin}/invoice/${token}`);
  await expect(theirs.getByText('$452.00').first()).toBeVisible();
  await checkPage(theirs, 'customer invoice');
  expect((await guest.request.get(`${new URL(url).origin}/invoice/${token}/pdf`)).headers()['content-type']).toBe('application/pdf');
  expect((await guest.request.get(`${new URL(url).origin}/invoice/${'0'.repeat(48)}`)).status()).toBe(404);

  // a part, then the rest; the same reference counts once
  const pay = page.locator('form', { has: page.getByRole('button', { name: 'Record the payment' }) });
  const record = async (amount: string, ref: string) => { await pay.getByLabel('Amount in dollars').fill(amount); await pay.getByLabel('Reference the bank shows').fill(ref); await pay.getByLabel('The money is in the bank account').check(); await pay.getByRole('button', { name: 'Record the payment' }).click(); };
  await record('200', `INV${stamp}`);
  await expect(page.getByTestId('invoice-events')).toContainText('$200.00');
  await record('252', `INV${stamp}`);
  await expect(pay.getByRole('alert')).toBeVisible();
  await page.reload();
  await record('252', `INV${stamp}B`);
  await expect(page.getByText('Paid in full. Thank you.')).toBeVisible();
  await checkPage(page, 'paid invoice');
  expect(sql(`select count(*) from zil.email_jobs where to_address = '${email}' and template = 'customer_invoice_payment'`)).toBe('2');
  await theirs.reload();
  await expect(theirs.getByText('Paid in full. Thank you.')).toBeVisible();
  await guest.close();
  await page.getByRole('button', { name: 'Copy as a draft' }).click();
  await expect(page.getByRole('heading', { level: 1 })).toHaveText(/Draft invoice/);
  await page.goto('/staff/invoices?show=written');
  await expect(page.getByRole('link', { name: sql(`select number from zil.invoices where id = '${id}'`) })).toBeVisible();
  await checkPage(page, 'invoices without an order');
  await page.goto('/staff/invoices/owing');
  await checkPage(page, 'who owes');
});

test('sales read an invoice and cannot write one', async ({ page }) => {
  await signInAs(page, 'sales');
  await page.goto('/staff/invoices/new');
  await expect(page.getByText('Finance and Admin write invoices.')).toBeVisible();
  await page.goto('/staff/invoices');
  await expect(page.getByRole('link', { name: 'New invoice' })).toHaveCount(0);
});

test('an expense with its receipt, who paid it, the pay back, and a bill that comes back', async ({ page }) => {
  test.setTimeout(120_000);
  const stamp = `${Date.now()}`.slice(-9);
  await signInAs(page, 'finance');
  await page.goto('/staff/money');
  const form = page.getByTestId('expense-form'), today = sql('select app.today()');
  const fill = async (vendor: string) => { await form.getByLabel('Date paid').fill(today); await form.getByLabel('Amount in dollars').fill('45.20'); await form.getByLabel('Paid to').fill(vendor); };
  await fill(`Tape ${stamp}`);
  await form.getByLabel('Who paid').selectOption({ index: 1 });
  await form.getByLabel(/^Receipt/).setInputFiles({ ...PDF, buffer: Buffer.from('<html>not a bill</html>') });
  await form.getByRole('button', { name: 'Add the expense' }).click();
  await expect(form.getByRole('alert')).toHaveText('The receipt must be a PDF, PNG or JPEG file.');
  await expect(form.getByLabel('Paid to')).toHaveValue(`Tape ${stamp}`);
  expect(sql(`select count(*) from zil.expenses where vendor = 'Tape ${stamp}'`)).toBe('0');
  await form.getByLabel(/^Receipt/).setInputFiles(PDF);
  await form.getByRole('button', { name: 'Add the expense' }).click();
  const line = page.getByRole('region', { name: 'Expenses' }).getByRole('row', { name: new RegExp(`Tape ${stamp}`) });
  await expect(line).toContainText('to pay back');
  const file = await page.request.get((await line.getByRole('link', { name: 'Open' }).getAttribute('href'))!);
  expect(file.status()).toBe(200); expect(file.headers()['content-type']).toBe('application/pdf');
  await checkPage(page, 'money with expenses');

  const owed = page.locator('form', { has: page.getByRole('button', { name: /^Record .* paid back$/ }) }).first();
  await owed.getByLabel('e-Transfer reference').fill(`BACK${stamp}`);
  await owed.getByLabel('It left the bank account').check();
  await owed.getByRole('button', { name: /^Record .* paid back$/ }).click();
  await expect(line).toContainText('paid back');

  await page.getByText('Add a bill that comes back').click();
  const bill = page.locator('form', { has: page.getByRole('button', { name: 'Add the bill' }) });
  await bill.getByLabel('Paid to').fill(`Design app ${stamp}`); await bill.getByLabel('Amount in dollars').fill('20');
  await bill.getByRole('button', { name: 'Add the bill' }).click();
  const item = page.getByTestId('repeats').getByRole('listitem').filter({ hasText: `Design app ${stamp}` });
  await expect(item).toContainText('Due');
  await checkPage(page, 'money with a bill that comes back');
  await item.getByRole('button', { name: 'Add it' }).click();
  await expect(item).toContainText('Next');
  expect(sql(`select amount_cents from zil.expenses where vendor = 'Design app ${stamp}'`)).toBe('2000');
});
