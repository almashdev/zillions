import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext } from '@playwright/test';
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
  const apply = await request.post('/api/lead', { headers: { origin: base, 'sec-fetch-site': 'same-origin', 'x-real-ip': `198.51.100.${stamp % 250}` },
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
  if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/joining-${page.viewportSize()!.width}.png`, fullPage: true });

  // the shop, in a browser of its own: the sign-in link from its email
  const shop = await (await browser.newContext({ viewport: page.viewportSize() ?? undefined })).newPage();
  const ask = await shop.request.post(`${base}/api/account/signin`, { headers: { origin: base, 'sec-fetch-site': 'same-origin', 'x-real-ip': `198.51.100.${stamp % 250}` }, data: { email, next: '/shop' } });
  expect(ask.ok()).toBe(true);
  const link = sql(`select substring(html from '/account/verify[?]t=[A-Za-z0-9_-]+') from app.notification_outbox where to_address = '${email}' and html like '%/account/verify%' order by created_at desc limit 1`);
  expect(link).toMatch(/^\/account\/verify\?t=/);
  await shop.goto(base + link);
  await expect(shop).toHaveURL(/\/shop$/);
  // approved, with its rates in: the one thing to do now is the agreement
  await expect(shop.getByTestId('steps-card').getByRole('heading', { name: 'Read and sign the partner agreement' })).toBeVisible();
  await expect(shop.getByRole('link', { name: 'Do it now' })).toHaveAttribute('href', '/shop/agreement');
  await checkPage(shop, 'shop home');
  await shop.goto(`${base}/shop/agreement`);
  await checkPage(shop, 'agreement');
  await shop.getByRole('button', { name: 'Read and sign' }).click();
  await expect(shop).toHaveURL(/\/shop\/agreement\/[A-Za-z0-9_-]+$/);
  await expect(shop.getByText(/screen printing \$3\.50 a piece/).first()).toBeVisible();
  await checkPage(shop, 'agreement text');
  await shop.getByLabel(/Type your full name/).fill(name);
  await shop.getByRole('checkbox').check();
  await shop.getByRole('button', { name: 'Sign the agreement' }).click();
  await expect(shop.getByText(/Signed\. Thank you/)).toBeVisible();
  await shop.goto(`${base}/shop`);
  await expect(shop.getByText('Active', { exact: true })).toBeVisible();
  await expect(shop.getByTestId('steps-card').getByRole('heading', { name: 'Add your bank account' })).toBeVisible();
  if (process.env.E2E_SHOTS) await shop.screenshot({ path: `${process.env.E2E_SHOTS}/shop-${shop.viewportSize()!.width}.png` });
  // Admin makes it the first choice for new jobs, and takes that back
  await page.reload();
  // what the shop has to do next stands above its rates: on a phone nobody scrolls past the form to find it
  await expect(page.getByRole('heading', { name: 'Joining', exact: true })).toBeVisible();
  const heads = (await page.locator('main').getByRole('heading').allTextContents()).map((t) => t.trim());   // their order, not their place: the page still glides after a reload
  expect(heads.indexOf('Joining')).toBeGreaterThan(-1);
  expect(heads.indexOf('Joining')).toBeLessThan(heads.indexOf('Profile and rates'));
  await page.getByRole('button', { name: 'Make it the first choice' }).click();
  await expect(page.getByRole('button', { name: 'No first choice' })).toBeVisible();
  await checkPage(page, 'the first choice');
  await page.getByRole('button', { name: 'No first choice' }).click();
  await expect(page.getByRole('button', { name: 'Make it the first choice' })).toBeVisible();

  await shop.goto(`${base}/shop/store`);
  await checkPage(shop, 'store setup');
  await shop.getByLabel(/Store address/).fill(`press${stamp}`);
  await shop.getByLabel('Store name').fill(`Press Store ${stamp}`);
  await shop.getByRole('button', { name: 'Open my store' }).click();
  await expect(shop.getByText(/Store saved/)).toBeVisible();
  // the plans: Free now, and Pro asks for a domain first
  await expect(shop.getByTestId('plan-note')).toContainText('write your own domain');
  await expect(shop.getByRole('button', { name: 'Upgrade to Pro' })).toHaveCount(0);
  await checkPage(shop, 'store on Free');
  // the own domain: saved, its DNS record seen (here by the database, as the tick would), then the Pro plan
  await shop.getByLabel(/Your own domain/).fill(`shop${stamp}.example.test`);
  await shop.getByRole('button', { name: /Save the store/ }).click();
  // the first save's notice is still on the page: wait for the domain card, which only the second save brings
  await expect(shop.getByRole("definition").filter({ hasText: `shop${stamp}.example.test` })).toBeVisible();
  await expect(shop.getByTestId('plan-note')).toContainText('DNS record');
  sql(`select app.store_domain_result(id, true) from zil.tenants where slug = 'press${stamp}'`);
  await shop.reload();
  await shop.getByRole('button', { name: 'Upgrade to Pro' }).click();
  await expect(shop).toHaveURL(/\/pay\/[A-Za-z0-9_-]{43}$/);
  await expect(shop.getByTestId('pay-page')).toContainText('$15.00');
  await checkPage(shop, 'the pay page');
  await shop.getByRole('button', { name: 'Decline' }).click();
  await expect(shop.getByTestId('pay-page').getByRole('alert')).toBeVisible();
  expect(sql(`select count(*) from app.plan_subscription s join zil.tenants t on t.id = s.subject where t.slug = 'press${stamp}' and s.status = 'active'`)).toBe('0');
  await shop.getByRole('button', { name: 'Pay', exact: true }).click();
  await expect(shop.getByText('Payment received')).toBeVisible();
  await checkPage(shop, 'the pay page, paid');
  await shop.getByRole('link', { name: 'Your store' }).click();
  await expect(shop.getByTestId('plan-notice')).toContainText(/Pro renews on .* from your card ending in 4242/);
  await expect(shop).toHaveTitle(/Your store/);
  await checkPage(shop, 'store with its own domain on');
  expect(sql(`select count(*) from zil.email_jobs where template = 'shop_domain_on' and to_address = '${email}'`)).toBe('1');
  // stop it and keep it: the page answers in place
  await shop.locator('summary', { hasText: 'Go back to Free' }).click();
  await shop.getByRole('button', { name: 'Stop Pro' }).click();
  await expect(shop.getByTestId('plan-notice')).toContainText('Nothing more is charged');
  await shop.getByRole('button', { name: 'Keep Pro' }).click();
  await expect(shop.getByTestId('plan-notice')).toContainText('Pro renews on');
  // Admin sees the plan and sets the price; the running plan keeps its own
  await page.goto('/staff/stores');
  const mine = page.getByRole('row').filter({ hasText: `Press Store ${stamp}` });
  await expect(mine).toContainText('Pro at $15, renews');
  await page.getByLabel('Price a month, in dollars').fill('0');
  await page.getByRole('button', { name: 'Save the price' }).click();
  await expect(page.getByText('The price of Pro is from $1 to $1,000 a month.')).toBeVisible();
  await page.getByLabel('Price a month, in dollars').fill('15');
  await page.getByRole('button', { name: 'Save the price' }).click();
  await expect(page.getByText(/Saved\. Pro is \$15\.00 a month/)).toBeVisible();
  await checkPage(page, 'shop stores');
  await shop.goto(`${base}/shop/guide`);
  await checkPage(shop, 'shop guide');
});

// R3 acceptance: a job cannot be marked printed without its quality check photos; the refusal names the missing photo.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
test('a print shop adds its quality check photos before a job is printed', async ({ page, browser }) => {
  test.setTimeout(120_000);
  expect(process.env.ZIL_PGURL, 'sets up the job in the database (ZIL_PGURL, as scripts/e2e.sh has)').toBeTruthy();
  const stamp = Date.now(), base = test.info().project.use.baseURL!, email = `qc-${stamp}@example.test`;
  const shopId = sql(`with s as (insert into zil.print_shops (slug, name, email, status, capabilities, address, province, agreement_signed_at)
      values ('qc-${stamp}', 'QC Press ${stamp}', '${email}', 'active', array['dtg'], '{"line1":"4 Ink Rd","city":"Hamilton","province":"ON","postal_code":"L8P 1A1"}', 'ON', now()) returning id),
    r as (insert into zil.print_shop_rates (shop_id, method, unit_cents) select id, 'dtg', 600 from s returning shop_id),
    m as (insert into zil.print_shop_members (shop_id, email, role) select id, '${email}', 'owner' from s returning shop_id)
    select id from s`);
  const created = sql(`do $$ declare o jsonb; oid uuid; it uuid; begin
      o := app.order_create(jsonb_build_object('name', 'Quin Check', 'email', 'quin-${stamp}@example.test', 'speed_tier', 'standard',
        'shipping_address', '{"line1":"1 Test St","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
        'items', jsonb_build_array(jsonb_build_object('product_id', (select id from zil.products where sanmar_style = 'DT6000'), 'color', 'Black', 'sizes', '{"M":2}'::jsonb,
          'quantity', 2, 'print_method', 'dtg', 'locations', '["front"]'::jsonb, 'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 3000))));
      oid := (o ->> 'id')::uuid;
      update zil.settings set value = value || '{"auto_route": false}' where key = 'fulfilment';
      perform app.stripe_event_apply(jsonb_build_object('id', 'evt_e2e_qc_${stamp}', 'type', 'checkout.session.completed', 'reference', oid, 'amount_cents', (o ->> 'total_cents')::bigint));
      update zil.settings set value = value || '{"auto_route": true}' where key = 'fulfilment';
      select id into it from zil.order_items where order_id = oid;
      perform app.job_route(it, '${shopId}'::uuid);
      update zil.orders set status = 'in_production' where id = oid;
      update zil.fulfilment_jobs set status = 'printing' where order_item_id = it;
    end $$; select j.id from zil.fulfilment_jobs j where j.shop_id = '${shopId}'`);
  expect(created).toMatch(/^[0-9a-f-]{36}$/);

  const ask = await page.request.post(`${base}/api/account/signin`, { headers: { origin: base, 'sec-fetch-site': 'same-origin', 'x-real-ip': `203.0.113.${stamp % 250}` }, data: { email, next: '/shop' } });
  expect(ask.ok()).toBe(true);
  const link = sql(`select substring(html from '/account/verify[?]t=[A-Za-z0-9_-]+') from app.notification_outbox where to_address = '${email}' and html like '%/account/verify%' order by created_at desc limit 1`);
  await page.goto(base + link);
  await page.goto(`${base}/shop/jobs/${created}`);
  await expect(page.getByRole('heading', { name: 'Quality check' })).toBeVisible();
  await checkPage(page, 'job with quality check');
  for (const c of await page.getByRole('checkbox').all()) await c.check();
  await page.getByRole('button', { name: 'Printed and checked' }).click();
  await expect(page.getByText(/Add the quality check photo first: a photo of one whole piece, laid flat, a close-up of the print\./)).toBeVisible();
  // a retry of a photo (the answer was lost) stores it once; another account is refused, with the same key too
  const post = (ctx: APIRequestContext, key: string, shot: string) => ctx.post(`${base}/api/shop/qc`, { headers: { origin: base, 'sec-fetch-site': 'same-origin', 'idempotency-key': key }, multipart: { id: created, shot, photo: { name: 'a.png', mimeType: 'image/png', buffer: PNG } } });
  const key = randomUUID(), files = () => sql(`select count(*) from zil.job_qc_photos where job_id = '${created}'`);
  expect((await post(page.request, key, 'packed')).status()).toBe(200);
  expect((await post(page.request, key, 'packed')).status()).toBe(200);
  expect(files()).toBe('1');
  const other = await browser.newContext(), stranger = `other-${stamp}@example.test`;
  await other.request.post(`${base}/api/account/signin`, { headers: { origin: base, 'sec-fetch-site': 'same-origin', 'x-real-ip': `203.0.113.${stamp % 250}` }, data: { email: stranger, next: '/account' } });
  await (await other.newPage()).goto(base + sql(`select substring(html from '/account/verify[?]t=[A-Za-z0-9_-]+') from app.notification_outbox where to_address = '${stranger}' and html like '%/account/verify%' limit 1`));
  expect((await post(other.request, key, 'print_closeup')).status()).toBe(403);
  expect((await other.request.post(`${base}/api/shop/step`, { headers: { origin: base, 'sec-fetch-site': 'same-origin' }, multipart: { id: created, _do: 'printed' } })).ok()).toBe(false);
  expect(files()).toBe('1');
  await other.close();

  // both missing photos in one pick on a slow line: the step is pressed, the shop goes to another page, and the job is printed when they are here
  await page.reload();
  await page.route('**/api/shop/qc', async (r) => { await new Promise((ok) => setTimeout(ok, 2500)); await r.continue(); });
  await page.getByTestId('qc-many-input').setInputFiles([1, 2].map((n) => ({ name: `qc-${n}.png`, mimeType: 'image/png', buffer: PNG })));
  await checkPage(page, 'job with photos on their way');
  for (const c of await page.getByRole('checkbox').all()) await c.check();
  await page.getByRole('button', { name: 'Printed and checked' }).click();
  await expect(page.getByText('Saved when your photos arrive. You can carry on.')).toBeVisible();
  const status = () => sql(`select status from zil.fulfilment_jobs where id = '${created}'`);
  expect(status()).toBe('printing');
  await page.locator('a[href="/shop"]').first().click();
  await expect(page).toHaveURL(/\/shop$/);
  await expect.poll(status, { timeout: 40_000 }).toBe('printed');
  expect(files()).toBe('3');
  await page.goto(`${base}/shop/jobs/${created}`);
  await expect(page.getByRole('link', { name: 'See the photo' })).toHaveCount(3);
  await expect(page.getByText('Checks ticked when the job was printed.')).toBeVisible();
});
