import { test } from '@playwright/test';
import { fitsPhone, ROLES, signInAs } from './helpers';

// Ported from the reference platform's Release 46 ("on mobile the text goes off the sides"). At 375 and 320 px, as every role: each
// staff page has no sideways scroll and the menu's labels stay on the screen; the public pages with forms do too.
// Phone project only (playwright.config.ts ignores this file on the desktop project: the widths are the point).
const STAFF = ['/staff', '/staff/orders', '/staff/leads', '/staff/quotes', '/staff/customers', '/staff/visitors', '/staff/alerts', '/staff/reports', '/staff/reviews', '/staff/guides', '/staff/academy'];
const ADMIN = ['/admin/settings', '/admin/academy', '/admin/deck', '/admin/seo', '/admin/ops', '/admin/self-healing', '/admin/audit'];
const PUBLIC = ['/', '/catalog', '/quote', '/cart', '/checkout', '/contact', '/account/login'];

for (const role of ROLES) {
  test(`phone widths as ${role}: every portal page fits 375 and 320`, async ({ page }) => {
    test.setTimeout(180_000);
    await signInAs(page, role);
    for (const width of [375, 320]) {
      await page.setViewportSize({ width, height: 740 });
      for (const path of [...STAFF, ...(role === 'admin' ? ADMIN : [])]) {
        await page.goto(path);
        await fitsPhone(page, `${role} ${path} at ${width}`);
      }
    }
  });
}

test('phone widths: the public pages with forms fit 375 and 320', async ({ page }) => {
  test.setTimeout(120_000);
  for (const width of [375, 320]) {
    await page.setViewportSize({ width, height: 740 });
    for (const path of PUBLIC) {
      await page.goto(path);
      await fitsPhone(page, `${path} at ${width}`);
    }
  }
});
