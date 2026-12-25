import { expect, test } from '@playwright/test';
import { checkPage } from './helpers';

// REQ-038: a customer signs in with an Almash account, signed out before, against the kit's fake hub.
test('the Almash login opens the account and goes to the page asked for', async ({ page }) => {
  await page.goto('/account/login?next=/account/profile');
  const button = page.getByTestId('almash-sign-in');
  await expect(button).toBeVisible();
  await checkPage(page, 'sign in with the Almash button');
  await button.click();
  await expect(page).toHaveURL(/\/account\/profile$/);
  await page.goto("/account/orders");
  await expect(page.getByRole("button", { name: "Sign out" })).toBeVisible();
});
test('a refusal is said in words above the form', async ({ page }) => {
  await page.goto('/account/login?almash=own_way_in');
  await expect(page.getByRole('status').filter({ hasText: 'use the email link' })).toBeVisible();
  await checkPage(page, 'sign in after a refusal');
  await page.goto('/account/login?almash=anything');
  await expect(page.getByText('anything')).toHaveCount(0);
});
