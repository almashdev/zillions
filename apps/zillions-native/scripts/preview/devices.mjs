#!/usr/bin/env node
// Walk the test build (app.config.js with ZIL_TEST_SITE) on a Simulator or an emulator, page by page, and take a picture of each.
// The test server (server.mjs) says which made-up person and page to show; the app opens it by itself (src/tour.ts).
//   node scripts/preview/devices.mjs --screens screens.json --out shots --ios <udid> --name iphone [--duo <path of duoctl>] [--looks light,dark,large] [--minutes 40] [--only '^/brands$']
//   node scripts/preview/devices.mjs --screens screens.json --out shots --android --name tablet --window 1600x2560@320
// iPhone Duo: every page closed, open and turned, then a fold in the middle of a few pages. Ends with 1 when a page was never shown or the app reported an error.
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync } from 'node:fs';

const has = (k) => process.argv.includes(`--${k}`);
const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const IOS = arg('ios'), DUO = arg('duo'), NAME = arg('name'), OUT = arg('out'), LOOKS = arg('looks', 'light').split(','), SERVER = 'http://localhost:4600', APP = 'ink.zillions.app';
const until = Date.now() + Number(arg('minutes', '40')) * 60_000;
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const run = (cmd, ...a) => execFileSync(cmd, a, { encoding: 'utf8', timeout: 120_000 });
const simctl = (...a) => run('xcrun', 'simctl', ...a), adb = (...a) => run('adb', ...a);
// just after a start or a fold the Duo can answer "no display is active" for some seconds: that answer alone is asked again. A fold
// that left the other screen dark is done once more from the other side. On a busy Mac the first fold can hang: that is asked again too.
function duo(...a) {
  for (let i = 0; ; i++) {
    try { return run('python3', DUO, '-d', IOS, ...a); } catch (e) {
      const said = `${e.stdout}${e.stderr}`, dark = said.includes('did not become active');
      if (i === 5 || !(dark || e.code === 'ETIMEDOUT' || said.includes('no display is active'))) throw e;
      if (dark) spawnSync('python3', [DUO, '-d', IOS, a[0] === 'close' ? 'open' : 'close'], { stdio: 'ignore', timeout: 120_000 });
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 5000);
  }
}
const post = (p, x) => fetch(`${SERVER}${p}`, { method: 'POST', body: JSON.stringify(x) });

function look(l) {
  if (IOS) { simctl('ui', IOS, 'appearance', l === 'dark' ? 'dark' : 'light'); simctl('ui', IOS, 'content_size', l === 'large' ? 'accessibility-large' : 'large'); }
  else { adb('shell', 'cmd', 'uimode', 'night', l === 'dark' ? 'yes' : 'no'); adb('shell', 'settings', 'put', 'system', 'font_scale', l === 'large' ? '1.5' : '1.0'); }
}
function shot(file) {
  if (DUO) { duo('screenshot', file); return; }
  // an iPhone Duo has two screens and wants to know which: without duoctl it stays closed, so the outer one (1; the inner is 3)
  if (IOS) {
    const a = ['io', IOS, 'screenshot', ...(NAME === 'duo' ? ['--display=1'] : []), '--type=png', file];
    try { simctl(...a); } catch (e) { if (e.code !== 'ETIMEDOUT') throw e; simctl(...a); }   // a busy Mac can hang on one picture
    return;
  }
  adb('shell', 'screencap', '-p', '/sdcard/shot.png'); adb('pull', '/sdcard/shot.png', file);
}
function start() {
  if (IOS) { spawnSync('xcrun', ['simctl', 'terminate', IOS, APP], { stdio: 'ignore' }); simctl('launch', IOS, APP); }
  else { adb('reverse', 'tcp:4600', 'tcp:4600'); adb('shell', 'am', 'force-stop', APP); adb('shell', 'monkey', '-p', APP, '-c', 'android.intent.category.LAUNCHER', '1'); }
}
/** The picture of a page that is done: two in a row must be the same, or the page was still sliding in or loading. */
async function still(to, s) {
  const from = Date.now();
  shot(to);
  for (let i = 0, last = readFileSync(to); i < 12; i++) {
    await nap(500); shot(to);
    const now = readFileSync(to); if (now.equals(last)) { if (i > 2) console.log(`${s.path}: still after ${Math.round((Date.now() - from) / 100) / 10} s`); return; }
    last = now;
  }
  console.log(`::warning::${s.path}: still moving after ${Math.round((Date.now() - from) / 1000)} s`);
}
let n = Date.now(), never = 0, taken = 0;
/** Ask the app for a page and wait until it says that it opened it. */
async function show(s, wait = 60) {
  await post('/tour', { n: ++n, path: s.path, tokens: s.tokens });
  for (let i = 0; i < wait * 4; i++) { if ((await (await fetch(`${SERVER}/tour/seen`)).json()).n === n) { await nap(1600); return true; } await nap(250); }
  return false;
}
const file = (dir, s) => { mkdirSync(`${OUT}/${dir}`, { recursive: true }); return `${OUT}/${dir}/${String(s.n).padStart(3, '0')}-${s.who}-${s.path.slice(1).replace(/[^a-z0-9]+/gi, '_').slice(0, 40)}.png`; };

// a page the staff functions share looks the same for each: one picture of it, for the first who may open it
const all = JSON.parse(readFileSync(arg('screens'), 'utf8')).map((s, i) => ({ ...s, n: i })), seen = new Set();
const only = arg('only', process.env.ONLY), picked = only ? all.filter((s) => new RegExp(only).test(s.path)) : all;
const screens = has('all') ? picked : picked.filter((s) => { const k = `${/^\/(staff|admin)/.test(s.path) && s.who !== 'visitor' ? 'staff' : s.who} ${s.path.replace(/[0-9a-f-]{36}/g, ':id')}`; return !seen.has(k) && seen.add(k); });
async function walk(dir, list) {
  for (const s of list) {
    if (Date.now() > until) { console.log(`::warning::${dir}: out of time at page ${s.n}`); return; }
    let ok = await show(s); if (!ok) { start(); ok = await show(s, 90); }
    if (!ok) { never++; console.log(`::error::${dir}: ${s.who} ${s.path} was never shown`); if (never > 5) throw new Error('the app does not answer'); continue; }
    await still(file(dir, s), s); taken++;
  }
}
if (arg('window')) { const [size, dpi] = arg('window').split('@'); adb('shell', 'wm', 'size', size); adb('shell', 'wm', 'density', dpi); }
const POSES = DUO ? { closed: ['close'], open: ['open'], turned: ['open', 'portrait'] } : { '': [] };
const pose = (p) => { const [hinge, turn] = POSES[p]; if (hinge) { duo(hinge); if (hinge === 'open') duo('rotate', turn ?? 'landscape'); } };
look(LOOKS[0]); start(); await nap(8000);
const main = screens.filter((s) => s.path === '/' || /^\/(catalog|quote|checkout|cart|contact|product\/.*|account\/orders.*|shop\/jobs\/.*|investor|staff|staff\/orders.*|staff\/leads.*|admin\/settings)$/.test(s.path));
for (const l of LOOKS) {
  look(l);
  for (const p of Object.keys(POSES)) { pose(p); await nap(1500); await walk([NAME, p, l].filter(Boolean).join('-'), l === LOOKS[0] && p !== 'turned' ? screens : main); }
}
if (DUO) {   // a fold in the middle of a page: the same page, before and after
  look('light');
  for (const s of main.slice(0, 12)) {
    if (Date.now() > until) break;
    pose('closed'); if (!(await show(s))) continue;
    for (const p of ['closed', 'open', 'turned', 'closed']) { pose(p); await nap(1200); shot(file(`${NAME}-fold`, s).replace('.png', `-${++taken}-${p}.png`)); }
  }
}
console.log(`${NAME}: ${taken} pictures of ${screens.length} pages, ${never} pages never shown`);
const errors = await (await fetch(`${SERVER}/errors`)).json();
for (const e of errors) console.log(`::error::the app reported on ${e.path}: ${e.message}\n${e.stack}`);
process.exit(never || !taken || errors.length ? 1 : 0);
