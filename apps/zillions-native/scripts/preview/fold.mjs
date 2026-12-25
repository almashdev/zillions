#!/usr/bin/env node
// Folds, turns and shares the screen in the middle of things in the web preview, and proves that the page, the place in it, the
// typed words and an open sheet stay; that a drag in a sheet never refreshes the page behind it; and opens every tab by a tap.
//   node scripts/preview/fold.mjs --screens /tmp/screens.json --base http://localhost:4600 --out /tmp/fold
import { mkdirSync, readFileSync } from 'node:fs';
import { chromium } from 'playwright';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://localhost:4600'), OUT = arg('out'); mkdirSync(OUT, { recursive: true });
const SCREENS = JSON.parse(readFileSync(arg('screens'), 'utf8'));
const SIZES = { closed: [466, 678, 0, 84, 34], open: [951, 669, 0, 84, 34], turned: [669, 951, 82, 0, 34], half: [469, 669, 0, 84, 34] };
const KEYS = { customer: 'zillions.token', staff: 'zillions.staff.token', investor: 'zillions.investor', cart: 'zillions-cart' };
const browser = await chromium.launch(); let bad = 0, page, cdp;
const ok = (yes, what) => { console.log(`${yes ? 'ok  ' : 'FAIL'} ${what}`); if (!yes) bad++; };
const size = async (z) => { const [width, height, top, right, bottom] = SIZES[z]; await page.setViewportSize({ width, height }); await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top, topMax: top, right, rightMax: right, bottom, bottomMax: bottom, left: 0, leftMax: 0 } }); await page.waitForTimeout(350); };
async function start(who, path) {
  await page?.context().close();
  const ctx = await browser.newContext({ viewport: { width: 466, height: 678 }, hasTouch: true, reducedMotion: 'reduce', locale: 'en-CA' });
  await ctx.addInitScript(([t, k]) => { for (const x in t) localStorage.setItem(k[x], t[x]); }, [SCREENS.find((s) => s.who === who).tokens, KEYS]);
  page = await ctx.newPage(); cdp = await ctx.newCDPSession(page); await size('closed');
  await page.goto(BASE + path); await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {}); await page.waitForTimeout(400);
}
const shot = (n) => page.screenshot({ path: `${OUT}/${n}.jpg`, type: 'jpeg', quality: 75 });
/** The page's scroller: moves it, and says which words are at the top. */
const scrollTo = (y) => page.evaluate((to) => { const s = [...document.querySelectorAll('div')].filter((d) => /auto|scroll/.test(getComputedStyle(d).overflowY) && d.scrollHeight > d.clientHeight + 40 && d.checkVisibility() && d.clientHeight > 200); for (const x of s) x.scrollTop = to; return s.map((x) => x.scrollTop); }, y);
const near = (words) => page.evaluate((w) => { const e = [...document.querySelectorAll('div,span')].filter((d) => d.checkVisibility() && d.childNodes.length === 1 && d.firstChild.nodeType === 3 && d.textContent.trim() === w); return e.some((x) => { const r = x.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }); }, words);
const drag = async (x, y, by) => { const t = (type, yy) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: yy }] }); await t('touchStart', y); for (let i = 1; i <= 12; i++) { await t('touchMove', y + (by * i) / 12); await page.waitForTimeout(16); } await t('touchEnd'); await page.waitForTimeout(500); };

// react-native-web hides the keyboard on any scroll of a page with keyboardDismissMode, a phone only on a drag: `cursor` false leaves that one out
async function typed(who, path, label, words, cursor = true) {
  await start(who, path);
  const f = page.getByLabel(label, { exact: true }).first(); await f.scrollIntoViewIfNeeded(); await f.fill(words); await f.focus();
  for (const z of ['open', 'turned', 'half', 'closed']) {
    await size(z);
    const v = await f.inputValue().catch(() => null), has = await f.evaluate((e) => document.activeElement === e).catch(() => false);
    const seen = await f.evaluate((e) => { const r = e.getBoundingClientRect(); return r.bottom > 0 && r.top < innerHeight; }).catch(() => false);
    ok(v === words && (has || !cursor) && seen, `${path} ${z}: "${label}" keeps its words${has || !cursor ? '' : ', LOST the cursor'}${seen ? '' : ', NOT on the screen'}`);
  }
}
await typed('visitor', '/contact', 'Message *', 'Forty shirts for a team', false);
await typed('customer', '/checkout', 'Street address', '1 Test Street');
await typed('visitor', '/quote', 'Email *', 'pat@example.test');
await typed('admin', '/staff/customers', 'Search by name, email or phone', 'rory');

for (const [who, path, words] of [['visitor', '/catalog', null], ['admin', '/staff/orders', null], ['admin', '/staff/customers', null], ['visitor', '/product', 'Production Speed']]) {
  await start(who, path === '/product' ? SCREENS.find((s) => s.path.startsWith('/product/')).path : path);
  let mark = words;
  if (words) { await page.getByText(words, { exact: true }).first().scrollIntoViewIfNeeded(); await page.waitForTimeout(300); }
  else {
    await scrollTo(900); await page.waitForTimeout(400);
    mark = await page.evaluate(() => { const e = [...document.querySelectorAll('div,span')].filter((d) => d.checkVisibility() && d.childNodes.length === 1 && d.firstChild.nodeType === 3 && /[A-Za-z].*[0-9]|[a-z]{5}/.test(d.textContent)); const all = e.map((x) => x.textContent.trim()); return e.find((x) => { const r = x.getBoundingClientRect(); return r.top > 160 && r.top < 560 && all.filter((w) => w === x.textContent.trim()).length === 1; })?.textContent.trim(); });
  }
  for (const z of ['open', 'closed', 'turned', 'closed']) { await size(z); ok(mark && await near(mark), `${path} ${z}: "${mark}" is still on the screen`); }
}

// a sheet: stays open with its words, stays inside the safe areas, and a drag in it is never the page's pull to refresh
await start('admin', SCREENS.find((s) => /^\/staff\/leads\/./.test(s.path)).path);
let asked = 0; page.on('request', (r) => { if (r.url().includes('/staff/desk')) asked++; });
await page.getByRole('button', { name: 'Add note' }).first().click().catch(() => {}); await page.waitForTimeout(400);
const box = page.locator('[aria-modal=true] textarea, [aria-modal=true] input').first();
ok(await box.count() > 0, 'the note sheet opens');
if (await box.count()) {
  await box.fill('Called, wants navy'); asked = 0;
  for (const z of ['open', 'turned', 'closed']) {
    await size(z); await shot(`sheet-${z}`);
    const [w, h, , right] = SIZES[z]; const close = await page.locator('[aria-modal=true]').getByRole('button', { name: 'Close' }).last().boundingBox();
    ok(await box.inputValue() === 'Called, wants navy' && close && close.x + close.width <= w - right && close.y > 0 && close.y < h, `sheet ${z}: open, keeps its words, clear of the side`);
  }
  const b = await page.locator('[aria-modal=true]').getByRole('button', { name: 'Close' }).last().boundingBox();
  await drag(120, b.y + b.height / 2, 220); await shot('sheet-drag');
  ok(asked === 0 && await box.isVisible(), `a drag down in the sheet: the page behind asks for nothing (${asked})`);
}
await start('admin', '/staff/orders'); asked = 0; page.on('request', (r) => { if (r.url().includes('/staff/desk')) asked++; });
await scrollTo(500); await drag(150, 300, 250); ok(asked === 0, `a drag down in the middle of a list does not refresh (${asked})`);
await scrollTo(0); await page.waitForTimeout(200); await drag(150, 160, 330); await shot('pull'); ok(asked > 0, `a pull from the top refreshes (${asked})`);

// every tab of every portal, by a tap
if (!process.argv.includes("--quick")) for (const who of ['visitor', 'customer', 'shop', 'investor', 'admin', 'sales', 'support', 'production', 'finance']) {
  await start(who, '/'); await page.waitForTimeout(600);
  const names = async (i) => page.locator('[role=tablist]').nth(i).getByRole('tab').evaluateAll((x) => x.map((e) => e.getAttribute('aria-label')));
  const lists = await page.locator('[role=tablist]').count(); const portals = lists > 1 ? await names(0) : [null];
  for (const [pi, p] of portals.entries()) {
    if (p) await page.locator('[role=tablist]').first().getByRole('tab').nth(pi).click();
    const bar = page.locator('[role=tablist]').last(); const tabs = await bar.getByRole('tab').count();
    for (let i = 0; i < tabs; i++) {
      await bar.getByRole('tab').nth(i).click(); await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {}); await page.waitForTimeout(250);
      for (const z of ['open', 'closed']) { await size(z); await shot(`tab-${who}-${pi}${p ? p.replace(/\W/g, '') : ''}-${i}-${z}`); }
      const words = await page.evaluate(() => document.body.innerText.length); if (words < 60) ok(false, `${who} ${p} tab ${i} is empty`);
    }
  }
  ok(true, `${who}: tabs of ${portals.join(', ') || 'Shop'}`);
}
await browser.close(); console.log(bad ? `${bad} failed` : 'all good'); process.exit(bad ? 1 : 0);
