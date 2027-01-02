import { execFileSync } from 'node:child_process';
import { samplePdf } from '@almash/kit/sign-docs/sample';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { checkPage, fitsPhone, signInAs } from './helpers';

// Agreements, fees, documents, print shops to write to and calls by appointment (0245 to 0248), at 375 and 1440 with axe.
const sql = (q: string) => execFileSync('psql', ['-X', '-q', '-At', '-c', q, `${process.env.ZIL_PGURL!.replace(/\/[^/]*$/, '')}/${process.env.ZIL_E2E_DB}`], { encoding: 'utf8' }).trim();
const fine = async (page: Page, what: string) => {
  await checkPage(page, what); await fitsPhone(page, what);
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${what.replace(/[^a-z0-9]+/gi, '-')}-${page.viewportSize()!.width}.png`, fullPage: true });
};
const ago = (k: string, to: string) => sql(`select count(*) from zil.email_jobs where template = '${k}' and to_address = '${to}'`);
/** A person with an account, in a browser of their own, through the link of the sign-in email. */
async function customer(browser: Browser, page: Page, email: string, next: string, ip: string): Promise<Page> {
  const base = test.info().project.use.baseURL!, mine = await (await browser.newContext({ viewport: page.viewportSize() ?? undefined })).newPage();
  expect((await mine.request.post(`${base}/api/account/signin`, { headers: { origin: base, 'sec-fetch-site': 'same-origin', 'x-real-ip': ip }, data: { email, next } })).ok()).toBe(true);
  await mine.goto(base + sql(`select substring(html from '/account/verify[?]t=[A-Za-z0-9_-]+') from app.notification_outbox where to_address = '${email}' and html like '%/account/verify%' order by created_at desc limit 1`));
  await expect(mine).toHaveURL(new RegExp(`${next}$`));
  return mine;
}
const answer = (page: Page) => page.once('dialog', (d) => void d.accept());
const makeShop = (tag: string, email: string, status: string) => sql(`with s as (insert into zil.print_shops (slug, name, contact_name, email, status, capabilities, address, province) values ('${tag}', 'Press ${tag}', 'Olive Owner', '${email}', '${status}', '{screen_print}', '{"line1":"2 Ink Rd","city":"Hamilton","province":"ON","postal_code":"L8P 1A1"}', 'ON') returning id),
  m as (insert into zil.print_shop_members (shop_id, email, role) select id, '${email}', 'owner' from s), r as (insert into zil.print_shop_rates (shop_id, method, unit_cents) select id, 'screen_print', 350 from s) select id from s`);

test('the agreement gets a new version, an active shop signs it, a higher fee is told ahead, and a document goes back and forth', async ({ page, browser }) => {
  test.setTimeout(240_000);
  const stamp = Date.now(), tag = `t${stamp.toString(36)}`, email = `${tag}@example.test`, ip = `198.51.101.${stamp % 250}`, id = makeShop(tag, email, 'approved');
  const shop = await customer(browser, page, email, '/shop', ip), sign = async () => {
    await shop.getByRole('button', { name: 'Read and sign' }).click();
    await expect(shop).toHaveURL(/\/shop\/agreement\/[A-Za-z0-9_-]+$/);
    await shop.getByLabel(/Type your full name/).fill('Olive Owner'); await shop.getByRole('checkbox').check();
    await shop.getByRole('button', { name: 'Sign the agreement' }).click();
    await expect(shop.getByText(/Signed\. Thank you/)).toBeVisible();
  };
  await shop.goto('/shop/agreement'); await sign();

  await signInAs(page, 'admin');
  await page.goto('/admin/agreements');
  await fine(page, 'agreements and fees');
  await page.getByTestId('agreements').getByRole('link', { name: /partner agreement/i }).click();
  await expect(page.getByTestId('agreement-draft')).toBeVisible();
  // a field taken out: it says so at once, the draft can wait, and it cannot be published
  const box = page.getByRole('textbox', { name: 'Text' }), was = await box.inputValue(), field = /\{\{\s*[a-z_]+\s*\}\}/.exec(was)![0];
  await box.fill(was.replaceAll(field, 'nobody'));
  await expect(page.getByRole('status').filter({ hasText: 'Missing' })).toContainText(field.replace(/\s/g, ''));
  await page.getByLabel(/^What changed/).fill(`Clearer words about reprints ${tag}.`);
  await page.getByRole('button', { name: 'Save the draft' }).click();
  await expect(page.getByTestId('agreement-preview')).toContainText('Before you publish, put back');
  await expect(page.getByRole('button', { name: /^Publish version/ })).toHaveCount(0);
  await fine(page, 'an agreement with a field missing');
  await box.fill(`${was}\n\nWe answer a question about a job within one business day ${tag}.`);
  await page.getByRole('button', { name: 'Save the draft' }).click();
  await expect(page.getByTestId('agreement-preview')).toContainText(`within one business day ${tag}`);
  await expect(page.getByTestId('agreement-preview')).toContainText(`Press ${tag}`);   // the shops it asks are named before it goes
  await fine(page, 'an agreement ready to publish');
  answer(page); await page.getByRole('button', { name: /^Publish version/ }).click();
  await expect(page.getByText('Not signed yet')).toBeVisible();
  expect(ago('shop_agreement_new', email)).toBe('1');

  await shop.goto('/shop');
  await expect(shop.getByTestId('shop-notice')).toContainText('A new partner agreement is ready');
  await fine(shop, 'shop home with a new agreement');
  await shop.getByTestId('shop-notice').getByRole('link').click();
  await expect(shop.getByTestId('agreement')).toContainText(`Clearer words about reprints ${tag}.`);
  await expect(shop.getByTestId('agreement')).toContainText('your jobs go on');
  await fine(shop, 'a new version to sign');
  await sign();
  await shop.goto('/shop');
  await expect(shop.getByTestId('shop-notice')).toHaveCount(0);

  // a longer wait before a payout: refused when it starts too soon, then planned and told
  await page.goto('/admin/agreements');
  const days = page.locator('form').filter({ hasText: 'Days from shipped to paid' }), today = await days.getByLabel('Starts on').getAttribute('min');
  await days.getByLabel('New days').fill('12'); await days.getByLabel('Starts on').fill(today!);
  answer(page); await days.getByRole('button', { name: 'Plan the days' }).click();
  await expect(days.getByText(/notice|ahead|at least/i)).toBeVisible();
  await expect(days.getByLabel('New days')).toHaveValue('12');   // what was typed stays
  await days.getByLabel('Starts on').fill(sql(`select to_char(app.today() + 30, 'YYYY-MM-DD')`));
  answer(page); await days.getByRole('button', { name: 'Plan the days' }).click();
  await expect(page.getByTestId('fee-changes')).toContainText('Days to a payout');
  await fine(page, 'a fee planned');
  await shop.goto('/shop/agreement');
  await expect(shop.getByTestId('fee-changes')).toContainText('12 days after a job ships');
  await fine(shop, 'what changes for a shop');
  answer(page); await page.getByTestId('fee-changes').getByRole('button', { name: 'Call it off' }).first().click();
  await expect(page.getByTestId('fee-changes')).toContainText('Called off');

  // documents: asked for, sent, sent back with a reason, sent again, approved
  await page.goto(`/staff/print-shops/${id}`);
  await page.locator('summary', { hasText: 'Ask for a document' }).click();
  await page.getByLabel('What to look for (they read it, optional)').fill('The page with the dates.');
  await page.getByRole('button', { name: 'Ask by email' }).click();
  await expect(page.getByTestId('shop-documents')).toContainText('Asked for');
  await shop.goto('/shop/documents');
  await expect(shop.getByTestId('shop-documents')).toContainText('The page with the dates.');
  await fine(shop, 'documents of a shop');
  const asked = shop.getByTestId('shop-documents').locator('li').first(), end = sql(`select to_char(app.today() + 200, 'YYYY-MM-DD')`);
  await asked.locator('input[type=file]').setInputFiles({ name: 'insurance.pdf', mimeType: 'application/pdf', buffer: Buffer.from('this is no PDF') });
  await asked.getByLabel(/^Ends on/).fill(end);
  await asked.getByRole('button', { name: 'Send it' }).click();
  await expect(asked.getByText('Send a PDF, PNG or JPEG file.')).toBeVisible();   // what it is comes from its bytes, not its name
  await expect(asked.getByLabel(/^Ends on/)).toHaveValue(end);
  const pdf = { name: 'insurance.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await samplePdf()) };
  const send = async () => { await asked.locator('input[type=file]').setInputFiles(pdf); await asked.getByLabel(/^Ends on/).fill(end); await asked.getByRole('button', { name: 'Send it' }).click(); await expect(asked).toContainText('We are checking it'); };
  await send();
  const todo = sql(`select url from app.todo where source like 'shop_document:%' and done_at is null and url like '%${id}%'`);
  await page.goto(todo);
  const paper = page.getByTestId('shop-documents').locator('li').first();
  await expect(paper).toContainText('To check');
  await fine(page, 'a document to check');
  const file = (await paper.getByRole('link', { name: 'Open the file' }).getAttribute('href'))!;
  expect((await page.request.get(file)).headers()['content-type']).toContain('application/pdf');
  await paper.getByLabel('What is wrong (the shop reads it)').fill('The page with the dates is missing.');
  await paper.getByRole('button', { name: 'Send it back' }).click();
  await expect(paper).toContainText('Sent back');
  await shop.goto('/shop/documents');
  await expect(asked).toContainText('The page with the dates is missing.');
  await fine(shop, 'a document sent back');
  await send();
  await page.reload();
  await page.getByTestId('shop-documents').getByRole('button', { name: 'Approve' }).click();
  await expect(page.getByTestId('shop-documents')).toContainText('Approved');
  expect(ago('shop_document_approved', email)).toBe('1');
  // another person's account, and a role without the right, never get the file
  await signInAs(page, 'sales');
  await page.goto(`/staff/print-shops/${id}`);
  await expect(page.getByRole('heading', { name: `Press ${tag}`, exact: true })).toBeVisible();
  await expect(page.getByTestId('shop-documents')).toHaveCount(0);
  expect((await page.request.get(file)).status()).toBe(404);
  sql(`insert into zil.customers (email, name) values ('${tag}-other@example.test', 'Nora Nobody')`);
  const other = await customer(browser, page, `${tag}-other@example.test`, '/account/orders', ip);
  expect((await other.request.get(`${test.info().project.use.baseURL}/shop/documents/file/${file.split('/').pop()}`)).status()).toBe(404);
  await page.goto('/admin/agreements');
  await expect(page.getByTestId('agreements')).toHaveCount(0);
});

test('Sales writes to one print shop after reading the email, and a stop ends it', async ({ page }) => {
  test.setTimeout(120_000);
  const tag = `p${Date.now().toString(36)}`, email = `${tag}@example.test`;
  await signInAs(page, 'sales');
  await page.goto('/staff/prospects');
  await fine(page, 'print shops to write to');
  await page.getByLabel('Print shop', { exact: true }).fill(`Ink ${tag}`);
  await page.getByLabel('City').fill('Hamilton');
  await page.getByLabel('Email the shop publishes').fill(email);
  await page.getByLabel('Web page where it is published').fill(`https://${tag}.example.test/contact`);
  await page.getByLabel('Why our email is about their work').fill('They screen print shirts for teams.');
  await page.getByLabel('Screen printing').check();
  await page.getByLabel(/^I saw the address on that page/).check();
  await page.getByRole('button', { name: 'Add to the list' }).click();
  await page.getByTestId('prospects').getByRole('link', { name: `Ink ${tag}` }).click();
  await expect(page.getByTestId('prospect-write')).toBeVisible();
  // without a full mailing address no such email may leave: the page says so
  if (await page.getByRole('button', { name: 'See how it reads' }).count() === 0) {
    await expect(page.getByTestId('prospect-write')).toContainText('address');
    await fine(page, 'no mailing address yet');
  }
  sql(`update zil.settings set value = value || '{"footer_address":"Zillions, 1 Example St, Toronto, ON M5V 1A1, Canada"}' where key = 'email'`);
  await page.reload();
  await page.getByRole('button', { name: 'See how it reads' }).click();
  await expect(page.getByTestId('prospect-preview')).toContainText(`Ink ${tag}`);
  await expect(page.getByTestId('prospect-preview')).not.toContainText('{');   // no name left open
  expect(ago('shop_recruit', email)).toBe('0');   // reading it sends nothing
  await fine(page, 'the email before it goes');
  answer(page); await page.getByRole('button', { name: 'Send this email' }).click();
  await expect(page.getByRole('heading', { name: 'Sent', exact: true })).toBeVisible();
  expect(ago('shop_recruit', email)).toBe('1');
  await expect(page.getByRole('button', { name: 'Send this email' })).toHaveCount(0);   // a second one has to wait
  await fine(page, 'a print shop we wrote to');
  await page.getByLabel(/^They asked us to stop/).check();
  await page.getByRole('button', { name: 'Close it' }).click();
  await expect(page.getByTestId('prospect-write')).toContainText('asked');
  await page.waitForLoadState('networkidle');
  await signInAs(page, 'finance');
  await page.goto('/staff/prospects');
  await expect(page.getByText('This page is for Sales and Admin.')).toBeVisible();
});

test('a lead picks a time for a call, moves it and cancels it, and nobody else gets that time', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const tag = `c${Date.now().toString(36)}`, mail = (n: string) => `${tag}-${n}@example.test`;
  const lead = (n: string) => sql(`insert into app.lead (kind, name, email, phone) values ('quote', 'Lee ${n} ${tag}', '${mail(n)}', '+1 555 0100') returning id`), one = lead('one'), two = lead('two');
  sql('delete from zil.calendar_feeds where token is not null');   // the other width made one for the same person
  await signInAs(page, 'sales');
  await page.goto('/staff/meetings');
  await fine(page, 'calls and calendar, empty');
  for (let d = 1; d <= 7; d++) { const day = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'][d - 1]!; await page.getByLabel(`${day} from`).fill('14:00'); await page.getByLabel(`${day} to`).fill(d === 1 ? '13:00' : '16:00'); }
  await page.getByRole('button', { name: 'Save your hours' }).click();
  await expect(page.getByText('the end comes after the start')).toBeVisible();
  await expect(page.getByLabel('Monday to')).toHaveValue('13:00');   // what was typed stays
  await page.getByLabel('Monday to').fill('16:00');
  await page.getByRole('button', { name: 'Save your hours' }).click();
  await expect(page.getByText(/times are available now/)).toBeVisible();
  const invite = async (id: string, to: string) => {
    await page.goto(`/staff/leads/${id}`);
    await page.getByRole('button', { name: 'Email a link to pick a time' }).click();
    await expect(page.getByTestId('meeting-card')).toContainText('have not picked a time yet');
    return `/meet/${sql(`select vars ->> 'token' from zil.email_jobs where template = 'meeting_invite' and to_address = '${to}'`)}`;
  };
  const a = await invite(one, mail('one')), b = await invite(two, mail('two'));
  await fine(page, 'a lead with a call link');
  // the visitor is in another time zone: both times stand on each button
  const base = test.info().project.use.baseURL!, ctx = await browser.newContext({ viewport: page.viewportSize() ?? undefined, timezoneId: 'America/Phoenix', baseURL: base }), v = await ctx.newPage(), w = await ctx.newPage();
  await v.goto(a); await w.goto(b);
  await expect(v.getByTestId('meet-slots')).toContainText('Toronto');
  const slot = (p: Page, i: number) => p.getByTestId('meet-slots').getByRole('button').nth(i), first = await slot(v, 0).textContent();
  await fine(v, 'pick a time');
  await slot(v, 0).click(); await slot(w, 0).click();
  await v.getByLabel('Your phone number').fill('12'); await v.getByRole('button', { name: 'Book the call' }).click();
  await expect(v.getByText(/phone number/i).first()).toBeVisible();
  await slot(v, 0).click();
  await v.getByLabel('Your phone number').fill('+1 555 0100'); await fine(v, 'a time picked');
  await v.getByRole('button', { name: 'Book the call' }).click();
  await expect(v.getByTestId('meet-booked')).toBeVisible();
  await fine(v, 'a call booked');
  // the other person had the same time open: it is gone for them
  await w.getByRole('button', { name: 'Book the call' }).click();
  await expect(w.getByRole('status')).toContainText(/taken|available|another/i);
  await expect(w.getByTestId('meet-booked')).toHaveCount(0);
  await expect(slot(w, 0)).not.toHaveText(first!);
  await v.getByRole('button', { name: 'Pick another time' }).click();
  await slot(v, 2).click(); await v.getByRole('button', { name: 'Move the call' }).click();
  await expect(v.getByRole('status')).toContainText('It is booked');
  expect(sql(`select string_agg((vars -> '_calendar' ->> 'method') || (vars -> '_calendar' ->> 'sequence'), ',' order by created_at) from zil.email_jobs where template = 'meeting_confirmed' and to_address = '${mail('one')}'`)).toBe('REQUEST0,REQUEST1');
  expect(sql(`select count(distinct vars -> '_calendar' ->> 'uid') from zil.email_jobs where template = 'meeting_confirmed' and to_address = '${mail('one')}'`)).toBe('1');
  await page.goto('/staff/meetings');
  await expect(page.getByTestId('calls')).toContainText(`Lee one ${tag}`);
  // the private calendar: the call is in it, and a new address closes the old one
  await page.getByRole('button', { name: 'Make my address' }).click();
  const feed = (await page.getByTestId('calendar-feed').locator('code').textContent())!, path = new URL(feed).pathname;
  const ics = await (await page.request.get(path)).text();
  expect(ics).toContain('BEGIN:VCALENDAR'); expect(ics.replace(/\r\n /g, '')).toContain('SUMMARY:Call Lee\r\n'); expect(ics).not.toContain(tag);   // a first name only
  await fine(page, 'calls and calendar');
  answer(page); await page.getByRole('button', { name: 'Make a new address' }).click();
  await expect(page.getByTestId('calendar-feed').locator('code')).not.toHaveText(feed);
  expect((await page.request.get(path)).status()).toBe(404);
  await v.getByRole('button', { name: 'Cancel the call' }).click();
  await fine(v, 'a call about to be cancelled');
  await v.getByRole('button', { name: 'Yes, cancel the call' }).click();
  await expect(v.getByText('Your last call was cancelled.')).toBeVisible();
  expect(ago('staff_meeting_cancelled', sql(`select to_address from zil.email_jobs where template = 'staff_meeting_booked' and vars ->> 'who' like '%${tag}' limit 1`))).not.toBe('0');
  await v.goto(`/meet/${'0'.repeat(48)}`);
  await expect(v.getByRole('heading', { level: 1 })).toHaveText('This link does not work');
  await fine(v, 'a link that does not work');
});
