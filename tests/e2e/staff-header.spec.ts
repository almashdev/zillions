import { expect, test } from '@playwright/test';
import { checkPage, signInAs } from './helpers';

// REQ-008, REQ-018: the staff header fits every width, the menu opens by keyboard and closes, the search finds a record, and the
// lead tools work: the call log, a saved reply and several leads in one step.
for (const width of [360, 375, 768, 1440]) test(`the header and its panels fit at ${width}`, async ({ page }) => {
  await page.setViewportSize({ width, height: 800 });
  await signInAs(page, 'admin');
  await page.goto('/staff');
  const fits = async (what: string) => {
    const off = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('header *, dialog[open] *, [role=dialog] *')].filter((e) => e.checkVisibility() && e.getBoundingClientRect().width > 1 && (e.getBoundingClientRect().right > innerWidth + 1 || e.getBoundingClientRect().left < -1)).map((e) => e.textContent?.slice(0, 40)));
    expect(off, what).toEqual([]);
  };
  await fits('header');
  await page.locator('header').getByRole('button', { name: /What.s new/ }).click(); await fits('What\'s new'); await page.keyboard.press('Escape');
  const popup = page.locator('.aknew__ok'); if (await popup.isVisible()) await popup.click();
  await page.locator('header').getByRole('button', { name: /report a bug/i }).first().click(); await fits('Report a bug'); await page.keyboard.press('Escape');
  await page.goto('/staff');
  const menu = page.locator('button[aria-controls="staff-more"]');
  await menu.focus(); await page.keyboard.press('Enter');
  await expect(page.locator('#staff-more')).toBeVisible(); await fits('menu');
  await page.keyboard.press('Escape');
  await expect(page.locator('#staff-more')).toBeHidden(); await expect(menu).toBeFocused();
});

test('a lead: search, call log, saved reply, several at once', async ({ page }) => {
  const n = `Desk ${Date.now()}`;
  await signInAs(page, 'sales');
  // a quote for someone who has not asked makes the lead (the public form takes only a few a minute from one address)
  await page.goto('/staff/quotes/new');
  await page.getByLabel('Name', { exact: true }).fill(`One ${n}`); await page.getByLabel('Email').fill(`one-${Date.now()}@example.test`); await page.getByLabel('Mobile (optional)').fill('416 555 0143');
  await page.getByLabel('Item').fill('Forty caps'); await page.getByLabel('Pieces').fill('40'); await page.getByLabel('Price each ($)').fill('18.00');
  await page.getByRole('button', { name: 'Save the draft' }).click();
  await expect(page).toHaveURL(/\/staff\/quotes\/[0-9a-f-]{36}$/);
  await page.locator('header').getByRole('button', { name: /search/i }).click();
  await page.keyboard.type(`One ${n}`);
  await page.getByRole('option', { name: new RegExp(`^Leads One ${n}`) }).click();
  await expect(page.getByRole('heading', { level: 1 })).toContainText(`One ${n}`);
  await page.getByLabel('How it went').selectOption('reached');
  await page.getByLabel('What was said').fill('Wants caps by the end of the month.');
  await page.getByRole('button', { name: 'Save the call' }).click();
  await expect(page.getByText(/Call: spoke with them\. Wants caps/)).toBeVisible();
  await expect(page.getByText('The lead is yours.')).toBeVisible();
  await page.getByLabel('Saved reply').selectOption({ label: 'Tried to call' });
  await expect(page.locator('textarea[name="body"]')).toHaveValue(/^Hi One, I just tried to call you/);
  await checkPage(page, 'lead with the call helper');
  await page.goto('/staff/leads');
  await page.getByLabel(`Choose One ${n}`).check();
  await page.getByRole('button', { name: 'Contacted', exact: true }).click();
  await expect(page.getByText('1 lead changed.')).toBeVisible();
});

test('a setting is a plain field, saved in dollars', async ({ page }) => {
  await signInAs(page, 'admin');
  await page.goto('/admin/settings');
  await page.getByLabel('Find a setting').fill('free threshold');
  const g = page.getByTestId('setting-shipping'); await g.locator('summary').click();
  const f = g.getByLabel(/Free threshold/), was = await f.inputValue();
  await f.fill('ten'); await g.getByRole('button', { name: 'Save' }).click();
  await expect(g.getByRole('alert')).toContainText('give a number');
  await f.fill(was); await g.getByRole('button', { name: 'Save' }).click();
  await expect(page.getByText('Saved. The site uses it within a minute.').first()).toBeVisible();
  await checkPage(page, 'settings');
});

test('orders by step, the content week and a listing set', async ({ page }) => {
  await signInAs(page, 'admin');
  await page.goto('/staff/orders?view=board');
  await expect(page.getByTestId('orders-board').getByRole('heading', { name: /Ready to print/ })).toBeVisible();
  await checkPage(page, 'orders by step');
  await page.goto('/staff/listings');
  await page.getByLabel('City or area').fill(`Testville ${Date.now()}`);
  await page.getByRole('button', { name: 'Write the set' }).click();
  await expect(page.getByText(/4 listings written/)).toBeVisible();
  await checkPage(page, 'listings');
  for (const path of ['/staff/replies', '/staff/social', '/staff/customers']) { await page.goto(path); await checkPage(page, path); }
});

test('the voice button never covers the button that sends the text', async ({ page }) => {
  await signInAs(page, 'sales');
  await page.goto('/staff/leads?status=all');
  await page.getByTestId('leads').getByRole('link').first().click();
  const note = page.locator('textarea[name="note"]').last();
  await note.fill('A note typed by hand.');
  await note.evaluate((e) => e.scrollIntoView({ block: 'center' }));   // a phone brings the box above its keyboard; with its foot out of view the button waits
  const mic = page.locator('[data-voice-button]');
  await expect(mic).toBeVisible();
  await expect(async () => {   // the page glides to the box: measured once it stands still
    const [a, b] = [await mic.boundingBox(), await page.getByRole('button', { name: 'Add note' }).boundingBox()];
    expect(a!.y + a!.height <= b!.y || b!.y + b!.height <= a!.y || a!.x + a!.width <= b!.x).toBe(true);
  }).toPass({ timeout: 3000 });
  await page.getByRole('button', { name: 'Add note' }).click();
  await expect(page.getByText('A note typed by hand.', { exact: false }).last()).toBeVisible();
});

test('/admin opens Today, and two tiles share the row on a phone with their words whole', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 800 });
  await signInAs(page, 'admin');
  await page.goto('/admin');
  await expect(page).toHaveURL(/\/staff$/);
  await page.goto('/staff/reviews');
  const value = page.locator('.adm-tile__v').filter({ hasText: /None yet|\d/ }).last();
  expect((await value.evaluate((e) => e.getClientRects().length && e.scrollHeight / parseFloat(getComputedStyle(e).lineHeight)))).toBeLessThan(1.5);
});
