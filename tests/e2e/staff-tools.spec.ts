import { spawnSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';
import { samplePdf } from '@almash/kit/sign-docs/sample';
import { expect, test, type Browser, type Page } from '@playwright/test';
import { signInAs, type Role } from './helpers';

// The shared staff tools, used by a person of every role that has them (platform REQ-046). Proven elsewhere and not repeated:
// Support answers a chat and a visitor wins a game (flows.spec), Sales answers an email (inbox.spec), logs a call with the
// script (staff-header.spec) and has a PDF signed by two people (documents.spec).
const DB = `${(process.env.ZIL_PGURL ?? '').replace(/\/[^/]*$/, '')}/${process.env.ZIL_E2E_DB ?? 'zillions_e2e'}`;
const sql = (q: string) => { const r = spawnSync('psql', ['-X', '-q', '-At', DB, '-c', q], { encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr); return r.stdout.trim(); };
test.beforeEach(() => { test.skip(test.info().project.name.includes('phone'), 'the work is the same at every width'); });

/** The hottest lead is first with its reason; the call script is opened and the call is saved, where the role may call. */
async function leads(page: Page, role: Role, run: string) {
  const hot = sql(`insert into app.lead (name, phone, email, kind, source, message, value_cents) values ('Hana Hot ${run}', '+15550100171', 'hana.${run}@example.test', 'quote', 'website', 'Sixty hoodies for a team', 900000) returning id`);
  sql(`insert into app.lead (name, email, kind, source, status, last_contact_at) values ('Cody Cool ${run}', 'cody.${run}@example.test', 'contact', 'website', 'contacted', now())`);
  await page.goto('/staff/leads');
  const rows = page.getByTestId('leads').locator('tbody tr');
  await expect(rows.first()).toContainText('Just asked');
  const all = await rows.allInnerTexts(), at = (w: string) => all.findIndex((t) => t.includes(w));
  expect(at(`Hana Hot ${run}`)).toBeGreaterThanOrEqual(0);
  expect(at(`Cody Cool ${run}`)).toBeGreaterThan(at(`Hana Hot ${run}`));
  await rows.nth(at(`Hana Hot ${run}`)).getByRole('link').first().click();
  await expect(page.getByTestId('lead-heat')).toContainText('Just asked');
  const help = page.getByTestId('call-helper');
  const script = help.locator('details').first();
  await expect(script).toHaveAttribute('open', '');
  await expect(script.locator('li').first()).not.toBeEmpty();
  await help.getByText('Quick answers').click();
  await expect(help.locator('dd').first()).toBeVisible();
  await help.getByLabel('How it went').selectOption('reached');
  await help.getByLabel('What was said').fill(`Wants them in June, says ${role}.`);
  await help.getByRole('button', { name: 'Save the call' }).click();
  await expect(page.getByText(`Call: spoke with them. Wants them in June, says ${role}.`)).toBeVisible();
  expect(sql(`select status || ' ' || (last_contact_at is not null) from app.lead where id = '${hot}'`)).toBe('contacted true');
}
async function inbox(page: Page, role: Role, run: string) {
  const mail = `mail.${run}@example.test`;
  sql(`select app.inbox_mail_in(jsonb_build_object('message_id', '<${run}@example.test>', 'from', '${mail}', 'to', 'hello@example.test', 'subject', 'Our caps', 'body', 'Can the caps come a week later?', 'received_at', now() - interval '2 hours')); select app.inbox_wait_fill()`);
  await page.goto('/staff/inbox');
  await page.getByRole('button', { name: new RegExp(`^mail\\.${run}`) }).click();
  await expect(page.getByRole('log')).toContainText('Can the caps come a week later?');
  await page.getByLabel(`Email to ${mail}`).fill(`Yes, a week later is fine, says ${role}.`);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('log')).toContainText(`says ${role}.`);
  await expect.poll(() => sql(`select count(*) from app.notification_outbox where to_address = '${mail}'`)).toBe('1');
}
async function chat(page: Page, role: Role, run: string) {
  const token = sql(`select app.chat_open('${JSON.stringify({ vid: randomUUID(), page: '/faq' })}') ->> 'token'`), name = `Vic ${run}`;
  sql(`select app.chat_contact('${token}', '${JSON.stringify({ name })}'); select app.chat_visitor_message('${token}', 'Do you print on aprons?'); select app.chat_handoff('${token}', 'asked for a person')`);
  await page.goto('/staff/chat');
  await page.getByRole('button', { name: new RegExp(name) }).click();
  await expect(page.getByRole('log')).toContainText('Do you print on aprons?');
  await page.getByLabel('Reply', { exact: true }).fill(`Yes, we do, says ${role}.`);
  await page.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.getByRole('log')).toContainText(`Yes, we do, says ${role}.`);
  await expect.poll(() => sql(`select count(*) from app.chat_message where body = 'Yes, we do, says ${role}.'`)).toBe('1');
}
async function document(page: Page, browser: Browser, role: Role, run: string) {
  const mail = `sign.${run}@example.test`, title = `Agreement ${run}`;
  await page.goto('/staff/documents');
  await page.getByLabel(/^PDF, up to/).setInputFiles({ name: 'agreement.pdf', mimeType: 'application/pdf', buffer: Buffer.from(await samplePdf()) });
  await page.getByLabel(/^Title/).fill(title);
  await page.getByLabel('Full name').fill('Sia Signer'); await page.getByLabel('Email').fill(mail);
  await page.getByRole('button', { name: 'Upload and find the places' }).click();
  await expect(page.getByText(/^Found \d+ places/)).toBeVisible();
  await page.getByRole('button', { name: 'Send to be signed' }).click();
  await expect(page.getByTestId('doc-next')).toContainText('Waiting for their signature');
  const to = /\/document\/[0-9a-f]{64}/.exec(sql(`select html from app.notification_outbox where to_address = '${mail}' and template = 'document_to_sign'`))![0];
  const g = await (await browser.newContext()).newPage();
  await g.goto(to);
  await expect(g.getByRole('heading', { level: 1 })).toHaveText(title);
  await expect(g.locator('[data-page] canvas').first()).toBeVisible();
  for (const f of await g.locator('#sg-fill ~ label input:not([type=checkbox])').all()) if (!(await f.inputValue())) await f.fill('12 Sample Street');
  await g.getByLabel(/^Your full name/).fill('Sia Signer'); await g.getByRole('checkbox').last().check();
  await g.getByRole('button', { name: 'Sign and finish' }).click();
  await expect(g.getByTestId('sign-done')).toBeVisible();
  await g.context().close();
  await page.reload();
  await expect(page.getByTestId('doc-next')).toContainText('Signed');
  expect(sql(`select count(*) from app.sign_doc_signer where email = '${mail}' and signed_at is not null`)).toBe('1');
}

// the tools each role has; the ones another test proves for that role are left out
const WORK: Record<Role, Array<(page: Page, role: Role, run: string, browser: Browser) => Promise<void>>> = {
  admin: [leads, inbox, chat, (p, r, n, b) => document(p, b, r, n)], sales: [leads, chat], support: [leads, inbox, (p, r, n, b) => document(p, b, r, n)],
  production: [leads, (p, r, n, b) => document(p, b, r, n)], finance: [leads, (p, r, n, b) => document(p, b, r, n)]
};
for (const role of Object.keys(WORK) as Role[]) test(`${role} works with every shared tool it has`, async ({ page, browser }) => {
  test.setTimeout(120_000);
  await signInAs(page, role);
  for (const [i, work] of WORK[role].entries()) await work(page, role, `${role}${i}${Date.now().toString(36)}`, browser);
  if (role !== 'production' && role !== 'finance') return;
  // customers are answered by Admin, Sales and Support: the two others are refused by the page and by the address behind it
  for (const path of ['/staff/inbox', '/staff/chat']) { await page.goto(path); await expect(page.getByRole('heading', { level: 1, name: 'We could not find that' })).toBeVisible(); await expect(page.getByText('No chats here.')).toHaveCount(0); }
  const nav = page.getByRole('navigation', { name: 'Staff' });
  await page.goto('/staff'); await expect(nav.locator('a[href="/staff/chat"], a[href="/staff/inbox"]')).toHaveCount(0);
  const list = await page.evaluate(async () => (await fetch('/api/staff/chat', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ action: 'inbox', status: 'open' }) })).json()) as { ok: boolean };
  expect(list.ok, 'the chats are not given').toBe(false);
});
