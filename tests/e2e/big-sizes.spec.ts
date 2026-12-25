import { expect, test } from '@playwright/test';
import { checkPage, signInAs } from './helpers';

// 2XL and larger add $3 a piece (REQ-046): said in the designer, on its own line in the price, and in the cart before checkout.
test('the designer and the cart show the extra for large sizes', async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem('cookie_consent', 'essential'));
  await page.goto('/catalog?type=hoodie');
  await page.locator('a[href^="/product/"]').first().click();
  await expect(page.getByTestId('big-sizes')).toHaveText(/2XL and larger: \$3\.00 more a piece/);
  await expect(page.getByTestId('size-extra')).toHaveCount(0);
  await page.getByLabel('2XL quantity').fill('5');
  await expect(page.getByTestId('size-extra')).toContainText('$15.00');
  await checkPage(page, 'designer with large sizes');
  await page.getByRole('button', { name: 'Add Text' }).first().click();
  await page.locator('button[data-bm=primary]').filter({ hasText: /Add to Cart/ }).click();
  await expect(page.getByText(/added to cart/i).first()).toBeVisible({ timeout: 30_000 });
  await page.goto('/cart');
  await expect(page.getByTestId('size-extra')).toHaveText(/incl\. \$15\.00 for 2XL and larger/);
  await checkPage(page, 'cart with large sizes');
});

test('a bundle request keeps the price of the day, and a changed one says so', async ({ page, request }) => {
  await page.goto('/bundles');
  await expect(page.getByTestId('bundle').filter({ hasText: 'Starter Team Pack' })).toContainText('$1,075.00');
  await expect(page.getByText('2XL and larger add $3.00 a piece')).toBeVisible();
  await checkPage(page, 'bundles');
  const base = test.info().project.use.baseURL!, stamp = Date.now();
  const ask = async (who: string, quantity: number) => {
    const shirts = { product_type: 't-shirt', quantity, method: 'screen_print', color_count: 2, stitch_count: 8000, thread_colors: 1, locations: ['front'], speed_tier: 'economy' };
    const hats = { product_type: 'hat-snapback', quantity: 25, method: 'embroidery', color_count: 1, stitch_count: 8000, thread_colors: 2, locations: ['left_chest'], speed_tier: 'economy' };
    const r = await request.post('/api/lead', { headers: { origin: base, 'sec-fetch-site': 'same-origin', 'x-real-ip': `198.51.100.${(stamp + quantity) % 250}` }, data: { kind: 'quote', name: who, email: `${who.toLowerCase().replace(/ /g, '-')}@example.test`, phone: '416 555 0142',
      message: 'Bundle asked for: starter-team (its price is on /bundles)\nItem 1', detail: { product_type: 't-shirt', quantity, items: [shirts, hats] } } });
    expect(r.status(), await r.text()).toBe(200);
  };
  await ask(`Bea Whole ${stamp}`, 25); await ask(`Cal Changed ${stamp}`, 500);
  await signInAs(page, 'sales');
  for (const [who, words] of [[`Bea Whole ${stamp}`, 'Starter Team Pack, $1,075.00 before tax (25 T-shirts, 25 hats)'], [`Cal Changed ${stamp}`, 'Starter Team Pack, with changes.']] as const) {
    await page.goto('/staff/leads');
    await page.getByRole('link', { name: new RegExp(who) }).first().click();
    await expect(page.getByText(words).first()).toBeVisible();
  }
});

test('a size the garment does not come in is refused, however it is written', async ({ page, request }) => {
  await page.goto('/catalog?type=hoodie');
  const slug = (await page.locator('a[href^="/product/"]').first().getAttribute('href'))!.split('/').pop()!;
  const { data } = await (await request.get(`/api/m/v1/shop/products/${slug}`)).json() as { data: { product: { id: string; variants: Array<{ color: string }> } } };
  const price = async (size: string) => (await request.post('/api/checkout/quote', { headers: { origin: test.info().project.use.baseURL!, 'sec-fetch-site': 'same-origin' },
    data: { province: 'ON', items: [{ productId: data.product.id, color: data.product.variants[0]!.color, sizeBreakdown: { [size]: 10 }, printMethod: 'embroidery', locations: ['front'], specs: { print_size: 'medium', stitch_count: 8000 }, speedTier: 'standard' }] } })).json() as Promise<{ ok: boolean; message?: string; lines?: Array<{ size_extra_cents: number }> }>;
  expect((await price('2XL')).lines![0]!.size_extra_cents).toBe(3000);
  expect((await price('M')).lines![0]!.size_extra_cents).toBe(0);
  const odd = await price('2 XL');
  expect(odd.ok).toBe(false); expect(odd.message).toContain('does not come in size 2 XL');
});
