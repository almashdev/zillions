import { spawnSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { checkPage, signInAs } from './helpers';

// One inbox (0226, platform REQ-150): an email that may be a customer's is linked by a person, answered there, and is on the customer's page.
const DB = `${(process.env.ZIL_PGURL ?? '').replace(/\/[^/]*$/, '')}/${process.env.ZIL_E2E_DB ?? 'zillions_e2e'}`;
const sql = (q: string) => { const r = spawnSync('psql', ['-X', '-q', '-At', DB, '-c', q], { encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr); return r.stdout.trim(); };

test('staff link an email to its customer, answer it and read it on the customer page', async ({ page }) => {
  test.setTimeout(120_000);
  const run = `ib${Date.now()}`, name = `Maple Bakery ${run}`, mail = `${run}@example.test`;
  const shot = async (what: string) => { if (process.env.E2E_SHOTS) await page.screenshot({ path: `${process.env.E2E_SHOTS}/${what}-${page.viewportSize()!.width}.png`, fullPage: true }); };
  const id = sql(`insert into zil.customers (email, name) values ('${mail}', '${name}') returning id`);
  sql(`insert into zil.orders (number, token, tenant_id, customer_id, customer_name, status, total_cents, subtotal_cents, shipping_cents, tax_cents, shipping_address, province) select 'Z-' || (870000 + floor(random() * 9999))::int, md5('${run}'), id, '${id}', '${name}', 'paid', 5000, 5000, 0, 0, '{}', 'ON' from zil.tenants where is_zillions`);
  sql(`select app.inbox_mail_in(jsonb_build_object('message_id', '<${run}@example.test>', 'from', '${mail}', 'to', 'hello@example.test', 'subject', 'Our caps', 'body', 'Can the caps come a week later?', 'received_at', now() - interval '2 hours'))`);
  sql('select app.inbox_wait_fill()');
  await signInAs(page, 'sales');
  await page.getByRole('link', { name: /Waiting for an answer/ }).first().click();
  await expect(page).toHaveURL(/\/staff\/inbox$/);
  const row = page.getByRole('button', { name: new RegExp(`^${run}`) });
  await expect(row).toContainText('Waits 2 h');
  await expect(row).toContainText(`May be ${name}`);
  await checkPage(page, 'the inbox'); await shot('inbox-list');
  await row.click();
  await expect(page.getByRole('log')).toContainText('Can the caps come a week later?');
  await checkPage(page, 'a conversation'); await shot('inbox-guess');
  await page.getByRole('button', { name: 'Yes, link' }).click();
  await expect(page.getByRole('heading', { level: 2, name })).toBeVisible();
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByText('Write a message first.')).toBeVisible();
  await page.getByLabel(`Email to ${mail}`).fill('Yes, a week later is fine. Shall I move it?');
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('log')).toContainText('Shall I move it?');
  await expect(page.getByRole('region', { name: 'Conversation', exact: true }).getByText(/^Waits/)).toHaveCount(0);
  await shot('inbox-answered');
  expect(sql(`select count(*) from app.notification_outbox where to_address = '${mail}'`)).toBe('1');
  await page.goto(`/staff/customers/${id}`);
  await expect(page.getByText('Shall I move it?')).toBeVisible();
  await checkPage(page, 'the customer'); await shot('customer');
});
