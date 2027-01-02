import { execFileSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { checkPage, signInAs } from './helpers';

const sql = (q: string) => execFileSync('psql', ['-X', '-At', '-c', q, `${process.env.ZIL_PGURL!.replace(/\/[^/]*$/, '')}/${process.env.ZIL_E2E_DB}`], { encoding: 'utf8' }).trim();

// REQ-150: a second e-Transfer on a paid order, the reply of the customer on the order, and a charge of a print shop that is void.
test('money above an order is put aside and given back, a reply shows, and a charge is void', async ({ page }) => {
  test.setTimeout(120_000);
  const stamp = `${Date.now()}`.slice(-9), email = `gap-${stamp}@example.test`;
  const id = sql(`select app.order_create(jsonb_build_object('name', 'Gia Gap', 'email', '${email}', 'phone', '+14165550143', 'speed_tier', 'standard', 'shipping_address', '{"line1":"9 Pay St","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', (select id from zil.products where sanmar_style = 'PC61'), 'color', 'White', 'sizes', '{"M": 4}'::jsonb, 'quantity', 4, 'print_method', 'dtg', 'locations', '["front"]'::jsonb, 'specs', '{"print_size":"medium"}'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 6000)))) ->> 'id'`);
  const o = JSON.parse(sql(`select jsonb_build_object('number', number, 'due', app.order_due(o)) from zil.orders o where id = '${id}'`)) as { number: string; due: number };
  sql(`select app.inbound_mail_take(jsonb_build_object('message_id', '<gap-${stamp}>', 'from', '${email}', 'name', 'Gia Gap', 'to', 'hello@example.test', 'subject', 'Re: order ${o.number}', 'body', 'The blue is right', 'words', 'The blue is right', 'proven', true, 'received_at', now()))`);

  await signInAs(page, 'finance');
  await page.goto(`/staff/orders/${id}#payment`);
  const pay = page.getByTestId('record-payment');
  await pay.getByLabel(/^Amount received/).fill(((o.due + 5000) / 100).toFixed(2));
  await pay.getByLabel('e-Transfer reference').fill(`GAP${stamp}`);
  await pay.getByLabel(/I accepted it/).check();
  await pay.getByLabel(/It is more than the order owes/).check();
  await pay.getByRole('button', { name: 'Record an e-Transfer' }).click();
  await expect(page.getByTestId('extra-payment')).toContainText('$50.00 waits to go back or to be credited.');
  expect(sql(`select status || ' ' || (paid_cents = total_cents) from zil.orders where id = '${id}'`)).toBe('paid true');
  expect(sql(`select count(*) from app.todo where object_id = '${id}' and source like 'extra_payment:%' and role = 'finance' and done_at is null`)).toBe('1');
  await page.getByTestId('payment-again').locator('summary').click();
  await expect(page.getByTestId('payment-again').getByRole('button', { name: 'Put it aside' })).toBeVisible();
  const mail = page.getByTestId('record-mail');
  await mail.locator('summary').click();
  await expect(mail).toContainText('The blue is right');
  await expect(page.getByTestId('call-first')).toContainText('Can you call first?');
  // Finance reads a part of the number (0236)
  await expect(page.getByText('(416) 555-0143')).toHaveCount(0);
  await checkPage(page, 'order with money put aside');
  // shot:staff-order-extra
  const x = page.getByTestId('extra-payment');
  await x.getByLabel(/^Amount sent back/).fill('50');
  await x.getByLabel('e-Transfer reference').fill(`GAPBACK${stamp}`);
  await x.getByLabel(/left the bank account/).check();
  await x.getByRole('button', { name: 'Record what went back' }).click();
  await expect(x).toContainText('Nothing of it is left here.');
  expect(sql(`select count(*) from app.todo where object_id = '${id}' and source like 'extra_payment:%' and done_at is null`)).toBe('0');
  expect(sql(`select count(*) from zil.email_jobs where to_address = '${email}' and template = 'customer_payment_refunded'`)).toBe('1');

  // another one, typed by mistake
  await page.goto(`/staff/orders/${id}`);
  await page.getByTestId('payment-again').locator('summary').click();
  const again = page.getByTestId('payment-again');
  await again.getByLabel(/^Amount received/).fill('500');
  await again.getByLabel('e-Transfer reference').fill(`GAPTYPO${stamp}`);
  for (const box of await again.getByRole('checkbox').all()) await box.check();
  await again.getByRole('button', { name: 'Put it aside' }).click();
  const slip = page.getByTestId('extra-mistake');
  await slip.locator('summary').click();
  await checkPage(page, 'order with money that never arrived');
  await slip.getByLabel(/^What happened/).fill('One zero too many');
  page.once('dialog', (d) => void d.accept());
  await slip.getByRole('button', { name: 'Take it off the list' }).click();
  await expect(page.getByText(/more never arrived .*One zero too many/)).toBeVisible();

  const shop = sql(`with s as (insert into zil.print_shops (slug, name, email, status, capabilities, agreement_signed_at) values ('gap-${stamp}', 'Gap Press ${stamp}', 'press-${stamp}@example.test', 'active', array['dtg'], now()) returning id) select id from s`).split('\n')[0]!;
  const fee = sql(`with c as (insert into zil.shop_charges (shop_id, reason, amount_cents) values ('${shop}', 'Blanks at cost for a reprint', 4800) returning id) select id from c`).split('\n')[0]!;
  sql(`update zil.shop_charges set evidence_state = 'override' where id = '${fee}'`);
  await page.goto(`/staff/print-shops/${shop}#charges`);
  const list = page.getByTestId('shop-charges');
  await list.getByText('Close this charge').click();
  await checkPage(page, 'charges of a print shop');
  // shot:staff-shop-charges
  await list.getByLabel(/^Why/).fill('The blanks came damaged');
  page.once('dialog', (d) => void d.accept());
  await list.getByRole('button', { name: 'Void the charge' }).click();
  await expect(list).toContainText('Void: The blanks came damaged');
  expect(sql(`select string_agg(template, ' ' order by created_at) from zil.email_jobs where to_address = 'press-${stamp}@example.test'`)).toBe('shop_charge_added shop_charge_void');
});
