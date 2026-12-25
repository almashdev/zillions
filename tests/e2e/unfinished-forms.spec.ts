import { spawnSync } from 'node:child_process';
import { expect, test } from '@playwright/test';
import { checkPage, signInAs } from './helpers';

// REQ-045: a contact left in a form that was not sent is a lead with a To do; sending it later leaves one lead.
const DB = `${(process.env.ZIL_PGURL ?? '').replace(/\/[^/]*$/, '')}/${process.env.ZIL_E2E_DB ?? 'zillions_e2e'}`;
const sql = (q: string) => { const r = spawnSync('psql', ['-X', '-q', '-At', DB, '-c', q], { encoding: 'utf8' }); return r.stdout.trim(); };

test('a quote form left unfinished reaches Sales, and sending it later makes it the request', async ({ page, browser }) => {
  test.setTimeout(90_000);
  const email = `half-${Date.now()}@example.test`, rows = () => sql(`select count(*) from app.lead_capture where email = '${email}'`);
  const context = await browser.newContext({ extraHTTPHeaders: { 'x-real-ip': `198.51.100.${Date.now() % 250}` }, viewport: test.info().project.use.viewport }), visitor = await context.newPage();
  await visitor.goto('/quote', { waitUntil: 'networkidle' });
  await visitor.getByLabel('Name *').fill('Hanna Half');
  await visitor.getByLabel('Email *').fill('hanna');
  await visitor.getByLabel('Phone').first().focus();
  await visitor.waitForTimeout(1500);
  expect(sql(`select count(*) from app.lead_capture where name = 'Hanna Half' and email is null`), 'half an address is not kept').toBe('0');
  await visitor.getByLabel('Email *').fill(email);
  await visitor.getByLabel('Phone').first().focus();
  await expect.poll(rows).toBe('1');
  sql(`select app.lead_follow(now() + interval '11 minutes')`); sql(`select app.lead_follow(now() + interval '60 minutes')`);

  await signInAs(page, 'sales');
  await expect(page.getByRole('link', { name: /Contact a new lead: Hanna Half/ }).first()).toBeVisible();
  await page.goto(`/staff/leads/${sql(`select id from app.lead where email = '${email}'`)}`);
  await expect(page.getByText('Unfinished quote request, new')).toBeVisible();
  await expect(page.getByTestId('lead-unfinished')).toContainText('on /quote');
  await checkPage(page, 'an unfinished lead');

  await visitor.getByRole('button', { name: /Submit Quote Request/i }).click();
  await expect(visitor.getByRole('heading', { name: 'Quote Sent!' })).toBeVisible();
  await expect.poll(() => sql(`select count(*) from app.lead_capture where email = '${email}' and sent_at is null`)).toBe('0');
  expect(sql(`select string_agg(source || ' ' || status, ',') from app.lead where email = '${email}'`)).toBe('website new');
  expect(sql(`select count(*) from app.todo where source like 'lead:%' and title like '%Hanna Half%' and done_at is null`)).toBe('0');
  await context.close();
});

test('with "only what is needed" nothing unsent is kept', async ({ page }) => {
  const email = `quiet-${Date.now()}@example.test`;
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'essential'));
  await page.goto('/contact', { waitUntil: 'networkidle' });
  await page.getByLabel('Email *').fill(email);
  await page.getByLabel('Phone').first().focus();
  await page.waitForTimeout(1500);
  expect(sql(`select count(*) from app.lead_capture where email = '${email}'`)).toBe('0');
});
