#!/usr/bin/env node
// The test server the app's web preview and the Simulator builds read their pages from. Made-up people only; no secret.
//   node scripts/preview/server.mjs --site http://127.0.0.1:3102 --web /tmp/web --record /tmp/pages    in front of a local site, and keeps every answer
//   node scripts/preview/server.mjs --replay /tmp/pages                                                 the kept answers, with no site (on the Mac)
// GET /tour is the page the test server wants on the phone now (src/tour.ts); POST /tour sets it; GET /tour/seen says what the app shows.
// GET /errors lists every error the app itself sent (kit problem.tsx): a page can be "shown" and still say that it did not open.
// POST /offline {on} hangs up on everything but the tour; GET /uploaded lists the pictures that arrived in replay (use.mjs).
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const PORT = Number(arg('port', '4600')), SITE = arg('site'), WEB = arg('web'), RECORD = arg('record'), REPLAY = arg('replay');
const HERE = `http://localhost:${PORT}`;
const PUBLIC = path.resolve(import.meta.dirname, '../../../../public');
const TYPE = { '.js': 'text/javascript', '.html': 'text/html; charset=utf-8', '.png': 'image/png', '.ttf': 'font/ttf', '.json': 'application/json', '.svg': 'image/svg+xml', '.ico': 'image/x-icon', '.css': 'text/css' };
if (RECORD) mkdirSync(RECORD, { recursive: true });
let tour = { n: 0 }, seen = { n: 0 };
const errors = [], uploaded = [], talk = [];
let offline = false;

const short = (s) => createHash('sha256').update(s).digest('hex').slice(0, 24);
const names = (req, url, body) => { const who = req.headers.authorization ?? '-'; const base = `${req.method} ${who} ${url}`; return [short(`${base} ${body}`), short(base)]; };
const read = (req) => new Promise((r) => { const b = []; req.on('data', (d) => b.push(d)); req.on('end', () => r(Buffer.concat(b))); });
const send = (res, a) => { res.writeHead(a.status, { 'content-type': a.type, 'cache-control': 'no-store' }); res.end(a.body); };
const json = (res, x) => send(res, { status: 200, type: 'application/json', body: JSON.stringify(x) });

async function fromSite(req, url, body) {
  const headers = {};
  for (const k of ['authorization', 'content-type', 'accept', 'x-zillions-build']) if (req.headers[k]) headers[k] = req.headers[k];
  // each screen counts as its own phone, so a walk through every page is not slowed by the per-phone limits
  headers['x-real-ip'] = `198.51.${Math.floor(Math.random() * 250)}.${1 + Math.floor(Math.random() * 250)}`;
  const r = await fetch(SITE + url, { method: req.method, headers, body: body.length ? body : undefined, redirect: 'manual' });
  const type = r.headers.get('content-type') ?? 'application/octet-stream';
  let out = Buffer.from(await r.arrayBuffer());
  if (/json|text/.test(type)) out = Buffer.from(out.toString('utf8').replaceAll(SITE, HERE).replaceAll(SITE.replace('127.0.0.1', 'localhost'), HERE));
  return { status: r.status, type, body: out };
}
createServer(async (req, res) => {
  const url = req.url ?? '/', file = url.split('?')[0];
  try {
    if (file === '/tour/seen') return req.method === 'POST' ? (seen = JSON.parse((await read(req)).toString() || '{}'), json(res, { ok: true })) : json(res, seen);
    if (file === '/tour') return req.method === 'POST' ? (tour = JSON.parse((await read(req)).toString() || '{}'), json(res, { ok: true })) : json(res, tour);
    if (file === '/errors') return json(res, errors);
    if (file === '/uploaded') return json(res, uploaded);
    if (file === '/offline') { offline = JSON.parse((await read(req)).toString() || '{}').on === true; return json(res, { ok: true }); }
    if (offline) return req.socket.destroy();
    const body = await read(req);
    if (file === '/api/client-error' && req.method === 'POST') { errors.push(JSON.parse(body.toString() || '{}')); return json(res, { ok: true }); }
    if (WEB && !file.startsWith('/api/')) {
      const f = path.join(WEB, path.normalize(decodeURIComponent(file)));
      if (f.startsWith(WEB) && existsSync(f) && statSync(f).isFile()) {
        // a browser has no text size of the phone: the app asks for it and gets the one look.mjs --grow sets
        const body = f.endsWith('.js') ? readFileSync(f, 'utf8').replaceAll('fontScale:1', 'fontScale:(window.__grow||1)') : readFileSync(f);
        return send(res, { status: 200, type: TYPE[path.extname(f)] ?? 'application/octet-stream', body });
      }
      if (/text\/html/.test(req.headers.accept ?? '')) return send(res, { status: 200, type: TYPE['.html'], body: readFileSync(path.join(WEB, 'index.html')) });
    }
    // the map's own files, which the web preview never asks for: without them the Live map of a Simulator is one empty colour
    if (REPLAY && file.startsWith('/live-map/')) {
      const f = path.join(PUBLIC, path.normalize(decodeURIComponent(file)));
      if (f.startsWith(path.join(PUBLIC, 'live-map')) && existsSync(f) && statSync(f).isFile()) return send(res, { status: 200, type: TYPE[path.extname(f)] ?? 'application/octet-stream', body: readFileSync(f) });
    }
    // a picture sent to the designer: kept answers hold none, so it is answered as the site does when a real picture came
    if (REPLAY && req.method === 'POST' && file.endsWith('/shop/upload')) {
      const picture = body.includes(Buffer.from([0x89, 0x50, 0x4e, 0x47])) || body.includes(Buffer.from([0xff, 0xd8, 0xff]));
      if (!picture) return send(res, { status: 400, type: 'application/json', body: JSON.stringify({ ok: false, code: 'bad_file', error: 'This is not a picture.' }) });
      uploaded.push({ bytes: body.length });
      return json(res, { ok: true, data: { key: `designs/test-${uploaded.length}.png`, url: `${HERE}/api/files/designs/test-${uploaded.length}.png`, previewable: true } });
    }
    // a chat in replay: one made-up talk, answered at once, so a run can see whether the answer stays in sight above the keyboard
    if (REPLAY && req.method === 'POST' && file.endsWith('/shop/chat')) {
      const b = JSON.parse(body.toString() || '{}');
      const add = (sender, text) => talk.push({ id: talk.length + 1, sender, body: text });
      if (b.action === 'open' && !talk.length) add('ai', 'Hi, this is Zillions. What can we help you with?');
      if (b.action === 'send') { add('visitor', String(b.text)); add('ai', 'Your order is on time. It ships on Monday, and you get an email with the tracking number.'); }
      if (['open', 'send', 'poll', 'typing'].includes(b.action)) return json(res, { ok: true, data: { ok: true, status: 'ai', has_contact: false, token: 'a'.repeat(64), messages: talk.filter((m) => m.id > Number(b.after ?? 0)) } });
    }
    if (REPLAY) {
      for (const n of names(req, url, body.toString('latin1'))) {
        const f = path.join(REPLAY, n);
        if (existsSync(f)) { const h = JSON.parse(readFileSync(`${f}.head`, 'utf8')); return send(res, { ...h, body: readFileSync(f) }); }
      }
      return send(res, { status: 404, type: 'application/json', body: JSON.stringify({ ok: false, code: 'not_found', error: 'This page was not kept.' }) });
    }
    const a = await fromSite(req, url, body);
    if (RECORD && a.status < 500 && a.status !== 429) for (const n of names(req, url, body.toString('latin1'))) { writeFileSync(path.join(RECORD, n), a.body); writeFileSync(path.join(RECORD, `${n}.head`), JSON.stringify({ status: a.status, type: a.type })); }
    send(res, a);
  } catch (e) { send(res, { status: 502, type: 'text/plain', body: String(e) }); }
}).listen(PORT, () => console.log(`test server on ${HERE}`));
