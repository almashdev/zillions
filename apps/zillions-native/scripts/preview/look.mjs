#!/usr/bin/env node
// Walk the app's web preview screen by screen on iPhone Duo (closed, open, turned, half), an iPhone and an iPad, with their safe areas.
// Each screen is opened once and then folded, turned and resized in place, so the walk also proves that a fold keeps the page.
//   node scripts/preview/look.mjs --screens /tmp/screens.json --base http://localhost:4600 --out /tmp/look [--who shop,admin] [--size closed,open] [--dark] [--grow 1.5] [--tall] [--match pattern]
// Writes <out>/<size>/<number>-<who>-<page>.jpg and <out>/faults.json; ends with 1 when a fault was found.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright';
import { emptyWords } from '../../../../scripts/app-words.mjs';

const has = (k) => process.argv.includes(`--${k}`);
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://localhost:4600'), OUT = arg('out'), GROW = Number(arg('grow', '1')), WHO = arg('who')?.split(','), MATCH = arg('match');
const SIZES = {
  closed: { w: 466, h: 678, top: 0, right: 84, bottom: 34, left: 0 }, open: { w: 951, h: 669, top: 0, right: 84, bottom: 34, left: 0 },
  turned: { w: 669, h: 951, top: 82, right: 0, bottom: 34, left: 0 }, half: { w: 469, h: 669, top: 0, right: 84, bottom: 34, left: 0 },
  phone: { w: 375, h: 812, top: 47, right: 0, bottom: 34, left: 0 }, side: { w: 812, h: 375, top: 0, right: 47, bottom: 21, left: 47 },
  pad: { w: 820, h: 1180, top: 24, right: 0, bottom: 20, left: 0 }, padside: { w: 1180, h: 820, top: 24, right: 0, bottom: 20, left: 0 }
};
const sizes = arg('size', 'closed,open,turned,half,phone,side,pad,padside').split(',');
const KEYS = { customer: 'zillions.token', staff: 'zillions.staff.token', investor: 'zillions.investor', cart: 'zillions-cart' };
const screens = JSON.parse(readFileSync(arg('screens'), 'utf8')).map((s, n) => ({ ...s, n })).filter((s) => (!WHO || WHO.includes(s.who)) && (!MATCH || new RegExp(MATCH).test(s.path)));
for (const s of sizes) mkdirSync(path.join(OUT, s), { recursive: true });
const faults = [], fault = (s, size, what) => { faults.push({ who: s.who, path: s.path, size, what }); console.log(`${s.who} ${s.path} [${size}] ${what}`); };

/** In the page: what is cut, off the edge, under a safe area, on top of something else or too small to tap. */
const check = ({ w, h, top, right, bottom, left, signedIn }) => {
  const out = [], seen = new Set();
  const say = (kind, el, more = '') => { const t = (el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 50); const k = `${kind}: "${t}"${more}`; if (!seen.has(k)) { seen.add(k); out.push(k); } };
  const slides = (el) => { for (let p = el.parentElement; p; p = p.parentElement) { const o = getComputedStyle(p); if (/auto|scroll/.test(o.overflowX) && p.scrollWidth > p.clientWidth + 1) return true; } return false; };
  const seenPart = (el, t) => { let { top: a, bottom: b, left: l, right: r } = t; for (let p = el.parentElement; p; p = p.parentElement) if (/auto|scroll|hidden/.test(getComputedStyle(p).overflowY)) { const q = p.getBoundingClientRect(); a = Math.max(a, q.top); b = Math.min(b, q.bottom); l = Math.max(l, q.left); r = Math.min(r, q.right); } return { top: a, bottom: b, left: l, right: r }; };
  const words = [];
  for (const el of document.querySelectorAll('div,span,button,input,textarea,a,h1,h2,h3')) {
    if (!el.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })) continue;
    if (el.closest('[aria-hidden="true"]')) continue;
    const text = [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
    const tap = /^(button|link|tab|radio|checkbox|switch)$/.test(el.getAttribute('role') ?? '') || /^(BUTTON|INPUT|TEXTAREA|A)$/.test(el.tagName);
    if (!text && !tap) continue;
    const r = el.getBoundingClientRect(); if (!r.width || !r.height) continue;
    const side = slides(el), inline = getComputedStyle(el).display === 'inline';   // a link inside a sentence
    if (text) {
      const g = document.createRange(); g.selectNodeContents(el); const t = g.getBoundingClientRect();
      if (!side && (t.right > w - right + 1 || t.left < left - 1)) say('past the side', el, ` ${Math.round(t.left)}..${Math.round(t.right)}`);
      if (el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX === 'hidden') say('cut short', el);
      // a word or an amount that goes on in the next line has no room (an address of a site or a person may)
      for (const n of el.childNodes) if (n.nodeType === 3) for (const m of n.textContent.matchAll(/(?<=^|\s)[^\s@/_-]{4,16}(?=\s|$)/g)) { g.setStart(n, m.index); g.setEnd(n, m.index + m[0].length); if (new Set([...g.getClientRects()].map((x) => Math.round(x.top))).size > 1) say('broken word', el, ` at "${m[0]}"`); }
      if (t.top < h && t.bottom > 0 && !inline) words.push({ el, t: seenPart(el, t) });
    }
    if (tap && !side && (r.right > w - right + 1 || r.left < left - 1)) say('tap past the side', el, ` ${Math.round(r.left)}..${Math.round(r.right)}`);
    if (tap && !inline && r.height < 40 && el.tagName !== 'INPUT' && !el.querySelector('input')) say('small to tap', el, ` ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  for (const { el, t } of words) {
    if (el.closest('[role=tablist]') && t.bottom > h - bottom + 1) say('under the home bar', el);
    if (t.top >= 0 && t.top < top - 1 && !el.closest('[data-scroll]') && document.elementFromPoint((t.left + t.right) / 2, t.top + 2) === el) say('under the top bar', el);
  }
  const front = words.filter(({ el, t }) => { const x = (t.left + t.right) / 2, y = (t.top + t.bottom) / 2, at = document.elementFromPoint(x, y); return at && (el.contains(at) || at.contains(el)); });
  for (let i = 0; i < front.length; i++) for (let j = i + 1; j < front.length; j++) {
    const a = front[i], b = front[j]; if (a.el.contains(b.el) || b.el.contains(a.el)) continue;
    const x = Math.min(a.t.right, b.t.right) - Math.max(a.t.left, b.t.left), y = Math.min(a.t.bottom, b.t.bottom) - Math.max(a.t.top, b.t.top);
    if (x > 3 && y > 6) say('on top of each other', a.el, ` and "${b.el.textContent.trim().slice(0, 30)}"`);
  }
  if (!words.length) out.push('the page is empty');
  if (signedIn && words.some(({ el }) => /^(Sign in|Try again)$/i.test(el.textContent.trim()))) out.push('a signed-in person is asked to sign in or to try again');
  return out;
};
const grow = (x) => { for (const el of document.querySelectorAll('div,span,input,textarea,h1,h2')) { if (el.dataset.grown || !(el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || [...el.childNodes].some((n) => n.nodeType === 3))) continue; el.dataset.grown = '1'; const s = getComputedStyle(el), k = Math.min(x, el.closest('[role=tablist]') ? (el.closest('[role=tablist]').children.length > 4 ? 1 : 1.2) : parseFloat(s.fontSize) > 22 ? 1.6 : x); const f = parseFloat(s.fontSize) * k, l = parseFloat(s.lineHeight) * k; el.style.fontSize = `${f}px`; if (l) el.style.lineHeight = `${l}px`; } };

const browser = await chromium.launch();
let page, cdp, now = '', errors = [];
for (const s of screens) {
  if (now !== s.who) {
    await page?.context().close(); now = s.who;
    const ctx = await browser.newContext({ viewport: { width: 466, height: 678 }, colorScheme: has('dark') ? 'dark' : 'light', hasTouch: true, reducedMotion: 'reduce', locale: 'en-CA', timezoneId: 'America/Toronto' });
    await ctx.addInitScript(([t, k]) => { for (const x in t) if (!sessionStorage.getItem('in')) localStorage.setItem(k[x], t[x]); sessionStorage.setItem('in', '1'); }, [s.tokens, KEYS]);
    await ctx.addInitScript((x) => { window.__grow = x; }, GROW);
    page = await ctx.newPage(); cdp = await ctx.newCDPSession(page);
    page.on('pageerror', (e) => errors.push(`page error: ${String(e).slice(0, 160)}`));
    page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource|navigator.vibrate/.test(m.text())) errors.push(`console: ${m.text().slice(0, 200)}`); });
    page.on('response', (r) => { if (r.status() >= 500 || r.status() === 429) errors.push(`answer ${r.status()}: ${r.url().slice(0, 120)}`); });
  }
  errors = [];
  let first = true;
  for (const z of sizes) {
    const q = SIZES[z], tall = has('tall') ? 2600 : q.h;
    await page.setViewportSize({ width: q.w, height: tall });
    await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: q.top, topMax: q.top, left: q.left, leftMax: q.left, bottom: q.bottom, bottomMax: q.bottom, right: q.right, rightMax: q.right } });
    if (first) {
      await page.goto(BASE + s.path, { timeout: 30_000 }).catch((e) => fault(s, z, `did not load: ${String(e).slice(0, 80)}`));
      await page.waitForLoadState('networkidle', { timeout: 4000 }).catch(() => {});
      await page.waitForFunction(() => !document.querySelector('[role=progressbar]'), null, { timeout: 6000 }).catch(() => fault(s, z, 'still loading after 6 seconds'));
      first = false;
    }
    await page.waitForTimeout(250);
    if (GROW > 1) { await page.evaluate(grow, GROW); await page.waitForTimeout(80); }
    for (const f of await page.evaluate(check, { ...q, h: tall, signedIn: !!s.tokens.staff })) fault(s, z, f);
    for (const t of new Set(await page.evaluate(() => [...document.querySelectorAll('div[dir]')].map((e) => e.textContent)))) { const e = emptyWords(t); if (e) fault(s, z, `an empty value: "${e}"`); }
    if (/(This|This page|The catalogue) did not load|You are offline/i.test(await page.innerText('body'))) fault(s, z, 'the page did not load');
    await page.screenshot({ path: path.join(OUT, z, `${String(s.n).padStart(3, '0')}-${s.who}-${s.path.slice(1).replace(/[^a-z0-9]+/gi, '_').slice(0, 40)}.jpg`), type: 'jpeg', quality: 70 });
  }
  for (const e of new Set(errors)) fault(s, '-', e);
}
await browser.close();
writeFileSync(path.join(OUT, 'faults.json'), JSON.stringify(faults, null, 1));
console.log(`${screens.length} screens, ${sizes.length} sizes, ${faults.length} faults`);
process.exit(faults.length ? 1 : 0);
