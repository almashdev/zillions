#!/usr/bin/env node
// Taps every button, link, switch and choice on every screen of the web preview, and the ones in each sheet that opens, and
// reports: a control that does nothing (no page, request, sheet, question, file or change on the screen), a link to a page
// that is not there, an answer of 500, and a page error. It really presses: use a throwaway database only.
//   node scripts/preview/taps.mjs --screens /tmp/screens.json --base http://localhost:4600 --out /tmp/taps [--who sales] [--match pattern] [--size closed]
// Of controls that look alike on one page (the rows of a list) the first is pressed. Sign out and Delete are pressed last, on a made-up answer.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { chromium } from 'playwright';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const BASE = arg('base', 'http://localhost:4600'), OUT = arg('out'), WHO = arg('who')?.split(','), MATCH = arg('match'), [width, height] = { closed: [382, 640], phone: [375, 812], pad: [820, 1180] }[arg('size', 'phone')];
mkdirSync(OUT, { recursive: true });
const KEYS = { customer: 'zillions.token', staff: 'zillions.staff.token', investor: 'zillions.investor', cart: 'zillions-cart' };
const screens = JSON.parse(readFileSync(arg('screens'), 'utf8')).filter((s) => (!WHO || WHO.includes(s.who)) && (!MATCH || new RegExp(MATCH).test(s.path)));
const NOT_REALLY = /\/(signout|sign-out|logout|account\/delete|staff\/end|session\/end)\b/;   // would end the walk's own sign-in
const GONE = /Page not found|This page is not available|did not load|Not loaded|is not a page of Zillions/;
const faults = [], off = new Map(), refused = new Map(); let pressed = 0;
const fault = (s, what) => { faults.push({ who: s.who, path: s.path, what }); console.log(`${s.who} ${s.path}: ${what}`); };

/** The controls in view of a finger: their role, words and whether they are switched off; one of each kind that looks alike. `n` finds it again. */
const controls = (inSheet) => {
  const sheet = [...document.querySelectorAll('[aria-modal=true]')].at(-1), from = inSheet ? sheet : document.body, out = [], count = {}, kinds = new Set(), RED = 'rgb(204, 0, 0)';   // the choice it stands on is drawn in the brand's red
  if (!from) return out;
  for (const el of from.querySelectorAll('[role=button],[role=link],[role=tab],[role=radio],[role=checkbox],[role=switch],button,a,input[type=checkbox]')) {
    if (!el.checkVisibility() || el.closest('[aria-hidden=true]') || el.querySelector('input[type=checkbox],[role=switch]')) continue;
    const role = el.getAttribute('role') ?? el.tagName.toLowerCase(), label = (el.getAttribute('aria-label') || el.closest('[aria-label]')?.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 90);
    const id = `${role}|${label}`; count[id] = (count[id] ?? -1) + 1;
    const row = role === 'link' && !el.closest('[role=tablist]') ? `link|${/[A-Z]{1,3}-?\d+|@/.test(label) ? 'record' : label}` : id.replace(/[A-Z]{1,3}-?\d+/g, '#');
    if (kinds.has(row)) continue; kinds.add(row);
    out.push({ role, label, n: count[id], off: el.getAttribute('aria-disabled') === 'true' || el.disabled === true || !!el.closest('[aria-disabled=true]'), on: (/^(tab|radio)$/.test(role) || !!el.closest('[role=radiogroup]')) && ([...el.querySelectorAll('div'), el].some((d) => { const s = getComputedStyle(d); return s.backgroundColor === RED || (parseFloat(s.borderTopWidth) > 0 && s.borderTopColor === RED); }) || el.getAttribute('aria-selected') === 'true' || el.getAttribute('aria-checked') === 'true'), bare: !label });
  }
  return out;
};
/** Marks one control so that it can be pressed. */
const mark = ({ role, label, n, inSheet }) => {
  document.querySelector('[data-press]')?.removeAttribute('data-press');
  const from = inSheet ? [...document.querySelectorAll('[aria-modal=true]')].at(-1) : document.body; let i = -1;
  for (const el of from?.querySelectorAll('[role=button],[role=link],[role=tab],[role=radio],[role=checkbox],[role=switch],button,a,input[type=checkbox]') ?? []) {
    if (!el.checkVisibility() || el.closest('[aria-hidden=true]') || el.querySelector('input[type=checkbox],[role=switch]')) continue;
    const r = el.getAttribute('role') ?? el.tagName.toLowerCase(), l = (el.getAttribute('aria-label') || el.closest('[aria-label]')?.getAttribute('aria-label') || el.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 90);
    if (r === role && l === label && ++i === n) { el.setAttribute('data-press', '1'); return true; }
  }
  return false;
};
/** What the screen shows, without what moves by itself. */
const look = () => location.pathname + location.search + document.querySelectorAll('[aria-modal=true]').length + document.body.innerHTML.replace(/ data-press="1"/, '').replace(/transform:[^;"]*;?|opacity:[^;"]*;?|transition[^;"]*;?/g, '') + [...document.querySelectorAll('input,textarea')].map((e) => `${e.value}${e.checked}`).join('|') + (document.activeElement?.tagName === 'INPUT' ? 'typing' : '') + [...document.querySelectorAll('div')].filter((d) => d.scrollTop).map((d) => Math.round(d.scrollTop / 20)).join();

const browser = await chromium.launch(); let page, now = '', seen = [], who;
async function person(s) {
  await page?.context().close(); now = s.who;
  const ctx = await browser.newContext({ viewport: { width, height }, hasTouch: true, reducedMotion: 'reduce', locale: 'en-CA', acceptDownloads: true });
  await ctx.addInitScript(([t, k]) => { for (const x in t) localStorage.setItem(k[x], t[x]); window.__did = []; const did = (n) => async () => { window.__did.push(n); }; Object.defineProperty(navigator, 'share', { value: did('share'), configurable: true }); try { navigator.clipboard.writeText = did('copy'); } catch { /* an old browser */ } window.open = (u) => { window.__did.push(`open ${u}`); return null; }; }, [s.tokens, KEYS]);
  await ctx.route((u) => u.origin !== new URL(BASE).origin, (r) => r.abort());
  await ctx.route((u) => NOT_REALLY.test(u.pathname), (r) => r.fulfill({ json: { ok: true, data: { message: 'Done.' } } }));
  page = await ctx.newPage();
  page.on('request', (r) => { if (r.url().includes('/api/') && !/\/live\b/.test(r.url())) seen.push('request'); });
  page.on('response', async (r) => {
    if (!r.url().includes('/api/')) return; const at = `${who}, "${r.request().method()} ${new URL(r.url()).pathname}"`;
    if (r.status() >= 500) seen.push(`!answer ${r.status()} from ${at}`);
    else if (r.status() >= 400 || r.request().method() === 'POST') { const j = await r.json().catch(() => null); if (j && !j.ok) refused.set(`${at}: ${j.code} ${j.error}`, 1); }
  });
  page.on('dialog', (d) => { seen.push('question'); d.accept().catch(() => {}); });
  page.on('download', () => seen.push('file')); page.on('filechooser', () => seen.push('file'));
  page.on('pageerror', (e) => seen.push(`!page error: ${String(e).slice(0, 140)}`));
}
const settle = async (ms) => { await page.waitForTimeout(ms); await page.waitForFunction(() => !document.querySelector('[role=progressbar]'), null, { timeout: 6000 }).catch(() => {}); };
async function open(s) { await page.goto(BASE + s.path, { timeout: 30_000 }); await page.waitForLoadState('networkidle', { timeout: 3000 }).catch(() => {}); await settle(150); }
/** Presses one control and says what came of it: '' when nothing did. */
async function press(c, inSheet) {
  if (!await page.evaluate(mark, { ...c, inSheet })) return null;
  await page.evaluate(() => { window.__did = []; }); const before = await page.evaluate(look); seen = [];
  await page.locator('[data-press]').click({ timeout: 3000 }).catch((e) => seen.push(`!cannot be pressed: ${String(e).split('\n').find((l) => /intercepts|outside|not stable/.test(l))?.trim().slice(0, 120) ?? 'covered or off the page'}`));
  pressed++;
  for (const wait of [350, 500, 900]) { await settle(wait).catch(() => {}); const did = await page.evaluate(() => window.__did ?? []).catch(() => ['page']); if (seen.length || did.length || await page.evaluate(look).catch(() => 'moved') !== before) return [...seen, ...did, 'change']; }
  return [];
}
for (const s of screens) {
  if (now !== s.who) await person(s);
  try {
    await open(s);
    const list = (await page.evaluate(controls, false)).sort((a, b) => /sign out|delete|remove|cancel/i.test(a.label) - /sign out|delete|remove|cancel/i.test(b.label));
    let clean = true;
    for (const c of list) {
      who = `${s.who} ${s.path} [${c.label}]`;
      if (c.bare) { fault(s, `a ${c.role} with no words`); continue; }
      if (c.off) { off.set(`${s.path.replace(/[0-9a-f-]{30,}/g, ':id')} [${c.label}]`, 1); continue; }
      if (c.on || (c.role === 'tab' && s !== screens.find((x) => x.who === s.who))) continue;   // the choice it stands on; the tabs are pressed on the first page
      if (!clean) { await open(s); clean = true; }
      const url = page.url(), did = await press(c, false);
      if (did === null) continue;   // an earlier press took it away (a To do that is done)
      for (const bad of new Set(did.filter((d) => d[0] === '!'))) fault(s, `[${c.label}] ${bad.slice(1)}`);
      if (!did.length && !(s.path === '/' && c.label === 'Zillions, home')) fault(s, `[${c.label}] does nothing`);
      const here = await page.evaluate(() => ({ sheet: document.querySelectorAll('[aria-modal=true]').length, text: document.body.innerText })).catch(() => ({ sheet: 0, text: '' }));
      if (page.url() !== url && GONE.test(here.text)) fault(s, `[${c.label}] opens ${page.url().replace(BASE, '')}: ${GONE.exec(here.text)[0]}`);
      if (here.sheet) {
        const inside = (await page.evaluate(controls, true)).sort((a, b) => (a.role === 'button') - (b.role === 'button'));
        for (const x of inside) {
          if (x.on || /^(Close|Cancel)$/.test(x.label)) continue;
          if (x.off) { if (!/Still needed|needed/i.test(here.text)) off.set(`${s.path.replace(/[0-9a-f-]{30,}/g, ':id')} [${c.label}] > [${x.label}]`, 1); continue; }
          who = `${s.who} ${s.path} [${c.label}] > [${x.label}]`;
          const got = await press(x, true); if (got === null) break;
          for (const bad of new Set(got.filter((d) => d[0] === '!'))) fault(s, `[${c.label}] > [${x.label}] ${bad.slice(1)}`);
          if (!got.length) fault(s, `[${c.label}] > [${x.label}] does nothing`);
          if (!await page.evaluate(() => document.querySelectorAll('[aria-modal=true]').length).catch(() => 0)) break;
        }
      }
      if (page.url() !== url || here.sheet || did.includes('request') || did.includes('file')) clean = false;   // no file is ever chosen, so its button keeps waiting
    }
  } catch (e) { fault(s, `the walk stopped: ${String(e).slice(0, 160)}`); await person(s); }
}
await browser.close();
const name = (WHO ?? ['all']).join('-');
writeFileSync(`${OUT}/${name}.json`, JSON.stringify({ pressed, faults, off: [...off.keys()], refused: [...refused.keys()] }, null, 1));
console.log(`${screens.length} screens, ${pressed} pressed, ${faults.length} faults, ${off.size} switched off, ${refused.size} refused`);
process.exit(faults.length ? 1 : 0);
