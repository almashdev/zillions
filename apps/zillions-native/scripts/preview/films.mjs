#!/usr/bin/env node
// Films of real jobs in the app, for the owner to watch (REQ-037): one order from the shop window to the box, and one job of each desk.
// The jobs follow each other on a live test site, so what one person does is what the next one sees. Made-up people only; nothing is paid.
//   node scripts/preview/films.mjs --screens screens.json --out films --ios <udid>     on the Simulator, filmed (apps-sim.yml, platform films)
//   node scripts/preview/films.mjs --screens screens.json --out films                  the same steps on the web preview: a wrong word shows before a Mac is asked
// [--only name,name]. A step is one of the kit's finger (assets/sim-hand/Hand.swift): tap, press, type, see, wait, shot.
import { execFileSync, spawn } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { FILMS } from './films.steps.mjs';

const arg = (k) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : ''; };
const OUT = path.resolve(arg('out')), IOS = arg('ios'), ONLY = arg('only').split(',').filter(Boolean), SERVER = 'http://localhost:4600';
const screens = JSON.parse(readFileSync(arg('screens'), 'utf8')), nap = (ms) => new Promise((r) => setTimeout(r, ms));
const films = FILMS.filter((f) => !ONLY.length || ONLY.includes(f.name)); let bad = 0;
const PHOTO = path.join(import.meta.dirname, 'film-logo.png'), LOGO = readFileSync(PHOTO);
const fail = (f, e) => { bad++; console.log(`::error::${f.name}: ${String(e.message ?? e).split('\n')[0]}`); };
mkdirSync(OUT, { recursive: true });
const tokensOf = (f) => ({ ...screens.find((s) => s.who === f.who).tokens, cart: '' });
// the newest order is the one of the first film: its number and what is owed stand in the steps of the others
const sql = (q) => execFileSync('psql', ['-X', '-tA', process.env.FILM_PGURL, '-c', q], { encoding: 'utf8' }).trim();
const minute = () => sql('select app.inbox_minute()');   // who waits in the inbox: the minute job does it on the live site
const words = (f) => { const [order = '', owed = ''] = sql('select number, total_cents from zil.orders order by created_at desc limit 1').split('|'); return f.steps.map((s) => s.map((w) => w.replace('{order}', order).replace('{owed}', (owed / 100).toFixed(2)))); };

if (IOS) {
  const simctl = (...a) => execFileSync('xcrun', ['simctl', ...a], { encoding: 'utf8', timeout: 180_000 });
  const hand = (f, steps) => execFileSync('node', ['node_modules/@almash/kit/bin/sim-hand.mjs', '--id', IOS, '--bundle', 'ink.zillions.app', '--out', path.join(OUT, f.name), JSON.stringify(steps)], { stdio: 'inherit', timeout: 1_200_000 });
  let n = Date.now();
  // the finger takes the first photo it sees, so all of the newest are this one. A Mac that is still starting its photo library hangs: six at a
  // time, each tried again. Without them only the film that picks a photo is lost
  for (let i = 0; i < 4; i++) for (let t = 1; ; t++) {
    try { simctl('addmedia', IOS, ...Array(6).fill(PHOTO)); break; } catch (e) { console.log(`photos ${i + 1}, try ${t}: ${e.code ?? e.message}`); if (t === 3) break; await nap(20_000); }
  }
  simctl('launch', IOS, 'ink.zillions.app'); await nap(10_000);
  hand({ name: 'start' }, [['shot', 'start']]);   // builds the finger, so that no film waits for it
  for (const f of films) {
    minute();
    await fetch(`${SERVER}/tour`, { method: 'POST', body: JSON.stringify({ n: ++n, path: f.from, tokens: tokensOf(f) }) });
    for (let i = 0; i < 400 && (await (await fetch(`${SERVER}/tour/seen`)).json()).n !== n; i++) await nap(250);
    await nap(4000);
    const film = spawn('xcrun', ['simctl', 'io', IOS, 'recordVideo', '--codec=h264', '--force', path.join(OUT, `${f.name}.mov`)], { stdio: 'ignore' }), over = new Promise((r) => film.once('exit', r));
    await nap(1500);
    try { hand(f, words(f)); } catch (e) { fail(f, e); }
    await nap(20_000);   // the recorder is behind on a busy Mac: stopped at once, it leaves out how the job ended
    film.kill('SIGINT'); await over;
  }
} else {
  const { chromium } = await import('playwright'); const b = await chromium.launch();
  const KEYS = { customer: 'zillions.token', staff: 'zillions.staff.token', investor: 'zillions.investor', cart: 'zillions-cart' };
  for (const f of films) {
    minute();
    const c = await b.newContext({ viewport: { width: 402, height: 874 }, hasTouch: true, locale: 'en-CA' });
    await c.addInitScript(([t, k]) => { if (sessionStorage.getItem('in')) return; sessionStorage.setItem('in', '1'); for (const x in t) localStorage.setItem(k[x], t[x]); }, [tokensOf(f), KEYS]);
    // the web preview cannot send a file as a phone does: the same picture goes to the same address here
    await c.route('**/shop/upload', async (r) => { const h = { ...r.request().headers() }; delete h['content-type']; delete h['content-length']; r.fulfill({ response: await c.request.post(r.request().url(), { headers: h, multipart: { file: { name: 'logo.png', mimeType: 'image/png', buffer: LOGO } } }) }); });
    const p = await c.newPage(); await p.goto(SERVER + f.from); await nap(2500); let i = 0;
    const all = p.locator(':is([role=button],[role=link],[role=tab],[role=radio],[role=switch],[role=checkbox],[role=menuitem],button,a):visible');
    const button = async (w) => {
      for (let t = 0; t < 40; t++) {
        for (const how of ['===', 'startsWith']) {
          const at = await all.evaluateAll((es, [w, how]) => es.findIndex((e) => { const sheet = [...document.querySelectorAll('[aria-modal=true]')].pop(); if (sheet && !sheet.contains(e)) return false; const l = (e.getAttribute('aria-label') || e.textContent || '').trim(); return !e.closest('[aria-hidden=true]') && (how === '===' ? l === w : l.startsWith(w)); }), [w, how]);
          if (at >= 0) return all.nth(at);
        }
        await nap(250);
      }
      throw new Error(`"${w}" is not on the page`);
    };
    try {
      let picked; const steps = words(f);
      for (const [n, s] of steps.entries()) {
        if (steps[n + 1]?.[0] === 'photo') { picked = p.waitForEvent('filechooser'); picked.catch(() => {}); }
        const says = (w) => p.getByText(w).filter({ visible: true }).first().waitFor({ timeout: 15_000 });
        if (s[0] === 'tap' || s[0] === 'press') { await (await button(s[1])).click(); if (s[2]) await says(s[2]); }
        else if (s[0] === 'type') { const q = JSON.stringify(s[1]).slice(1, -1); const e = p.locator(`:is(input,textarea):is([aria-label^="${q}"],[placeholder^="${q}"]):visible`).first(); await e.click({ timeout: 8000 }); await e.fill(s[2]); }
        else if (s[0] === 'see') await says(s[1]);
        else if (s[0] === 'photo') await (await picked).setFiles(PHOTO);
        else if (s[0] === 'enter') await p.keyboard.press('Enter');
        await nap(900); await p.screenshot({ path: path.join(OUT, `${f.name}-${String(++i).padStart(2, '0')}.png`) });
      }
      console.log(`${f.name}: ok, ${f.steps.length} steps`);
    } catch (e) {
      fail(f, e); await p.screenshot({ path: path.join(OUT, `${f.name}-stopped.png`) });
      console.log(`  after step ${i}; on the page: ${await p.evaluate(() => [...document.querySelectorAll('[role=button],[role=link],[role=tab],[role=radio],[role=switch],[role=checkbox],button,a,input,textarea')].filter((e) => e.checkVisibility() && !e.closest('[aria-hidden=true]')).map((e) => (e.getAttribute('aria-label') || e.getAttribute('placeholder') || e.textContent).trim().slice(0, 60)).join(' | '))}`);
    }
    await c.close();
  }
  await b.close();
}
process.exit(bad ? 1 : 0);
