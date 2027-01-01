import { expect, test } from '@playwright/test';
import { checkPage } from './helpers';

// Every public page family, at 375 and 1440 (the two projects), with the page rules of helpers.checkPage.
const PAGES = ['/', '/catalog', '/quote', '/contact', '/about', '/faq', '/terms', '/privacy', '/bundles', '/services', '/for-print-shops', '/print-shops', '/blog', '/careers', '/how-it-works', '/guides', '/cancellations', '/reviews', '/cost', '/custom', '/shipping', '/cart', '/account/login',
  '/cost/custom-t-shirts/screen-printing/24', '/custom/t-shirts', '/custom/t-shirts/toronto', '/shipping/toronto'];

for (const path of PAGES) {
  test(`public page ${path}`, async ({ page }) => {
    const res = await page.goto(path);
    expect(res?.status(), `${path} answers 200`).toBe(200);
    await checkPage(page, path);
  });
}

test('a product page opens from the catalogue', async ({ page }) => {
  await page.goto('/catalog');
  const first = page.locator('a[href^="/product/"]').first();
  await expect(first).toBeVisible();
  await first.click();
  await expect(page).toHaveURL(/\/product\//);
  await checkPage(page, 'product page');
});

test('pick a kind on the home page: our pick opens in the colour shown, ready to design', async ({ page }) => {
  await page.goto('/');
  const kind = page.locator('a[href^="/product/our-pick-hoodie"]').filter({ hasText: 'from' }).first();
  await kind.click();
  await expect(page).toHaveURL(/\/product\/our-pick-hoodie\?color=/);
  await expect(page.locator('h1')).toHaveText('Custom Hoodie, our pick');
  await checkPage(page, 'our pick');
  await page.getByRole('link', { name: 'Choose the brand yourself' }).click();
  await expect(page).toHaveURL(/type=hoodie/);
});

test('a missing page answers 404 with a way back', async ({ page }) => {
  const res = await page.goto('/no-such-page-here');
  expect(res?.status()).toBe(404);
  await expect(page.locator('h1')).toHaveCount(1);
  await expect(page.locator('a[href="/"]').first()).toBeVisible();
  await expect(page.locator('header')).toHaveCount(1); await expect(page.locator('footer')).toHaveCount(1); await expect(page.locator('main')).toHaveCount(1);
});

test('private pages are closed to search engines and to visitors', async ({ request }) => {
  for (const path of ['/staff', '/admin/settings', '/account/orders']) {
    const r = await request.get(path, { maxRedirects: 0 });
    expect([302, 303, 307, 308, 401, 404], `${path} does not open`).toContain(r.status());
    expect(r.headers()['x-robots-tag'] ?? '', `${path} is noindex`).toContain('noindex');
  }
  const robots = await (await request.get('/robots.txt')).text();
  for (const closed of ['/staff', '/admin', '/api', '/internal']) expect(robots).toContain(`Disallow: ${closed}`);
});

test('public pages may be kept at the edge, private ones never', async ({ request }) => {
  expect((await request.get('/')).headers()['cdn-cache-control']).toContain('stale-if-error');
  expect((await request.get('/cart')).headers()['cdn-cache-control']).toBeUndefined();
  expect((await request.get('/api/health')).headers()['cdn-cache-control']).toBeUndefined();
});

test('search opens with the slash key and finds a page', async ({ page }) => {
  await page.goto('/');
  // the key works once the page's script has started: press again until it has
  await expect(async () => { await page.locator('body').press('/'); await expect(page.getByTestId('site-search-dialog')).toBeVisible({ timeout: 1000 }); }).toPass();
  await page.getByRole('combobox').fill('reviews');
  await expect(page.getByRole('dialog').getByText('Customer Reviews of Zillions Orders').first()).toBeVisible();
});

test('live chat opens, and a request for a person waits for staff', async ({ page }) => {
  await page.goto('/faq');
  await page.locator('.akch-launch').click();
  await expect(page.getByRole('dialog', { name: 'Chat with Zillions' })).toBeVisible();
  await page.getByRole('button', { name: 'Talk to a person' }).click();
  await expect(page.getByText('A team member will join soon.')).toBeVisible();
  await checkPage(page, 'chat open');
});

test('live chat: words that did not go out go back to the box, and only a real contact is kept', async ({ page }) => {
  await page.goto('/faq');
  await page.locator('.akch-launch').click();
  const panel = page.getByRole('dialog', { name: 'Chat with Zillions' }), box = panel.getByLabel('Your message'), send = panel.getByRole('button', { name: 'Send' });
  await page.route('**/api/chat', (r) => (r.request().postDataJSON().action === 'send' ? r.abort() : r.continue()));
  await box.fill('do you have hoodies?'); await send.click();
  await expect(panel.getByText('Your message did not send.')).toBeVisible();
  await expect(box).toHaveValue('do you have hoodies?');
  await expect(panel.locator('.akch-msg--me')).toHaveCount(0);
  await page.unroute('**/api/chat');
  await page.waitForTimeout(600); // a person reads that line first: a press within half a second is a double press and sends nothing (kit ui/one-press)
  await send.click();
  await expect(panel.getByText('Custom hoodies', { exact: true })).toBeVisible();
  await expect(panel.locator('.akch-msg--me')).toHaveCount(1);
  const contact = panel.getByLabel(/in case we get cut off/);
  await contact.fill('call me later'); await panel.getByRole('button', { name: 'Save' }).click();
  await expect(panel.getByText('That did not look like')).toBeVisible();
  await contact.fill('sam.chat@example.test'); await panel.getByRole('button', { name: 'Save' }).click();
  await expect(contact).toHaveCount(0);
  await panel.getByRole('button', { name: 'Talk to a person' }).click();
  await expect(panel.getByText('If you leave, we answer you at the email or phone you gave us.')).toBeVisible();
});

test('what is typed before the page is ready stays, and the form knows it', async ({ page }) => {
  let go = () => {}; const ready = new Promise<void>((r) => { go = r; });
  await page.route('**/_next/static/chunks/*.js', async (route) => { await ready; await route.continue(); });
  await page.goto('/contact', { waitUntil: 'commit' });
  const name = page.locator('main form').getByLabel(/name/i).first();
  await name.fill('Ada Example');
  go();
  await page.waitForFunction(() => Object.keys(document.querySelector('main form input') ?? {}).some((k) => k.startsWith('__reactProps')));
  await page.waitForTimeout(600);
  // the next change draws the form again: a field it does not know about would be emptied here
  await page.locator('main form').getByLabel(/email/i).first().fill('ada@example.test');
  await page.waitForTimeout(300);
  await expect(name).toHaveValue('Ada Example');
});

test('email addresses are marked so that Cloudflare leaves the page as React sent it', async ({ request }) => {
  for (const path of ['/', '/contact', '/privacy']) {
    const html = (await (await request.get(path)).text()).replace(/<script\b[\s\S]*?<\/script>/g, '');
    const kept = html.replace(/<!--email_off-->[\s\S]*?<!--\/email_off-->/g, '').replace(/<head>[\s\S]*?<\/head>/, '');
    expect(html, `${path} shows an address`).toMatch(/mailto:[^"]+@/);
    expect(kept, `${path} has an address outside the marks`).not.toMatch(/[\w.+-]+@[\w-]+\.\w/);
  }
});

test('the blog lists its guides and one opens', async ({ page }) => {
  await page.goto('/blog');
  const guides = page.locator('main h2 a[href^="/blog/"]');
  expect(await guides.count()).toBeGreaterThanOrEqual(4);
  await guides.first().click();
  await expect(page).toHaveURL(/\/blog\/.+/);
  await checkPage(page, 'blog guide');
});
