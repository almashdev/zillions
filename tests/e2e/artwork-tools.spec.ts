import { crc32, deflateSync } from 'node:zlib';
import { expect, test, type Page } from '@playwright/test';
import { checkPage } from './helpers';

// REQ-022: a logo on a white box loses the box in the designer, and the order keeps the changed picture and the original.
const SIZE = 120;
/** A black ring on white: the box around it is background, the hole in it is not reached from the edge. */
function whiteBox(): Buffer {
  const rows = Buffer.alloc(SIZE * (SIZE * 3 + 1), 255);
  for (let y = 0; y < SIZE; y++) { rows[y * (SIZE * 3 + 1)] = 0; for (let x = 0; x < SIZE; x++) { const r = Math.hypot(x - 60, y - 60); if (r < 36 && r > 18) rows.fill(0, y * (SIZE * 3 + 1) + 1 + x * 3, y * (SIZE * 3 + 1) + 4 + x * 3); } }
  const chunk = (type: string, data: Buffer) => { const body = Buffer.concat([Buffer.from(type), data]), size = Buffer.alloc(4), sum = Buffer.alloc(4); size.writeUInt32BE(data.length); sum.writeUInt32BE(crc32(body)); return Buffer.concat([size, body, sum]); };
  const head = Buffer.alloc(13); head.writeUInt32BE(SIZE, 0); head.writeUInt32BE(SIZE, 4); head.set([8, 2, 0, 0, 0], 8);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', head), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]);
}
const stage = (page: Page) => page.getByTestId('design-stage');
const painted = (page: Page) => stage(page).evaluate((el) => { const c = el.querySelector('canvas')!, d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]! > 0) n++; return n; });

test('a white box is removed, comes back with undo, and the changed picture goes in the cart with the original', async ({ page }) => {
  test.setTimeout(90_000);
  const broken: string[] = []; page.on('console', (m) => { if (m.type() === 'error') broken.push(m.text()); });
  await page.context().setExtraHTTPHeaders({ 'x-real-ip': `192.0.2.${Date.now() % 250}` });
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'essential'));
  await page.goto('/catalog');
  await page.goto((await page.locator('main a[href^="/product/"]').first().getAttribute('href'))!);
  await expect(page.getByText('Your design prints inside the dashed box')).toBeVisible();
  await page.getByLabel('Upload your design').setInputFiles({ name: 'logo.png', mimeType: 'image/png', buffer: whiteBox() });

  const tools = page.getByRole('group', { name: 'Picture tools' }), remove = tools.getByRole('button', { name: 'Remove background' });
  await expect(tools).toBeVisible();
  await expect.poll(() => painted(page)).toBeGreaterThan(1000);
  const whole = await painted(page);
  await tools.getByRole('button', { name: 'Remove the white background' }).click();
  await expect(remove).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => painted(page)).toBeLessThan(whole * 0.8);
  const ring = await painted(page);
  await tools.getByLabel('Also inside the letters').check();
  await expect.poll(() => painted(page)).toBeLessThan(ring);
  await checkPage(page, 'designer with the picture tools');

  await page.getByRole('group', { name: 'Change the design' }).getByRole('button', { name: 'Undo' }).click();
  await page.getByRole('group', { name: 'Change the design' }).getByRole('button', { name: 'Undo' }).click();
  await expect.poll(() => painted(page)).toBeGreaterThan(whole * 0.7);   // nothing is picked now, so the handles around the picture are gone

  // tap the picture again: the tools open, and trim and one colour work on it
  const box = (await stage(page).boundingBox())!, at = await stage(page).evaluate((el) => { const c = el.querySelector('canvas')!, d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data; let x = 0, y = 0, n = 0; for (let i = 0; i < d.length / 4; i++) if (d[i * 4 + 3]! > 0) { x += i % c.width; y += Math.floor(i / c.width); n++; } return { x: x / n / c.width, y: y / n / c.height }; });
  await stage(page).click({ position: { x: box.width * at.x, y: box.height * at.y } });
  await remove.click();
  await expect(remove).toHaveAttribute('aria-pressed', 'true');
  await tools.getByRole('button', { name: 'Trim' }).click();
  await expect(tools.getByRole('button', { name: 'Trim' })).toHaveAttribute('aria-pressed', 'true');
  await tools.getByRole('button', { name: 'One colour' }).click();
  await expect(tools.getByRole('button', { name: 'One colour' })).toHaveAttribute('aria-pressed', 'true');

  await page.locator('button[data-bm=primary]').filter({ hasText: /Add to Cart/ }).click();
  await expect(page.getByText(/added to cart/i)).toBeVisible();
  const files = await page.evaluate(() => { for (const v of Object.values(localStorage)) { const m = /"files":(\[[^\]]*\])/.exec(String(v)); if (m) return JSON.parse(m[1]!) as string[]; } return []; });
  expect(files.map((f) => f.split('/')[2])).toEqual(['renders', 'designs']);
  for (const f of files) expect((await page.request.get(f)).status()).toBe(200);
  await page.goto('/cart');
  await expect.poll(() => page.locator('figure img').first().evaluate((e: HTMLImageElement) => e.naturalWidth)).toBe(1000);
  expect(broken.filter((b) => /Content Security Policy|Refused to/i.test(b))).toEqual([]);
});
