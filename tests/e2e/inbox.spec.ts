import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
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

test('a chat begun before the customer signed in stands with them once they write signed in', async ({ page, context, browser }) => {
  test.setTimeout(90_000);
  const run = `cm${Date.now()}`, name = `Juniper Crew ${run}`, session = `${run}-${'s'.repeat(30)}`;
  const id = sql(`insert into zil.customers (email, name) values ('${run}@example.test', '${name}') returning id`);
  sql(`insert into zil.customer_sessions (token_hash, customer_id, expires_at) values ('${createHash('sha256').update(session).digest('hex')}', '${id}', now() + interval '1 day')`);
  const say = async (words: string) => {
    if (!(await page.getByRole('dialog', { name: 'Chat with Zillions' }).isVisible())) await page.getByRole('button', { name: /chat/i }).first().click();
    const box = page.getByRole('dialog', { name: 'Chat with Zillions' });
    await box.getByPlaceholder('Write a message').fill(words);
    await box.getByRole('button', { name: 'Send' }).click();
    await expect(box.getByRole('log')).toContainText(words);
    await expect(box.getByRole('button', { name: 'Send' })).toBeVisible();
  };
  await page.goto('/contact');
  await say(`A question of ${run}`);
  await expect.poll(() => sql(`select count(*) from app.chat_message where body = 'A question of ${run}'`)).toBe('1');
  expect(sql(`select coalesce(c.customer_id::text, 'nobody') from app.chat_conversation c join app.chat_message m on m.conversation_id = c.id where m.body = 'A question of ${run}'`)).toBe('nobody');
  await context.addCookies([{ name: 'zil_session', value: session, url: page.url() }]);
  await page.reload();
  await say(`And one more, ${run}`);
  await expect.poll(() => sql(`select c.customer_id from app.chat_conversation c join app.chat_message m on m.conversation_id = c.id where m.body = 'And one more, ${run}'`)).toBe(id);
  const staff = await (await browser.newContext({ viewport: page.viewportSize() })).newPage();
  await signInAs(staff, 'support');
  await staff.goto(`/staff/customers/${id}`);
  await expect(staff.getByText(`A question of ${run}`)).toBeVisible();
  await expect(staff.getByText('Is this')).toHaveCount(0);
  if (process.env.E2E_SHOTS) await staff.screenshot({ path: `${process.env.E2E_SHOTS}/chat-mine-${page.viewportSize()!.width}.png`, fullPage: true });
  await staff.context().close();
});
