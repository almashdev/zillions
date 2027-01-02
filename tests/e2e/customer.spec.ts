import { spawnSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { alertOf, checkPage, signInAs } from './helpers';

// One buyer from the cart to a review: the team fills in its sizes, a boss approves the shared cart, the order is
// placed, a proof goes back once for changes and is then signed, and the parcel, a problem report, the review and
// "order again" follow. The buyer's cart is put in the browser the way the designer saves it.
const DB = `${(process.env.ZIL_PGURL ?? '').replace(/\/[^/]*$/, '')}/${process.env.ZIL_E2E_DB ?? 'zillions_e2e'}`;
const sql = (q: string) => { const r = spawnSync('psql', ['-X', '-q', '-At', DB, '-c', q], { encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr); return r.stdout.trim(); };
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');

async function withCart(page: Page): Promise<void> {
  const [id, name, color] = sql(`select id || '|' || name || '|' || (app.product_get(id::text) -> 'product' -> 'variants' -> 0 ->> 'color') from zil.products where sanmar_style = 'PC61'`).split('|');
  const line = { id: 'cart-1', productId: id, sanmarStyle: 'PC61', productName: name, productType: 't-shirt', color, sizeBreakdown: { S: 4, M: 12, L: 8 }, quantity: 24, printMethod: 'screen_print', locations: ['front'],
    specs: { color_count: 2, print_size: 'medium' }, garmentUnitPrice: 5, decorationPricePerPiece: 5, setupFees: 50, unitPrice: 10, lineTotal: 290, speedTier: 'standard', designFileUrl: null, canvasRenderUrl: null };
  await page.addInitScript((l) => { if (!localStorage.getItem('zillions-cart')) localStorage.setItem('zillions-cart', JSON.stringify({ state: { items: [l] }, version: 2 })); localStorage.setItem('cookie_consent', 'essential'); }, line);
}

test('a buyer collects sizes, gets approval, orders, signs a proof and follows the order to a review', async ({ page, browser }) => {
  test.setTimeout(240_000);
  expect(process.env.ZIL_PGURL, 'reads the product and the order from the database (ZIL_PGURL, as scripts/e2e.sh has)').toBeTruthy();
  const stamp = Date.now(), base = test.info().project.use.baseURL!, email = `cora-${stamp}@example.test`;
  const ip = { 'x-real-ip': `192.0.2.${stamp % 250}` };
  const other = async () => (await browser.newContext({ viewport: page.viewportSize() ?? undefined, extraHTTPHeaders: ip })).newPage();
  const buyer = await other(); await withCart(buyer);

  // the cart, and a size list that a team member fills in
  await buyer.goto(`${base}/cart`);
  await expect(buyer.getByRole('button', { name: 'Collect team sizes' })).toBeVisible();
  await checkPage(buyer, 'cart');
  await buyer.getByRole('button', { name: 'Collect team sizes' }).click();
  await expect(buyer).toHaveURL(/\/sizes\/manage\//);
  const teamLink = await buyer.locator('input[readonly]').inputValue();
  const member = await other();
  await member.goto(teamLink);
  await checkPage(member, 'my size');
  await member.locator('[name=name]').fill('Alex');
  await member.getByText('L', { exact: true }).click();
  await member.locator('[name=quantity]').fill('2');
  await member.getByRole('button', { name: 'Save my size' }).click();
  await expect(member.getByText('Got it').first()).toBeVisible();
  await buyer.reload();
  await expect(buyer.getByText('Alex').first()).toBeVisible();
  await checkPage(buyer, 'size list');
  await buyer.getByRole('button', { name: 'Put these sizes in my cart' }).click();
  await expect(buyer).toHaveURL(/\/cart$/);

  // the boss approves the shared cart
  await buyer.getByText('Save or share this cart').click();
  await buyer.locator('[name=name]').fill('Cora Buyer');
  await buyer.locator('[name=email]').fill(email);
  await buyer.getByRole('button', { name: 'Make the link' }).click();
  const cartLink = await buyer.locator('[data-testid=cart-link] input').inputValue();
  const boss = await other();
  await boss.goto(cartLink);
  await checkPage(boss, 'shared cart');
  await boss.locator('[name=name]').fill('Pat Approver');
  await boss.getByRole('button', { name: 'Approve this cart' }).click();
  await expect(boss.getByText(/approved/i).first()).toBeVisible();
  expect(sql(`select count(*) from zil.email_jobs where template = 'customer_cart_approved' and to_address = '${email}'`)).toBe('1');

  // checkout and pay
  await buyer.goto(`${base}/checkout`);
  for (const [k, v] of Object.entries({ name: 'Cora Buyer', email, line1: '1 Bill St', city: 'Ottawa', postal_code: 'K1A 0B1' })) await buyer.locator(`[name=${k}]`).fill(v);
  await checkPage(buyer, 'checkout');
  await buyer.locator('button[type=submit]').last().dblclick();
  await expect(buyer).toHaveURL(/\/checkout\/test-pay/);
  expect(sql(`select count(*) from zil.orders o join zil.customers c on c.id = o.customer_id where c.email = '${email}'`), 'a double click makes one order').toBe('1');
  await buyer.getByRole('button', { name: /pay/i }).first().click();
  await expect(buyer).toHaveURL(/\/order\/[0-9a-f]{48}/);
  const orderUrl = `${base}${new URL(buyer.url()).pathname}`, token = orderUrl.split('/').pop()!;
  await checkPage(buyer, 'order page, paid');
  expect(await buyer.evaluate(() => JSON.parse(localStorage.getItem('zillions-cart')!).state.items.length), 'the cart is empty after the order').toBe(0);
  const id = sql(`select id from zil.orders where token = '${token}'`);

  // a first proof goes back for changes, the second is signed
  await signInAs(page, 'admin');
  await page.goto(`/staff/orders/${id}`);
  const sendProof = async (n: number) => {
    await page.getByLabel(/Proof file \(/).setInputFiles({ name: `proof-${n}.png`, mimeType: 'image/png', buffer: PNG });
    await page.getByRole('button', { name: /Send .*proof/i }).click();
    await expect(page.getByText(`Proof ${n}`, { exact: true }).first()).toBeVisible();
    await buyer.goto(orderUrl);
    await buyer.getByRole('button', { name: 'Review and approve' }).click();
    await expect(buyer).toHaveURL(/\/sign\//);
    await expect(buyer.getByRole('heading', { level: 1, name: `Proof ${n}` })).toBeVisible();
  };
  await sendProof(1);
  await checkPage(buyer, 'proof to sign');
  await buyer.getByRole('button', { name: 'Approve and sign' }).click();
  await expect(alertOf(buyer)).toContainText('your full name');
  await buyer.getByRole('group', { name: 'Your answer' }).getByRole('button').nth(1).click();
  await buyer.getByLabel('What should we change?').fill('Move the logo up a little.');
  await buyer.getByRole('button', { name: 'Send the changes' }).click();
  await expect(buyer.getByText('We will send a new proof soon.')).toBeVisible();
  const firstLink = buyer.url();
  await page.reload();
  await sendProof(2);
  await buyer.getByLabel(/Type your full name/).fill('Cora Buyer');
  await buyer.getByRole('checkbox').check();
  await buyer.getByRole('button', { name: 'Approve and sign' }).click();
  await expect(buyer.getByText(/The proof is approved/)).toBeVisible();
  await buyer.goto(firstLink);
  await expect(buyer.getByText(/You asked for changes to this proof/)).toBeVisible();

  // signing starts production; parcel, delivered: the open order page follows without a reload
  await buyer.goto(orderUrl);
  await page.reload();
  await expect(page.getByRole('button', { name: /Mark shipped/i })).toBeVisible();
  await page.getByLabel('Tracking number').fill('1Z999AA10123456784');
  await page.getByRole('button', { name: /Mark shipped/i }).click();
  await expect(page.getByRole('button', { name: /Mark delivered/i })).toBeVisible();
  await buyer.evaluate(() => document.dispatchEvent(new Event('visibilitychange'))); // the buyer comes back to the open page
  await expect(buyer.getByText('1Z999AA10123456784').first()).toBeVisible();
  await page.getByRole('button', { name: /Mark delivered/i }).click();
  await expect(page.getByRole('button', { name: /Mark delivered/i })).toHaveCount(0);
  await buyer.goto(orderUrl);
  await checkPage(buyer, 'order page, delivered');

  // the review, once
  await buyer.goto(`${base}/review/${token}`);
  await checkPage(buyer, 'review');
  await buyer.locator('input[name=rating][value="5"]').check();
  await buyer.getByRole('button', { name: 'Send my review' }).click();
  await expect(buyer.getByText(/5 of 5 stars/)).toBeVisible();

  // order again fills the cart with the same line; a stitched design that was paid for before pays no digitizing (REQ-052)
  sql(`update zil.order_items set print_method = 'embroidery', design_key = 'designs/2026/12/00000000-0000-4000-8000-0000000000e2.png', specs = '{"print_size":"medium","stitch_count":8000,"thread_colors":2,"speed_tier":"standard","sides":[{"location":"front","files":["designs/2026/12/00000000-0000-4000-8000-0000000000e2.png"],"render":null}]}' where order_id = '${id}'`);
  await buyer.goto(orderUrl);
  await buyer.getByRole('button', { name: /order (this )?again/i }).click();
  await expect(buyer).toHaveURL(/\/cart$/);
  expect(await buyer.evaluate(() => JSON.parse(localStorage.getItem('zillions-cart')!).state.items.length)).toBe(1);
  await expect(buyer.getByText('Same design, so its setup is not charged again')).toBeVisible();
  await expect(buyer.getByText(/incl\. .* setup/)).toHaveCount(0);
  await checkPage(buyer, 'cart of a repeat order');

  // signed in by the emailed link: the order is listed and a problem is reported with a photo
  const ask = await buyer.request.post(`${base}/api/account/signin`, { headers: { origin: base, 'sec-fetch-site': 'same-origin' }, data: { email, next: '/account/orders' } });
  expect(ask.ok()).toBe(true);
  const signIn = sql(`select substring(html from '/account/verify[?]t=[A-Za-z0-9_-]+') from app.notification_outbox where to_address = '${email}' and html like '%/account/verify%' order by created_at desc limit 1`);
  await buyer.goto(base + signIn);
  await expect(buyer.getByTestId('owed')).toHaveCount(0);   // everything is paid
  // the status rules let nothing go back to unpaid, so the test sets it past them
  const was = sql(`select status from zil.orders where id = '${id}'`), set = (s: string) => sql(`set session_replication_role = replica; update zil.orders set status = '${s}', paid_cents = ${s === 'new' ? 0 : 'total_cents'} where id = '${id}'`);
  set('new');
  await buyer.reload();
  await expect(buyer.getByTestId('owed').getByRole('link', { name: /^Pay \$/ })).toHaveAttribute('href', /^\/order\//);
  await checkPage(buyer, 'my orders with one to pay');
  set(was);
  await buyer.reload();
  await checkPage(buyer, 'my orders');
  await buyer.goto(`${base}/account/orders/${sql(`select number from zil.orders where id = '${id}'`)}`);
  await checkPage(buyer, 'my order');
  await buyer.getByLabel('What went wrong').selectOption({ index: 1 });
  await buyer.getByLabel('What happened').fill('The print on two shirts is off centre.');
  // three photos in one pick on a slow line: the report is sent, the buyer goes to another page and all of it arrives
  await buyer.route('**/api/account/claim-photo', async (r) => { await new Promise((ok) => setTimeout(ok, 2500)); await r.continue(); });
  await buyer.getByTestId('claim-photos-input').setInputFiles([1, 2, 3].map((n) => ({ name: `photo-${n}.png`, mimeType: 'image/png', buffer: PNG })));
  await checkPage(buyer, 'a report with photos on their way');
  await buyer.getByRole('button', { name: 'Send report' }).click();
  await expect(buyer.getByText(/Your report goes to us when its photos arrive/)).toBeVisible();
  await buyer.locator('a[href="/account/orders"]:visible').first().click();
  await expect(buyer).toHaveURL(/\/account\/orders$/);
  await expect(buyer.locator('.akup-tray')).toContainText('Report for order');
  const claimed = () => sql(`select count(*) from zil.claim_photos p join zil.order_claims c on c.id = p.claim_id where c.order_id = '${id}'`);
  await expect.poll(claimed, { timeout: 20_000 }).toBe('3');
  await expect(buyer.locator('.akup-tray')).toHaveCount(0);
  // a used sign-in link says so and does not sign in
  const late = await other();
  await late.goto(base + signIn);
  await expect(late).toHaveURL(/\/account\/login\?expired=1/);
});

test('a rewards member sees the birthday discount before paying, and the order takes the same amount', async ({ page }) => {
  const stamp = Date.now(), email = `bea-${stamp}@example.test`, ip = `198.51.100.${stamp % 250}`;
  sql(`with c as (insert into zil.customers (email, name, birthday) values ('${email}', 'Bea Member', (now() at time zone 'America/Toronto')::date - interval '30 years') returning id)
    insert into zil.reward_ledger (customer_id, kind, points, label) select id, 'adjust', 25000, 'Test tier' from c`);
  await page.context().setExtraHTTPHeaders({ 'x-real-ip': ip });
  await withCart(page);
  const total = page.locator('dl > div').filter({ hasText: 'Total (CAD)' }).locator('dd');
  await page.goto('/checkout');
  await page.locator('[name=email]').fill(email);   // the email alone gives nothing and says nothing about her
  await expect(page.getByText(/Zillions Rewards member\?/)).toBeVisible();
  await expect(page.getByText(/Black discount/)).toHaveCount(0);
  const full = await total.innerText();
  await checkPage(page, 'checkout, not signed in');
  const base = test.info().project.use.baseURL!;
  expect((await page.request.post(`${base}/api/account/signin`, { headers: { origin: base, 'sec-fetch-site': 'same-origin', 'x-real-ip': ip }, data: { email, next: '/checkout' } })).ok()).toBe(true);
  await page.goto(base + sql(`select substring(html from '/account/verify[?]t=[A-Za-z0-9_-]+') from app.notification_outbox where to_address = '${email}' and html like '%/account/verify%' order by created_at desc limit 1`));
  // signed in: a quote request is filled in, and a phone has the account's main pages at the bottom
  await page.goto('/quote');
  await expect(page.locator('input[type=email]').first()).toHaveValue(email);
  await page.goto('/account/orders');
  const bar = page.getByRole('navigation', { name: 'Main pages' });
  if (test.info().project.name.startsWith('phone')) {
    await bar.getByRole('link', { name: 'Rewards' }).click();
    await expect(page).toHaveURL(/\/account\/rewards$/);
    await expect(bar.getByRole('link', { name: 'Rewards' })).toHaveAttribute('aria-current', 'page');
    await expect(page).toHaveTitle(/^Your rewards/);
    await checkPage(page, 'rewards with the bottom bar');
  } else await expect(bar).toBeHidden();
  await page.goto('/checkout');
  await expect(page.getByText('Black discount (20%, your birthday)')).toBeVisible();
  await expect(total).not.toHaveText(full);
  await page.locator('[name=email]').fill('someone@example.test');
  await expect(page.getByText('Your 20% Black discount needs the email of your account.')).toBeVisible();
  await expect(total).toHaveText(full);
  await page.locator('[name=email]').fill(email);
  await expect(page.getByText('Black discount (20%, your birthday)')).toBeVisible();
  await checkPage(page, 'checkout of a member');
  const shown = await total.innerText();
  for (const [k, v] of [['line1', '5 Ink St'], ['city', 'Toronto'], ['postal_code', 'M5V 2T6']] as const) await page.locator(`[name=${k}]`).fill(v);
  await page.locator('form button[type=submit]').click();
  await expect(page).not.toHaveURL(/\/checkout$/);
  expect(sql(`select '$' || to_char(o.total_cents / 100.0, 'FM999,990.00') || ' ' || o.reward_occasion from zil.orders o join zil.customers c on c.id = o.customer_id where c.email = '${email}'`)).toBe(`${shown} birthday`);
  // signed in, the chat knows their order
  await page.goto('/account/orders');
  await page.locator('.akch-launch').click();
  const chat = page.getByRole('dialog', { name: 'Chat with Zillions' });
  await chat.getByRole('textbox').last().fill('Where is my order?');
  await page.keyboard.press('Enter');
  await expect(chat.getByText(/^Order Z-\d+ waits for its payment/)).toBeVisible();
});
