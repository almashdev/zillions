import { expect, test, type Page } from '@playwright/test';
import { checkPage, signInAs } from './helpers';

// Whole flows of the walk (REQ-035, REQ-036): the live price of the home page and the designer, a game won and claimed,
// a chat answered by staff, the guide search, and the staff panels that used to break while the page was still loading.
const decided = (page: Page) => page.addInitScript(() => localStorage.setItem('cookie_consent', 'essential'));

test('the price on the home page is the price in the designer', async ({ page }) => {
  await decided(page);
  await page.goto('/');
  await checkPage(page, 'home');
  for (const product of ['T-shirt', 'Hoodie', 'Crewneck', 'Hat', 'Tote bag']) {
    if (!page.url().endsWith('/')) await page.goto('/');
    const live = page.getByTestId('live-price');
    await live.getByRole('button', { name: product, exact: true }).click();
    await live.getByRole('button', { name: '100', exact: true }).click();
    const total = await live.getByTestId('live-total').innerText();
    expect(total).toMatch(/^\$\d/);
    await live.getByTestId('live-design').click();
    await expect(page).toHaveURL(/\/product\/.*qty=100/);
    await expect(page.getByRole('button', { name: `Add to Cart (${total})` }).first(), product).toBeVisible();
  }
});

test('a visitor wins a game and gets the code, once a day', async ({ page }) => {
  await decided(page);
  await page.addInitScript(() => sessionStorage.setItem('zil-views', '5'));
  const start = page.waitForResponse((r) => r.url().endsWith('/api/game'));
  await page.goto('/guides');
  const play = (await (await start).json()) as { ok: boolean; reason?: string };
  const game = page.locator('[data-ak-kind="game"]');
  if (!play.ok) { expect(play.reason).toBe('claimed'); await expect(game).toHaveCount(0); return; } // the other width claimed today's play from this address
  await expect(game).toBeVisible();
  // it starts as one line and opens only when asked, so it never covers the page by itself
  expect((await game.boundingBox())!.height, 'the offer is one small line').toBeLessThan(90);
  await game.getByRole('button', { name: 'Play', exact: true }).click();
  const small = page.viewportSize()!; await page.setViewportSize({ width: 812, height: 375 });
  await expect(game.getByRole('button', { name: /^(spin|reveal it|cup 1|heads|roll|\d+$)/i }).first(), 'sideways, the game is on the screen').toBeInViewport({ ratio: 1 });
  await page.setViewportSize(small);
  await game.getByRole('button', { name: /^(spin|reveal it|cup 1|heads|roll|\d+$)/i }).first().click();
  const send = game.getByRole('button', { name: 'Send my code' });
  await expect(send).toBeVisible({ timeout: 15_000 });
  await send.click();
  await expect(game.getByText('your first name')).toBeVisible();
  await game.getByLabel('First name').fill('Sam');
  await expect(game.getByText('your first name')).toHaveCount(0);
  await game.getByLabel('Email', { exact: true }).fill(`game.${Date.now()}@example.test`);
  await send.click();
  await expect(game.getByRole('heading', { name: 'Your code' })).toBeVisible();
  await expect(game.getByText(/^Z[A-Z0-9]{7}$/)).toBeVisible();
  await checkPage(page, 'game claimed');
});

test('a chat message is answered by staff and closed', async ({ page, browser }) => {
  await decided(page);
  await page.goto('/faq');
  await page.locator('.akch-launch').click();
  const box = page.locator('.akch-panel .akch-form');
  // a question the assistant cannot answer goes to a person by itself
  const asked = `Do you print on aprons? ${Date.now()}`;
  await box.locator('textarea').fill(asked);
  await box.getByRole('button', { name: 'Send' }).click();
  await expect(page.getByText('A team member will join soon.')).toBeVisible();
  const ctx = await browser.newContext({ viewport: page.viewportSize() });
  const staff = await ctx.newPage();
  await signInAs(staff, 'support');
  await staff.goto('/staff/chat');
  await staff.locator('.akch-list li button').first().click();
  const thread = staff.locator('.akch-thread');
  await expect(thread.getByText(asked)).toBeVisible();
  await thread.getByRole('button', { name: 'Take this chat' }).click();
  await thread.getByLabel('Reply').fill('Yes, send us your logo.');
  await thread.getByRole('button', { name: 'Send', exact: true }).click();
  await expect(page.locator('.akch-panel').getByText('Yes, send us your logo.')).toBeVisible({ timeout: 20_000 });
  await thread.getByRole('button', { name: 'Close', exact: true }).click();
  await expect(page.getByText('This chat is closed.')).toBeVisible({ timeout: 20_000 });
  await ctx.close();
});

test('the staff guide is short, folded and searchable', async ({ page }) => {
  await signInAs(page, 'admin');
  await page.goto('/staff/guides');
  const all = await page.locator('details.lr-guide').count();
  expect(all).toBeGreaterThan(3);
  await expect(page.locator('details.lr-guide[open]')).toHaveCount(0);
  expect(await page.evaluate(() => document.documentElement.scrollHeight), 'folded, the page is a few screens').toBeLessThan(5000);
  await page.getByLabel('Search this guide').fill('refund');
  await expect(page.locator('details.lr-guide[open]').first()).toBeVisible();
  expect(await page.locator('details.lr-guide').count()).toBeLessThan(all);
  await checkPage(page, 'guide search');
});

test('panels with tabs load without a React error on a slow phone', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`${page.url()} ${String(e).slice(0, 120)}`));
  await signInAs(page, 'admin');
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 6 });
  for (const path of ['/admin/lens', '/staff/chat', '/staff/visitors']) {
    await page.goto(path);
    await expect(page.locator('[role="tablist"]').first()).toBeVisible({ timeout: 20_000 });
  }
  expect(errors).toEqual([]);
});
