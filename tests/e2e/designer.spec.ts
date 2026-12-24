import { spawnSync } from 'node:child_process';
import { expect, test, type Page } from '@playwright/test';
import { checkPage, signInAs } from './helpers';

// REQ-036: the shopper designs on the real garment, front and back, in the chosen colour. Words on the front and a picture on
// the back stay on their own sides, are both priced, both show in the cart, and the order keeps the files of both.
const DB = `${(process.env.ZIL_PGURL ?? '').replace(/\/[^/]*$/, '')}/${process.env.ZIL_E2E_DB ?? 'zillions_e2e'}`;
const sql = (q: string) => { const r = spawnSync('psql', ['-X', '-q', '-At', DB, '-c', q], { encoding: 'utf8' }); if (r.status !== 0) throw new Error(r.stderr); return r.stdout.trim(); };
const productOf = (style: string) => sql(`select slug from zil.products where sanmar_style = '${style}'`);
const LOGO = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAoAAAAKCAIAAAACUFjqAAAAEklEQVR42mM4w8CABzGMSjMAAGA9PIFGh3vGAAAAAElFTkSuQmCC', 'base64');
const stage = (page: Page) => page.getByTestId('design-stage');
const open = async (page: Page, style: string) => {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'essential'));
  await page.goto(`/product/${productOf(style)}`);
  await expect(stage(page).locator('canvas').first()).toBeVisible();
  await expect(page.getByText('Your design prints inside the dashed box')).toBeVisible();
};
/** How many pixels of the artwork layer are painted. */
const painted = (page: Page) => stage(page).evaluate((el) => { const c = el.querySelector('canvas')!; const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]! > 0) n++; return n; });

test('text on the front and a picture on the back are priced, kept on their sides and saved with the order', async ({ page }) => {
  test.setTimeout(120_000);
  const away: string[] = []; page.on('request', (r) => { if (!/^(http:\/\/127\.0\.0\.1|data:|blob:)/.test(r.url())) away.push(r.url()); });
  const broken: string[] = []; page.on('console', (m) => { if (m.type() === 'error') broken.push(m.text()); });
  await page.context().setExtraHTTPHeaders({ 'x-real-ip': `198.51.100.${Date.now() % 250}` });
  await open(page, 'PC61');
  const side = page.getByRole('group', { name: 'Side to design' }), cart = page.locator('button[data-bm=primary]').filter({ hasText: /Add to Cart/ });
  await expect(side.getByRole('button', { name: 'Front' })).toHaveAttribute('aria-pressed', 'true');
  await expect(stage(page).locator('svg')).toHaveAttribute('data-side', 'front');
  await expect(cart).toBeDisabled();

  // words on the front
  await page.getByLabel('Text', { exact: true }).fill('Maple Runners');
  await page.getByRole('button', { name: 'Add Text' }).click();
  await expect(page.getByTestId('printed-on')).toContainText('Printed on: Front');
  const onFront = await painted(page); expect(onFront).toBeGreaterThan(200);
  const one = await cart.innerText();

  // the back starts empty, and takes the picture
  await side.getByRole('button', { name: 'Back' }).click();
  await expect(stage(page).locator('svg')).toHaveAttribute('data-side', 'back');
  await expect.poll(() => painted(page)).toBe(0);
  await page.getByLabel('Upload your design').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: LOGO });
  await expect(page.getByTestId('printed-on')).toContainText('Printed on: Front and Back');
  await expect(page.getByText('logo.png')).toBeVisible();
  expect(await cart.innerText(), 'the second side is priced').not.toBe(one);
  await checkPage(page, 'designer');

  // each side keeps its own art, and the garment takes the colour
  await page.getByRole('button', { name: 'Navy', exact: true }).click();
  await expect(stage(page).locator('svg')).toHaveAttribute('data-colour', /#1B2A4A/i);
  await side.getByRole('button', { name: 'Front' }).click();
  await expect.poll(() => painted(page)).toBeGreaterThan(200);
  // the words were black on white: on navy they turn white
  const brightest = () => stage(page).evaluate((el) => { const c = el.querySelector('canvas')!; const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; let m = 0; for (let i = 0; i < d.length; i += 4) if (d[i + 3] === 255) m = Math.max(m, d[i + 1]!); return m; });
  await expect.poll(brightest).toBeGreaterThan(240);
  await cart.click();
  await expect(page.getByText(/added to cart/i)).toBeVisible();

  await page.goto('/cart');
  const pictures = page.locator('figure img');
  await expect(pictures).toHaveCount(2);
  for (const i of [0, 1]) await expect.poll(() => pictures.nth(i).evaluate((e: HTMLImageElement) => e.naturalWidth)).toBe(1000);
  await expect(page.locator('figcaption')).toHaveText(['front', 'back']);
  await checkPage(page, 'cart with both sides');

  await page.goto('/checkout');
  const email = `dora-${Date.now()}@example.test`;
  for (const [k, v] of Object.entries({ name: 'Dora Designer', email, line1: '1 Bill St', city: 'Ottawa', postal_code: 'K1A 0B1' })) await page.locator(`[name=${k}]`).fill(v);
  await page.locator('button[type=submit]').last().click();
  await expect(page).toHaveURL(/\/checkout\/test-pay/);
  const [order, sides, where] = sql(`select o.id || '|' || (i.specs -> 'sides') || '|' || array_to_string(i.locations, ',') from zil.orders o join zil.customers c on c.id = o.customer_id join zil.order_items i on i.order_id = o.id where c.email = '${email}'`).split('|') as [string, string, string];
  const kept = JSON.parse(sides) as Array<{ location: string; files: string[]; render: string }>;
  expect(where).toBe('front,back');
  expect(kept.map((s) => [s.location, s.files.length, !!s.render])).toEqual([['front', 1, true], ['back', 1, true]]);
  expect(new Set(kept.flatMap((s) => [...s.files, s.render])).size, 'four different files').toBe(4);

  // staff open each one
  await signInAs(page, 'admin');
  await page.goto(`/staff/orders/${order}`);
  for (const name of ['Artwork, front', 'Mock-up, front', 'Artwork, back', 'Mock-up, back']) {
    const href = await page.getByRole('link', { name, exact: true }).getAttribute('href');
    expect((await page.request.get(href!)).status(), name).toBe(200);
  }
  expect(away, 'no request leaves our own site').toEqual([]);
  expect(broken.filter((b) => /Content Security Policy|Refused to/i.test(b))).toEqual([]);
});

test('undo, delete and layers work, a file a browser cannot draw gets a card, and line clipart is never blank', async ({ page }) => {
  await page.context().setExtraHTTPHeaders({ 'x-real-ip': `203.0.113.${Date.now() % 250}` });
  await open(page, 'C112');
  await expect(stage(page).locator('svg')).toHaveAttribute('data-side', 'front');
  const tool = (name: string) => page.getByRole('group', { name: 'Change the design' }).getByRole('button', { name });
  await page.getByRole('button', { name: 'Add Arrow' }).click();
  await expect.poll(() => painted(page)).toBeGreaterThan(60);
  await tool('Delete').click();
  await expect.poll(() => painted(page)).toBe(0);
  await expect(page.getByTestId('printed-on')).toContainText('one side');
  await tool('Undo').click();
  await expect(page.getByTestId('printed-on')).toContainText('Printed on');
  await expect.poll(() => painted(page)).toBeGreaterThan(60);
  await page.getByLabel('Upload your design').setInputFiles({ name: 'team-logo.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4\n%%EOF\n') });
  await expect(page.getByRole('button', { name: 'Remove team-logo.pdf' })).toBeVisible();
  await expect.poll(() => painted(page)).toBeGreaterThan(1500);
  await tool('To back').click(); await tool('Centre').click();
  await page.getByRole('button', { name: 'Remove team-logo.pdf' }).click();
  await expect(page.getByRole('button', { name: 'Remove team-logo.pdf' })).toHaveCount(0);
});

test('the catalogue shows the garment of every product in its colour', async ({ page }) => {
  await page.goto('/catalog');
  const cards = page.locator('main a[href^="/product/"]'), n = await cards.count();
  expect(n).toBeGreaterThan(5);
  await expect(page.locator('main a[href^="/product/"] svg[data-garment]')).toHaveCount(n);
});
