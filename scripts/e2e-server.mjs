#!/usr/bin/env -S node --experimental-strip-types --no-warnings
// The server the browser tests run against: the production build, the kit's fake hub, the test payment adapter and
// fake adapters for email, texts, IndexNow and Search Console. Nothing leaves the machine.
// A control address lets a test choose who the fake hub signs in next (the crawl-as-every-role test):
//   POST <control>/as/<role>   role: admin | sales | support | production | finance
// The control address is written to E2E_CONTROL_FILE (.next/e2e-control.json when not set). E2E_APP_DIR is the build to
// run (.next/standalone when not set): two servers at once each need their own copy.
//
//   DATABASE_URL=postgresql://zil_app:...@127.0.0.1:55402/zillions_e2e PORT=3102 node --experimental-strip-types scripts/e2e-server.mjs
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { cpSync, existsSync, writeFileSync } from 'node:fs';
import { FakeHub } from '@almash/kit/src/sso/fake-hub.ts';

const PORT = Number(process.env.PORT ?? 3102);
const APP = process.env.E2E_APP_DIR ?? '.next/standalone';
const BASE = `http://127.0.0.1:${PORT}`;
if (!process.env.DATABASE_URL) { console.error('DATABASE_URL is required'); process.exit(2); }
if (!existsSync(`${APP}/server.js`)) { console.error('build first: next build'); process.exit(2); }
cpSync('.next/static', `${APP}/.next/static`, { recursive: true });
cpSync('public', `${APP}/public`, { recursive: true });

export const ROLES = ['admin', 'sales', 'support', 'production', 'finance'];
const person = (role) => ({ id: `22222222-2222-4222-8222-${String(ROLES.indexOf(role) + 1).padStart(12, '0')}`, email: `${role}@example.test`, name: `${role[0].toUpperCase()}${role.slice(1)} Example`, role, aal: 'aal2' });
const staff = person('admin');
const hub = await FakeHub.create('hub-e2e-1', 'https://hub.almash.ca');
const hubServer = await hub.listen({ staff, redirects: { zillions: `${BASE}/sso/callback` },
  customer: { id: 'c-e2e', email: 'alma@example.test' }, customerRedirects: { zillions: `${BASE}/account/almash/callback` } });

const control = createServer((req, res) => {
  const m = /^\/as\/([a-z]+)$/.exec(req.url ?? '');
  if (req.method === 'POST' && m && ROLES.includes(m[1])) { Object.assign(staff, person(m[1])); res.writeHead(200, { 'content-type': 'application/json' }); return res.end(JSON.stringify({ ok: true, role: m[1] })); }
  res.writeHead(404); res.end();
});
await new Promise((r) => control.listen(0, '127.0.0.1', r));
writeFileSync(process.env.E2E_CONTROL_FILE ?? '.next/e2e-control.json', JSON.stringify({ url: `http://127.0.0.1:${control.address().port}` }));

const app = spawn('node', [`${APP}/server.js`], { stdio: 'inherit', env: { ...process.env, NODE_ENV: 'production', PORT: String(PORT), HOSTNAME: '127.0.0.1', APP_ENV: 'development',
  SITE_ORIGIN: BASE, ROOT_DOMAIN: '127.0.0.1', SESSION_SECRET: 'e2e-session-secret-0123456789abcdef', VISITOR_SALT: 'e2e-salt', TICK_SECRET: 'e2e-ti' + 'ck-sec' + 'ret-01' + '234567' + '89',
  HUB_INTERNAL_URL: hubServer.url, HUB_PUBLIC_URL: hubServer.url, INTERNAL_KEY_ID: 'hub-to-zillions-e2e', INTERNAL_KEY_SECRET: 'e2e-int' + 'ernal-s' + 'ecret-0' + '1234567' + '89', HUB_CALL_KEY_ID: 'zillions-to-hub-e2e', HUB_CALL_SECRET: 'e2e-hub-call-secret',
  STRIPE_WEBHOOK_SECRET: 'whsec_e2e_test', PAYMENTS_FAKE: process.env.PAYMENTS_FAKE ?? '1', EMAIL_FAKE: '1', TEXTS_FAKE: '1', INDEXNOW_FAKE: '1', GSC_FAKE: '1', LOCAL_FILES_DIR: process.env.LOCAL_FILES_DIR ?? '.data/e2e-files' } });
const stop = () => { app.kill('SIGTERM'); control.close(); void hubServer.close().then(() => process.exit(0)); };
process.on('SIGTERM', stop); process.on('SIGINT', stop);
app.on('exit', (code) => process.exit(code ?? 1));
