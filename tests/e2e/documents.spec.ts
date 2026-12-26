import { execFileSync } from 'node:child_process';
import { samplePdf } from '@almash/kit/sign-docs/sample';
import { expect, test, type Page } from '@playwright/test';
import { checkPage, fitsPhone, signInAs } from './helpers';

// Documents to sign (0166) at 375 and 1440 with axe: Sales sends a PDF to a customer and to somebody else, one types and one
// draws a signature, everyone gets the signed PDF, and Finance cannot see it.
const sql = (q: string) => execFileSync('psql', ['-X', '-At', '-c', q, `${process.env.ZIL_PGURL!.replace(/\/[^/]*$/, '')}/${process.env.ZIL_E2E_DB}`], { encoding: 'utf8' }).trim();
/** Its private link, from the email that waits to be sent. */
const link = (to: string) => /\/document\/[0-9a-f]{64}/.exec(sql(`select html from app.notification_outbox where to_address = '${to}' and template = 'document_to_sign' order by created_at desc limit 1`))![0];
const fine = async (page: Page, what: string) => { await checkPage(page, what); await fitsPhone(page, what); };
test('a PDF is sent, signed by two people and downloaded', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const w = page.viewportSize()!.width, tag = `doc${w}${Date.now().toString(36)}`, one = `${tag}-one@example.test`, two = `${tag}-two@example.test`, title = `Wholesale terms ${tag}`;
  sql(`insert into zil.customers (email, name) values ('${one}', 'Cleo Customer')`);
  await signInAs(page, 'sales');
  await page.goto('/staff/documents');
  await page.getByLabel(/^PDF, up to/).setInputFiles({ name: 'terms.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await samplePdf()) });
  await page.getByLabel(/^Title/).fill(title);
  await page.getByLabel(/^Find a customer/).fill(one);
  await page.getByTestId('people').getByRole('button').first().click();
  await expect(page.getByLabel('Email').first()).toHaveValue(one);
  await page.getByRole('button', { name: 'Add another signer' }).click();
  await page.getByLabel('Full name').nth(1).fill('Gail Guest');
  await page.getByLabel('Email').nth(1).fill(two);
  await fine(page, 'a new document to sign');
  await page.getByRole('button', { name: 'Upload and find the places' }).click();
  await expect(page.getByText(/^Found \d+ places/)).toBeVisible();
  await expect(page.locator('[data-page] canvas').nth(1)).toBeVisible();
  await page.getByRole('button', { name: 'Add signature' }).click();
  await page.getByLabel(/What we must do once it is signed/).fill('File it');
  await fine(page, 'the places of a document');
  await page.getByRole('button', { name: 'Send to be signed' }).click();
  await expect(page.getByTestId('doc-next')).toContainText('Waiting for signatures');
  const l1 = link(one), l2 = link(two);

  const ctx = await browser.newContext({ viewport: page.viewportSize()! }), first = await ctx.newPage();
  expect((await first.goto(l1))?.headers()['content-security-policy'], 'a scan packed as JPEG 2000 draws').toContain("'wasm-unsafe-eval'");
  await expect(first.getByRole('heading', { level: 1 })).toHaveText(title);
  await expect(first.locator('[data-page] canvas').nth(1)).toBeVisible();
  for (const f of await first.locator('#sg-fill ~ label input:not([type=checkbox])').all()) if (!(await f.inputValue())) await f.fill('12 Sample Street');
  await first.getByLabel(/^Your full name/).fill('Cleo Customer');
  await first.getByRole('checkbox').last().check();
  await fine(first, 'the page of a signer');
  await first.getByRole('button', { name: 'Sign and finish' }).click();
  await expect(first.getByTestId('sign-done')).toBeVisible();

  const second = await ctx.newPage();
  await second.goto(l2);
  await expect(second.locator('[data-page] canvas').nth(1)).toBeVisible();
  await second.getByLabel(/^Your full name/).fill('Gail Guest');
  await second.getByRole('button', { name: 'Draw my signature' }).click();
  const pad = second.getByTestId('sign-pad');
  await pad.scrollIntoViewIfNeeded();
  const b = (await pad.boundingBox())!;
  await second.mouse.move(b.x + 30, b.y + 40);
  await second.mouse.down();
  for (let i = 1; i < 12; i++) await second.mouse.move(b.x + 30 + i * 18, b.y + 40 + (i % 2) * 40);
  await second.mouse.up();
  await second.getByRole('checkbox').last().check();
  await second.getByRole('button', { name: 'Sign and finish' }).click();
  await expect(second.getByText('You signed this')).toBeVisible();
  await expect(async () => { await second.reload(); await expect(second.getByRole('link', { name: 'Download the signed PDF' })).toBeVisible({ timeout: 2000 }); }).toPass({ timeout: 30_000 });
  const pdf = await second.request.get(`/api${l2}`);
  expect(pdf.headers()['content-type']).toBe('application/pdf');
  expect((await pdf.body()).subarray(0, 5).toString()).toBe('%PDF-');

  await page.reload();
  await expect(page.getByRole('link', { name: 'Download the signed PDF' })).toBeVisible();
  await fine(page, 'a signed document');
  expect(sql(`select role from app.todo where source = 'sign_doc:${page.url().split('/').pop()!}' and title like '%File it'`)).toBe('sales');
  await page.goto('/staff/documents');
  await expect(page.getByRole('link', { name: title })).toBeVisible();
  await fine(page, 'the list of documents');

  await second.goto(`/document/${'0'.repeat(64)}`);
  await expect(second.getByRole('heading', { level: 1 })).toHaveText('This link does not work');
  await fine(second, 'a link that does not work');
  expect((await second.request.get(`/document/${'0'.repeat(43)}`)).status()).toBe(404);
  await ctx.close();
  const other = await browser.newContext({ viewport: page.viewportSize()! }), fin = await other.newPage();
  await signInAs(fin, 'finance');
  await fin.goto('/staff/documents');
  await expect(fin.getByRole('heading', { level: 1, name: 'Documents to sign' })).toBeVisible();
  await expect(fin.getByText(title)).toHaveCount(0);
  await other.close();
});
