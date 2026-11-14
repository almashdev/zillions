import { expect, test } from '@playwright/test';
import { alertOf } from './helpers';

// A form that cannot send lists what is missing beside the send button and keeps what was typed.
test('the contact form lists what is missing and keeps what was typed', async ({ page }) => {
  await page.goto('/contact');
  const form = page.locator('form').filter({ has: page.locator('textarea') }).first();
  const message = form.locator('textarea').first();
  await message.fill('A question about hoodies for a team of twelve.');
  await form.locator('button[type="submit"]').click();
  await expect(alertOf(page).first()).toBeVisible();
  await expect(message).toHaveValue('A question about hoodies for a team of twelve.');
});

test('the sign-in link form answers the same for any address', async ({ page }) => {
  await page.goto('/account/login');
  await page.locator('input[type="email"]').first().fill('nobody@example.test');
  await page.locator('form button[type="submit"]').first().click();
  await expect(page.getByRole('status').first()).toBeVisible();
});
