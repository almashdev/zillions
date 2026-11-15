import { expect, test } from '@playwright/test';
import { checkPage, linksOf, ROLES, signInAs } from './helpers';

// Crawl as every role: sign in as each staff role, follow every link of the portal from Today, and hold every page to
// the page rules (one h1, no sideways scroll, no error screen, accessibility). A site-wide fix is checked on every page
// of every role, not on a sample. Visitors get the same crawl over the public site from the home page.
const PORTAL = /^\/(staff|admin)(\/|$)/;
const SKIP = /^\/staff\/(no-access|break-glass)/;

for (const role of ROLES) {
  test(`crawl the portal as ${role}`, async ({ page }) => {
    test.setTimeout(240_000);
    await signInAs(page, role);
    const seen = new Set<string>(), queue = ['/staff'];
    while (queue.length > 0 && seen.size < 60) {
      const path = queue.shift()!;
      if (seen.has(path) || SKIP.test(path)) continue;
      seen.add(path);
      const res = await page.goto(path);
      expect(res?.status() ?? 0, `${role} ${path} answers`).toBeLessThan(400);
      // a photo or a file linked from a page answers, and is not a page to hold to the page rules
      if (!(res?.headers()['content-type'] ?? '').startsWith('text/html')) continue;
      const landed = new URL(page.url()).pathname;
      if (role !== 'admin') expect(landed.startsWith('/admin'), `${role} is kept out of ${path}`).toBe(false);
      expect(PORTAL.test(landed), `${role} ${path} stays in the portal`).toBe(true);
      await checkPage(page, `${role} ${path}`);
      for (const next of await linksOf(page, PORTAL)) if (!seen.has(next)) queue.push(next);
    }
    expect(seen.size, `${role} reached the portal's pages`).toBeGreaterThanOrEqual(role === 'admin' ? 9 : 5);
  });
}

test('crawl the public site as a visitor', async ({ page }) => {
  test.setTimeout(300_000);
  const PUBLIC = /^\/(?!api|internal|sso|staff|admin|files|og)/;
  const seen = new Set<string>(), queue = ['/'], families = new Map<string, number>();
  while (queue.length > 0 && seen.size < 80) {
    const path = queue.shift()!;
    if (seen.has(path)) continue;
    // a few pages of each family are enough for the crawl; the SEO audit of the smoke run reads all of them
    const family = path.split('/').slice(0, 2).join('/');
    if ((families.get(family) ?? 0) >= 4) continue;
    families.set(family, (families.get(family) ?? 0) + 1);
    seen.add(path);
    const res = await page.goto(path);
    expect(res?.status() ?? 0, `${path} answers 200`).toBe(200);
    await checkPage(page, path);
    for (const next of await linksOf(page, PUBLIC)) if (!seen.has(next) && !next.includes('?')) queue.push(next);
  }
  expect(seen.size).toBeGreaterThanOrEqual(15);
});
