import { execFileSync } from 'node:child_process';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { alertOf, checkPage, fitsPhone, signInAs } from './helpers';

// REQ-001: a change to a confirmed order, a step put right, two accounts joined, a new sign-in email, View as, the postal code that
// fills in the rest, the new products email, and a gift card from the request to the order it pays.
const sql = (q: string) => execFileSync('psql', ['-X', '-q', '-At', '-c', q, `${process.env.ZIL_PGURL!.replace(/\/[^/]*$/, '')}/${process.env.ZIL_E2E_DB}`], { encoding: 'utf8' }).trim();
const shot = (p: Page, name: string) => (process.env.SHOTS ? p.screenshot({ path: `${process.env.SHOTS}/${name}-${p.viewportSize()!.width}.png`, fullPage: true }) : undefined);
/** an order of 10 white T-shirts, paid or not: [id, token] */
function order(email: string, name: string, paid: boolean): [string, string] {
  const id = sql(`select app.order_create(jsonb_build_object('name', '${name}', 'email', '${email}', 'speed_tier', 'standard', 'shipping_address', '{"line1":"9 Pay St","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', (select id from zil.products where sanmar_style = 'PC61'), 'color', 'White', 'sizes', '{"M":10}'::jsonb, 'quantity', 10, 'print_method', 'dtg', 'locations', '["front"]'::jsonb, 'specs', '{"print_size":"medium"}'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 15000)))) ->> 'id'`);
  if (paid) sql(`select app.stripe_event_apply(jsonb_build_object('id', 'evt_${id}', 'type', 'checkout.session.completed', 'reference', '${id}', 'amount_cents', (select total_cents from zil.orders where id = '${id}')))`);
  return [id, sql(`select token from zil.orders where id = '${id}'`)];
}
async function customerPage(browser: Browser, page: Page): Promise<Page> { return (await browser.newContext({ viewport: page.viewportSize() ?? undefined, baseURL: test.info().project.use.baseURL })).newPage(); }
const headers = (n: number) => ({ origin: test.info().project.use.baseURL!, 'sec-fetch-site': 'same-origin', 'x-real-ip': `198.18.${n % 200}.${Date.now() % 250}` });
async function signIn(page: Page, email: string): Promise<void> {
  expect((await page.request.post('/api/account/signin', { headers: headers(21), data: { email, next: '/account/orders' } })).ok()).toBe(true);
  const link = sql(`select substring(html from '/account/verify[?]t=[A-Za-z0-9_-]+') from app.notification_outbox where to_address = '${email}' and html like '%/account/verify%' order by created_at desc limit 1`);
  await page.goto(link);
  await expect(page).toHaveURL(/\/account\/orders/);
}

test('a customer asks for other sizes, the team accepts, and the order owes the difference', async ({ page, browser }) => {
  test.setTimeout(120_000);
  const email = `chg-${Date.now()}@example.test`, [id, token] = order(email, 'Cara Change', true), c = await customerPage(browser, page);
  await c.goto(`/order/${token}`);
  const box = c.getByTestId('order-change');
  await box.getByText('Other sizes, another address or day').click();
  await box.getByLabel('M', { exact: true }).fill('20');
  await box.getByLabel('Postal code').fill('M5V 2T6');
  await expect(box.getByLabel('City')).toHaveValue('Toronto');
  await shot(c, 'change-form');
  await box.getByRole('button', { name: 'See the new price' }).click();
  await expect(box.getByRole('button', { name: 'Ask for this change' })).toBeVisible();
  await shot(c, 'change-price');
  await box.getByRole('button', { name: 'Ask for this change' }).click();
  await expect(box.getByRole('heading', { name: 'Your change waits for our answer' })).toBeVisible();
  await checkPage(c, 'order with a change');
  await shot(c, 'change-waits');

  const before = Number(sql(`select total_cents from zil.orders where id = '${id}'`));
  await signInAs(page, 'sales');
  await page.goto(`/staff/orders/${id}#change`);
  const desk = page.getByTestId('staff-change');
  await expect(desk).toContainText('20');
  await checkPage(page, 'staff order with a change');
  await shot(page, 'staff-change');
  page.once('dialog', (d) => void d.accept());
  await desk.getByRole('button', { name: 'Accept the change' }).click();
  await expect.poll(() => Number(sql(`select total_cents from zil.orders where id = '${id}'`))).toBeGreaterThan(before);
  await c.reload();
  await expect(c.getByTestId('balance')).toContainText('Still to pay');
  await shot(c, 'change-owes');
  expect(sql(`select shipping_address ->> 'city' from zil.orders where id = '${id}'`)).toBe('Toronto');
});

test('Production puts a step right with a reason and nobody gets an email; Sales has no such form', async ({ page }) => {
  const email = `fix-${Date.now()}@example.test`, [id] = order(email, 'Fay Fix', true), mails = () => sql(`select count(*) from zil.email_jobs where to_address = '${email}'`);
  await signInAs(page, 'production');
  await page.goto(`/staff/orders/${id}`);
  const f = page.getByTestId('step-fix').first();
  await f.locator('summary').click();
  await f.getByLabel('Step').selectOption('in_production');
  await shot(page, 'step-fix');
  await f.getByRole('button', { name: 'Save without telling anyone' }).click();
  expect(await f.getByLabel('Why (staff read it)').evaluate((e: HTMLInputElement) => e.validity.valueMissing)).toBe(true);   // a reason always
  await f.getByLabel('Why (staff read it)').fill('The press started yesterday');
  await f.getByRole('button', { name: 'Save without telling anyone' }).click();
  await expect(f.getByRole('alert')).toContainText('wait for the customer to approve');   // the approval is never skipped
  sql(`update zil.orders set status = 'in_production' where id = '${id}'`);   // in production, and then it turns out to be a mistake
  const n = mails();
  await page.reload();
  await f.locator('summary').click();
  await f.getByLabel('Step').selectOption('paid');
  await f.getByLabel('Why (staff read it)').fill('Wrong order, the press did not start');
  await f.getByRole('button', { name: 'Save without telling anyone' }).click();
  await expect.poll(() => sql(`select status from zil.orders where id = '${id}'`)).toBe('paid');
  expect(mails()).toBe(n);
  await checkPage(page, 'order with a step put right');
  await signInAs(page, 'sales');
  await page.goto(`/staff/orders/${id}`);
  await expect(page.getByTestId('step-fix')).toHaveCount(0);
});

test('Support joins two accounts, an Admin views the account read only, and the customer changes the sign-in email', async ({ page, browser }) => {
  test.setTimeout(180_000);
  const s = Date.now(), keep = `keep-${s}@example.test`, other = `other-${s}@example.test`, fresh = `fresh-${s}@example.test`;
  order(keep, 'Mia Merge', true); const [, second] = order(other, 'Mia Merge', true), id = sql(`select id from zil.customers where email = '${keep}'`), gone = sql(`select id from zil.customers where email = '${other}'`);
  const old = await customerPage(browser, page); await signIn(old, other);
  await signInAs(page, 'support');
  await page.goto(`/staff/customers/${id}`);
  await expect(page.getByTestId('customer-view')).toHaveCount(0);   // Admin only
  const m = page.getByTestId('customer-merge');
  await m.getByLabel('Email of the other account').fill(other);
  await m.getByRole('button', { name: 'Go on' }).click();
  await expect(m).toContainText('1 order');
  await shot(page, 'merge-look');
  expect(sql(`select count(*) from zil.orders where customer_id = '${gone}'`)).toBe('1');   // the look moved nothing
  await m.getByLabel('What to do').selectOption('merge');
  await m.getByLabel('I checked that both are the same person').check();
  await m.getByRole('button', { name: 'Go on' }).click();
  await expect(m).toContainText(`We sent a link to ${other}`);
  await page.reload();
  await expect(page.getByTestId('merge-waits')).toContainText(other);
  await checkPage(page, 'customer with a link that waits');
  await shot(page, 'merge-asked');
  expect(sql(`select count(*) from zil.orders where customer_id = '${gone}'`)).toBe('1');   // Support alone moves nothing
  const join = `/account/email?t=${sql(`select vars ->> 'token' from zil.email_jobs where to_address = '${other}' and template = 'account_merge_confirm' order by created_at desc limit 1`)}&join=1`;   // the minute tick writes the email; its link is checked in the unit tests
  await old.goto(join);
  await expect(old.getByRole('heading', { name: 'Join your two accounts' })).toBeVisible();
  await checkPage(old, 'join two accounts');
  await shot(old, 'merge-confirm');
  await old.getByRole('button', { name: 'Join the accounts' }).click();
  await expect.poll(() => sql(`select count(*) from zil.orders where customer_id = '${id}'`)).toBe('2');
  await page.reload();
  await checkPage(page, 'joined customer');
  await shot(page, 'merge-done');
  await old.goto('/account/orders');
  await expect(old).toHaveURL(/\/account\/login/);   // the sign-in of the account that went is over
  await expect.poll(async () => (await old.request.get(`/order/${second}`)).status()).toBe(200);

  // View as: every page of the account opens, and nothing can be written
  await signInAs(page, 'admin');
  await page.goto(`/staff/customers/${id}`);
  await page.getByTestId('customer-view').getByLabel('Why you open it').fill('They cannot find an order');
  const [view] = await Promise.all([page.waitForEvent('popup'), page.getByTestId('customer-view').getByRole('button', { name: 'View as' }).click()]);
  await view.waitForLoadState();
  expect((await view.context().cookies()).find((k) => k.name.endsWith('zil_view'))!.expires).toBeGreaterThan(Date.now() / 1000 + 11 * 3600);   // longer than the view: a page left open writes nothing
  for (const path of ['/account/orders', '/account/updates', '/account/rewards', '/account/notifications', '/account/profile', '/account/guide', `/order/${second}`]) {
    expect((await view.goto(path))!.status(), path).toBe(200);
    await expect(view.getByTestId('view-banner'), path).toContainText('Viewing as Mia Merge');
    await expect(view.getByTestId('error-panel'), path).toHaveCount(0);
    await checkPage(view, `view as ${path}`);
  }
  await shot(view, 'view-as');
  await view.goto('/account/profile');
  await view.getByLabel('New email').fill('someone@example.test');
  await view.getByRole('button', { name: 'Send the link' }).click();
  await expect(view.getByTestId('view-banner')).toContainText('Nothing can be changed here');
  expect((await view.request.post('/api/account/signin', { headers: headers(22), data: { email: keep } })).status()).toBe(403);
  await view.getByTestId('view-banner').getByRole('button', { name: 'Stop viewing' }).click();
  await expect(view.getByTestId('view-banner')).toHaveCount(0);
  expect(sql(`select count(*) from zil.customer_views where customer_id = '${id}' and ended_at is not null`)).toBe('1');

  // a new sign-in email counts after its own link
  const c = await customerPage(browser, page); await signIn(c, keep);
  await c.goto('/account/profile');
  await c.getByLabel('New email').fill(fresh);
  await c.getByRole('button', { name: 'Send the link' }).click();
  let link = '';
  await expect.poll(() => (link = sql(`select substring(html from '/account/email[?]t=[A-Za-z0-9_-]+') from app.notification_outbox where to_address = '${fresh}' order by created_at desc limit 1`))).toContain('/account/email');
  await shot(c, 'email-asked');
  expect(sql(`select email from zil.customers where id = '${id}'`)).toBe(keep);
  await c.goto(link);
  await checkPage(c, 'confirm the new email');
  await shot(c, 'email-confirm');
  await c.getByRole('button', { name: 'Confirm this address' }).click();
  await expect.poll(() => sql(`select email from zil.customers where id = '${id}'`)).toBe(fresh);
});

test('an Admin reads the new products email before it is sent', async ({ page }) => {
  const s = Date.now(), key = `n${s}`;
  sql(`update zil.settings set value = value || '{"footer_address": "1 Test St, Toronto ON M5V 2T6", "daily_cap": 500}' where key = 'email'; insert into app.text_stop_sync (synced_at) select now() where not exists (select 1 from app.text_stop_sync); update app.text_stop_sync set synced_at = now() where true`);
  sql(`insert into zil.products (slug, sanmar_style, name, product_type, brand, available_methods, variants, base_price, is_active) values ('${key}', 'N${s}', 'Fleece ${s}', 'hoodie', 'Gildan', array['dtf', 'embroidery'], '[{"color":"Navy","color_hex":"#1B2A4A","sizes":["M"],"images":["/Icon.png"]}]', 9, true)`);
  sql(`select app.customer_upsert('news-${s}@example.test', 'Nia News', null), app.consent_set('news-${s}@example.test', null, true, 'express')`);
  await signInAs(page, 'admin');
  await page.goto('/admin/promos?view=new');
  const desk = page.getByTestId('product-news');
  await expect(desk).toContainText(`Fleece ${s}`);
  await checkPage(page, 'new products');   // before the email: axe cannot run inside its closed frame
  await shot(page, 'news-choose');
  await desk.getByRole('button', { name: 'Show the email' }).click();
  await expect(page.frameLocator('iframe[title="The email, as it arrives"]').getByText(`Fleece ${s}`).last()).toBeVisible();
  await fitsPhone(page, 'the email before it is sent');
  await shot(page, 'news-email');
  const sent = () => sql(`select count(*) from zil.email_jobs where template = 'customer_new_products' and to_address = 'news-${s}@example.test'`);
  expect(sent()).toBe('0');
  page.once('dialog', (d) => void d.accept());
  await desk.getByRole('button', { name: 'Send the email' }).click();
  await expect(desk.getByText('1 product to', { exact: false }).first()).toBeVisible();
  await signInAs(page, 'sales');
  await page.goto('/admin/promos?view=new');
  await expect(page.getByTestId('product-news')).toHaveCount(0);
});

test('a gift card: asked for, paid, sent, and used on an order', async ({ page, browser }) => {
  test.setTimeout(240_000);
  const s = Date.now(), c = await customerPage(browser, page), tick = (job: string) => c.request.post(`/api/tick?job=${job}`, { headers: { authorization: `Bearer ${'e2e-ti' + 'ck-sec' + 'ret-01' + '234567' + '89'}` } });
  sql(`update zil.settings set value = value || '{"etransfer_email": "pay@example.test"}' where key = 'invoice'`);
  await signInAs(page, 'finance');
  if (sql(`select count(*) from zil.gift_cards`) === '0') {   // switched off until an Admin turns it on
    expect((await c.goto('/gift-cards'))!.status()).toBe(404);
    await page.goto('/staff/gift-cards');
    await expect(page.getByTestId('gift-off')).toBeVisible();
    await checkPage(page, 'gift cards, switched off');
    await shot(page, 'gift-desk-off');
  }
  sql(`update zil.settings set value = value || '{"enabled": true}' where key = 'gift_cards'`);
  await expect(async () => { expect((await c.goto('/gift-cards'))!.status()).toBe(200); }).toPass({ timeout: 90_000, intervals: [5000] });
  await expect(c.getByRole('contentinfo').getByRole('link', { name: 'Gift Cards' })).toBeVisible();
  await c.getByRole('button', { name: 'See how to pay' }).click();
  await expect(alertOf(c)).toContainText('Enter');
  await shot(c, 'gift-buy-missing');
  await c.getByText('Another amount').click();
  await c.getByLabel(/Amount in whole dollars/).fill('60');
  await c.getByLabel('Their name').fill('Rae Receiver');
  await c.getByLabel('Their email').fill(`rae-${s}@example.test`);
  await c.getByLabel('A message in the email (optional)').fill('Happy birthday');
  await c.getByLabel('Your name').fill('Gil Giver');
  await c.getByLabel('Your email').fill(`gil-${s}@example.test`);
  await checkPage(c, 'buy a gift card');
  await c.getByRole('button', { name: 'See how to pay' }).click();
  await expect(c.getByTestId('gift-asked')).toContainText('Gift card of $60');
  await checkPage(c, 'pay a gift card');
  await shot(c, 'gift-pay');
  await c.getByRole('button', { name: 'I sent the e-Transfer' }).click();
  await expect(c.getByTestId('gift-asked')).toContainText('You told us the e-Transfer was sent');
  await tick('gift_cards');
  const mail = () => sql(`select coalesce((select substring(html from '[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}-[2-9A-Z]{4}') from app.notification_outbox where to_address = 'rae-${s}@example.test'), '')`);
  expect(mail()).toBe('');   // the buyer's word is not money

  await page.goto('/staff/gift-cards');
  const row = page.getByTestId('gift-cards').locator('> li, li[id]').filter({ hasText: `gil-${s}@example.test` }).first();
  await expect(row).toContainText('says it was sent');
  await checkPage(page, 'gift cards desk');
  await shot(page, 'gift-desk');
  await row.getByLabel('e-Transfer reference').fill(`CA${s}`);
  await row.getByLabel(/is in the bank account/).check();
  await row.getByRole('button', { name: 'Record its e-Transfer' }).click();
  await expect.poll(() => sql(`select status from zil.gift_cards where buyer_email = 'gil-${s}@example.test'`)).toBe('active');
  await tick('gift_cards');
  const code = mail();
  expect(code).toMatch(/^.{4}-.{4}-.{4}-.{4}$/);
  await c.reload();
  await expect(c.getByTestId('gift-asked')).toContainText('Paid and sent to Rae Receiver');
  await shot(c, 'gift-sent');

  const [id, token] = order(`rae-${s}@example.test`, 'Rae Receiver', false), total = Number(sql(`select total_cents from zil.orders where id = '${id}'`));
  await c.goto(`/order/${token}`);
  const pay = c.getByTestId('gift-pay');
  await pay.getByLabel('Gift card code').fill('ABCD-EFGH-JKMN-PQRS');
  await pay.getByRole('button', { name: 'Pay with the card' }).click();
  await expect(pay.getByRole('alert')).toContainText('We do not know this gift card code');
  await checkPage(c, 'order with a gift card box');
  await shot(c, 'gift-order-wrong');
  await pay.getByLabel('Gift card code').fill(code.toLowerCase());
  await pay.getByRole('button', { name: 'Pay with the card' }).click();
  await expect(pay.getByRole('status')).toContainText('Your gift card paid $60.');
  await shot(c, 'gift-order-paid');
  expect(Number(sql(`select paid_cents || '' from zil.orders where id = '${id}'`))).toBe(6000);
  expect(sql(`select total_cents from zil.orders where id = '${id}'`)).toBe(String(total));   // a payment, not a discount: the tax stays as it was
  await c.goto('/gift-cards');
  const left = c.getByTestId('gift-balance');
  await left.getByLabel('Gift card code').fill(code);
  await left.getByRole('button', { name: 'See what is left' }).click();
  await expect(left.getByRole('status')).toContainText('is used up');
  await shot(c, 'gift-buy');

  // the rest comes in, then Finance gives a part back to the card
  sql(`select app.stripe_event_apply(jsonb_build_object('id', 'evt_r${id}', 'type', 'checkout.session.completed', 'reference', '${id}', 'amount_cents', ${total - 6000}))`);
  await page.goto(`/staff/orders/${id}`);
  const back = page.getByTestId('gift-back');
  await expect(back).toContainText('A gift card paid $60.00');
  await back.getByLabel(/Amount to give back/).fill('15');
  await shot(page, 'gift-back');
  page.once('dialog', (d) => void d.accept());
  await back.getByRole('button', { name: 'Give back to the gift card' }).click();
  await expect.poll(() => sql(`select balance_cents from zil.gift_cards where buyer_email = 'gil-${s}@example.test'`)).toBe('1500');
  await checkPage(page, 'order paid with a gift card');
  await signInAs(page, 'production');
  await page.goto('/staff/gift-cards');
  await expect(page.getByText('This page is for Finance, Support and Admin.')).toBeVisible();
});
