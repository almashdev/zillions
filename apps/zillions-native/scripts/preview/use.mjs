#!/usr/bin/env node
// What a picture of a page cannot prove, done on the iPhone Simulator the way a person does it (REQ-037): a photo from the library
// goes up in the designer, words are typed in the lowest field of a form and of a staff page, and pages opened before open again
// with no signal. The app and server.mjs are already there (apps-sim.yml).
//   node scripts/preview/use.mjs --screens screens.json --out shots --ios <udid> [--duo <path of duoctl>]
// With --duo only the typing, on the iPhone Duo closed and then opened wide, and a half-written form while it opens and folds.
import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import path from 'node:path';

const arg = (k) => process.argv[process.argv.indexOf(`--${k}`) + 1];
const ID = arg('ios'), OUT = path.resolve(arg('out'), 'use'), DUO = process.argv.includes('--duo') && arg('duo'), SERVER = 'http://localhost:4600', HERE = path.join(import.meta.dirname, 'use-check');
const screens = JSON.parse(readFileSync(arg('screens'), 'utf8'));
const nap = (ms) => new Promise((r) => setTimeout(r, ms));
const simctl = (...a) => execFileSync('xcrun', ['simctl', ...a], { encoding: 'utf8', timeout: 180_000 });
// a test of minutes leaves the kept connection closed at the other end: ask once more
const ask = (p, o) => fetch(`${SERVER}${p}`, o).catch(() => nap(500).then(() => fetch(`${SERVER}${p}`, o)));
const post = (p, x) => ask(p, { method: 'POST', body: JSON.stringify(x) });
let bad = 0, n = Date.now();
const fail = (m) => { bad++; console.log(`::error::${m}`); };
mkdirSync(OUT, { recursive: true });
/** the iPhone's own report says that the app closed, also when every step went on without it */
function crashes() {
  const dir = path.join(homedir(), 'Library/Logs/DiagnosticReports');
  for (const f of existsSync(dir) ? readdirSync(dir) : []) {
    if (!/^Zillions.*\.ips$/.test(f)) continue;
    copyFileSync(path.join(dir, f), path.join(OUT, f)); fail(`the app closed by itself: ${f}`);
  }
}

async function show(who, at) {
  const s = screens.find((x) => x.who === who && at.test(x.path));
  if (!s) throw new Error(`no kept page of ${who} fits ${at}`);
  await post('/tour', { n: ++n, path: s.path, tokens: s.tokens });
  for (let i = 0; i < 400; i++) { if ((await (await ask('/tour/seen')).json()).n === n) { await nap(2500); return; } await nap(250); }
  fail(`${who} ${s.path} was never shown`);
}
const xcode = (action, more, env = {}) => spawnSync('xcodebuild', [action, '-project', 'UseCheck.xcodeproj', '-scheme', 'UseCheck', '-destination', `id=${ID}`, '-derivedDataPath', 'build', ...more, 'CODE_SIGN_IDENTITY=-'],
  { cwd: HERE, encoding: 'utf8', maxBuffer: 1 << 28, timeout: 1_500_000, env: { ...process.env, ...env } });
const said = (r) => [...new Set(`${r.stdout}\n${r.stderr}`.split('\n').filter((l) => /SEEN|error:/.test(l)))].join('\n');
/** `open`: the button to press first, for a field that stands in a sheet; `answer`: words that come back once the text is sent */
function use(test, name, field = '', open = '', answer = '') {
  // the test itself only sees the outer screen of an iPhone Duo: a helper takes the screen in use each time the test has written what it shows
  const eye = DUO && spawn('python3', [path.join(HERE, 'duo-eye.py'), DUO, ID, OUT, name], { stdio: 'inherit' });
  const r = xcode('test-without-building', [`-only-testing:UseCheck/UseCheck/${test}`], { TEST_RUNNER_OUT: OUT, TEST_RUNNER_NAME: name, TEST_RUNNER_FIELD: field, TEST_RUNNER_OPEN: open, TEST_RUNNER_ANSWER: answer, TEST_RUNNER_DUO: DUO ? 'yes' : '' });
  if (eye) eye.kill();
  console.log(`${name}: ${r.status === 0 ? 'ok' : 'FAILED'}\n${said(r)}`);
  if (r.status !== 0) fail(`${name}: ${said(r).split('\n').find((l) => l.includes('error:')) ?? 'the test did not run'}`);
}

simctl('launch', ID, 'ink.zillions.app'); await nap(8000);
if (!DUO) simctl('addmedia', ID, path.resolve(import.meta.dirname, '../../../zillions/assets/icon-only.png'));
execFileSync('xcodegen', ['-q'], { cwd: HERE });
const built = xcode('build-for-testing', []);
if (built.status !== 0) fail(`the use check did not build\n${said(built)}`);
else if (DUO) {
  const fold = async (pose) => {
    const go = () => execFileSync('python3', [DUO, '-d', ID, pose], { timeout: 120_000 });
    try { go(); } catch { await nap(20_000); go(); }   // a busy Mac can hang on one fold
    await nap(5000);
  };
  for (const pose of ['close', 'open']) {
    await fold(pose);
    await show('visitor', /^\/contact$/); use('testTyping', `duo-${pose}-contact-form`, 'Message *');
    await show('visitor', /^\/chat$/); use('testTyping', `duo-${pose}-chat`, 'Your message', '', 'ships on Monday');
    await show('admin', /^\/staff\/leads\/./); use('testTyping', `duo-${pose}-staff-text`, 'Message (signed with your first name)', 'Send text');
  }
  for (const [who, at, name, field, open] of [['visitor', /^\/contact$/, 'contact-form', 'Message *', ''], ['admin', /^\/staff\/leads\/./, 'staff-text', 'Message (signed with your first name)', 'Send text']]) {
    await fold('close'); await show(who, at); use('testFold', `duo-fold-${name}`, field, open);
  }
  crashes();
  process.exit(bad ? 1 : 0);
} else {
  await show('visitor', /^\/product\//); use('testUpload', 'upload');
  await show('visitor', /^\/contact$/); use('testTyping', 'contact-form', 'Message *');
  await show('visitor', /^\/chat$/); use('testTyping', 'chat', 'Your message', '', 'ships on Monday');
  await show('admin', /^\/staff\/leads\/./); use('testTyping', 'staff-text', 'Message (signed with your first name)', 'Send text');
}
const got = await (await ask('/uploaded')).json();
console.log(`photos the server got: ${JSON.stringify(got)}`);
if (!got.length) fail('no photo reached the server');

// no signal: every address but the tour's hangs up, as a phone without a network sees it
const again = [['visitor', /^\/product\//, 'product'], ['customer', /^\/account\/orders\/./, 'customer-order'], ['admin', /^\/staff\/orders$/, 'staff-orders'], ['admin', /^\/staff\/leads\/./, 'staff-lead']];
for (const [who, at, name] of again) {
  await show(who, at); simctl('io', ID, 'screenshot', '--type=png', `${OUT}/${name}-online.png`);
  await post('/offline', { on: true });
  await show(who, at); await nap(3000); simctl('io', ID, 'screenshot', '--type=png', `${OUT}/${name}-no-signal.png`);
  await post('/offline', { on: false });
}
crashes();
process.exit(bad ? 1 : 0);
