import { expect, test } from '@playwright/test';
import { checkPage, signInAs } from './helpers';

// The staff portal through the hub sign-in (the kit's fake hub): a lead made by the public form reaches staff without a
// reload, a staff member takes it and texts the person through the shared line (test adapter).
test('a lead reaches staff, is taken and texted', async ({ page, request }) => {
  const stamp = Date.now();
  const lead = await request.post('/api/lead', { headers: { origin: test.info().project.use.baseURL!, 'sec-fetch-site': 'same-origin' },
    data: { kind: 'contact', name: `Edie Example ${stamp}`, email: `edie-${stamp}@example.test`, phone: '416 555 0142', message: 'Do you print on tote bags? I need forty for an event.' } });
  expect(lead.ok()).toBe(true);
  await signInAs(page, 'sales');
  await page.goto('/staff/leads');
  await checkPage(page, 'leads list');
  await page.getByRole('link', { name: new RegExp(`Edie Example ${stamp}`) }).first().click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(`Edie Example ${stamp}`);
  await page.getByRole('button', { name: 'Take this lead' }).click();
  await expect(page.getByText('The lead is yours.')).toBeVisible();
  await page.locator('textarea[name="body"]').fill('Yes, we print tote bags. Your quote is on its way.');
  await page.getByRole('button', { name: 'Send text' }).click();
  await expect(page.getByText('The text is on its way.')).toBeVisible();
  await checkPage(page, 'lead detail');
});

test('a role sees only what it may: sales cannot open Admin, an admin can', async ({ page }) => {
  await signInAs(page, 'sales');
  await page.goto('/admin/settings');
  await expect(page).toHaveURL(/\/staff$/);
  await expect(page.getByRole('navigation', { name: 'Staff' }).getByRole('link', { name: 'Settings' })).toHaveCount(0);
  await signInAs(page, 'admin');
  for (const path of ['/admin/settings', '/admin/seo', '/admin/ops', '/admin/self-healing', '/admin/audit']) { await page.goto(path); await checkPage(page, path); }
});

test('signing out ends the session', async ({ page }) => {
  await signInAs(page, 'support');
  if (!(await page.getByRole('button', { name: 'Sign out' }).isVisible())) await page.getByRole('button', { name: 'Menu' }).click(); // on a phone it is in the menu
  await page.getByRole('button', { name: 'Sign out' }).click();
  await expect(page).toHaveURL(/\/$/);
  // the portal now asks for a sign-in again (a plain goto would follow it through the fake hub, which signs in at once)
  const r = await page.request.get('/staff', { maxRedirects: 0 });
  expect(r.status()).toBeGreaterThanOrEqual(300);
  expect(r.headers().location ?? '').toContain('/sso/start');
});

test('the emergency sign-in does not exist unless it is switched on for the server', async ({ request }) => {
  expect((await request.get('/staff/break-glass')).status()).toBe(404);
});
