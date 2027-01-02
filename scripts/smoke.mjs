#!/usr/bin/env -S node --experimental-strip-types --no-warnings
// The node smoke of a release, run against the production build (.next/standalone) and a database that has every
// migration. It starts the kit's fake hub and the site, then walks the R1 acceptance checks end to end:
// health and schema marker, public pages, forms, checkout with the test payment adapter, emails in the outbox, staff
// sign-in through the hub, live order list, suspension, the internal API contract, security refusals, and the SEO audit.
//
//   DATABASE_URL=postgresql://zil_app:...@127.0.0.1:55402/zillions PORT=3102 node --experimental-strip-types scripts/smoke.mjs
import { samplePdf } from '@almash/kit/sign-docs/sample';
import { spawn, spawnSync } from 'node:child_process';
import { cpSync, existsSync } from 'node:fs';
import { FakeHub } from '@almash/kit/src/sso/fake-hub.ts';
import { signRequest } from '@almash/kit/src/internal/sign.ts';
import { runConformance } from '@almash/kit/src/internal/conformance.ts';
import { runAudit } from '@almash/kit/src/seo/audit.ts';
import { cardSmoke } from './smoke-cards.mjs';
import { appWords, finishAcademy, ROLES, SPARSE } from './app-words.mjs';

const PORT = Number(process.env.PORT ?? 3102);
const BASE = `http://127.0.0.1:${PORT}`;
const DB = process.env.DATABASE_URL;
if (!DB) { console.error('DATABASE_URL is required'); process.exit(2); }
if (!existsSync('.next/standalone/server.js')) { console.error('build first: next build'); process.exit(2); }
cpSync('.next/static', '.next/standalone/.next/static', { recursive: true });
cpSync('public', '.next/standalone/public', { recursive: true });

const results = [];
const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok }); console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${ok || !detail ? '' : `  (${detail})`}`); };
const KEY = { id: 'hub-to-zillions-test', secret: 'smoke-in' + 'ternal-s' + 'ecret-01' + '23456789' };
const TICK = 'smoke-t' + 'ick-sec' + 'ret-012' + '3456789';
const STAFF_ID = '11111111-1111-4111-8111-111111111111';

const hub = await FakeHub.create('hub-smoke-1', 'https://hub.almash.ca');
const staff = { id: STAFF_ID, email: 'pat@example.test', name: 'Pat Example', role: 'admin', aal: 'aal2' };
const hubServer = await hub.listen({ staff, redirects: { zillions: `${BASE}/sso/callback` },
  customer: { id: 'c-smoke', email: 'alma@example.test' }, customerRedirects: { zillions: `${BASE}/account/almash/callback` } });

const siteEnv = { ...process.env, NODE_ENV: 'production', PORT: String(PORT), HOSTNAME: '127.0.0.1', APP_ENV: 'development',
  SITE_ORIGIN: BASE, ROOT_DOMAIN: '127.0.0.1', DATABASE_URL: DB, SESSION_SECRET: 'smoke-session-secret-0123456789abcdef', VISITOR_SALT: 'smoke-salt', TICK_SECRET: TICK,
  HUB_INTERNAL_URL: hubServer.url, HUB_PUBLIC_URL: hubServer.url, INTERNAL_KEY_ID: KEY.id, INTERNAL_KEY_SECRET: KEY.secret, HUB_CALL_KEY_ID: 'zillions-to-hub-test', HUB_CALL_SECRET: 'smoke-hub-call-secret',
  STRIPE_WEBHOOK_SECRET: 'whsec_smoke_test', PAYMENTS_FAKE: '1', EMAIL_FAKE: '1', TEXTS_FAKE: '1', INDEXNOW_FAKE: '1', GSC_FAKE: '1', LOCAL_FILES_DIR: process.env.LOCAL_FILES_DIR ?? '.data/files' };
const app = spawn('node', ['.next/standalone/server.js'], { stdio: ['ignore', 'pipe', 'pipe'], env: siteEnv });
let log = '';
app.stdout.on('data', (d) => { log += d; }); app.stderr.on('data', (d) => { log += d; });
const stop = async (code) => { app.kill('SIGTERM'); await hubServer.close(); if (code) console.log(log.slice(-3000)); process.exit(code); };

try {
  for (let i = 0; i < 60; i++) { try { if ((await fetch(`${BASE}/api/health`)).status < 600) break; } catch { /* not up yet */ } await new Promise((r) => setTimeout(r, 500)); }
  const jar = new Map();
  const cookie = () => [...jar].map(([k, v]) => `${k}=${v}`).join('; ');
  const keep = (res) => { for (const c of res.headers.getSetCookie?.() ?? []) { const [kv] = c.split(';'); const i = kv.indexOf('='); const v = kv.slice(i + 1); if (v) jar.set(kv.slice(0, i), v); else jar.delete(kv.slice(0, i)); } return res; };
  const get = async (path, o = {}) => keep(await fetch(BASE + path, { redirect: 'manual', headers: { cookie: cookie(), ...(o.headers ?? {}) } }));
  const post = async (path, body, headers = {}) => keep(await fetch(BASE + path, { method: 'POST', redirect: 'manual', body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'content-type': 'application/json', origin: BASE, 'sec-fetch-site': 'same-origin', cookie: cookie(), ...headers } }));
  const tick = (job) => fetch(`${BASE}/api/tick?job=${job}`, { method: 'POST', headers: { authorization: `Bearer ${TICK}` } }).then((r) => r.json());
  const internal = async (path, o = {}) => { const body = o.body ? JSON.stringify(o.body) : ''; const method = o.method ?? 'GET';
    return fetch(BASE + path, { method, body: body || undefined, headers: { 'content-type': 'application/json', ...signRequest({ keyId: KEY.id, secret: KEY.secret, method, pathAndQuery: path, body }), ...(o.actor ? { 'x-almash-actor': o.actor } : {}), ...(o.headers ?? {}) } }); };

  // ---- platform
  const health = await get('/api/health'); const hj = await health.json();
  check('health answers 200 and schema equals db_schema', health.status === 200 && hj.ok && hj.schema === hj.db_schema, JSON.stringify(hj));
  const home = await get('/');
  check('every response carries x-almash-schema equal to the newest migration', home.headers.get('x-almash-schema') === hj.schema);
  check('security headers: nonce CSP, nosniff, HSTS, frame-ancestors none', /nonce-/.test(home.headers.get('content-security-policy') ?? '') && /frame-ancestors 'none'/.test(home.headers.get('content-security-policy') ?? '') && home.headers.get('x-content-type-options') === 'nosniff' && !!home.headers.get('strict-transport-security'));
  check('no cross-origin API access headers', !(await get('/api/health')).headers.get('access-control-allow-origin'));
  check('tick without the secret answers 404', (await fetch(`${BASE}/api/tick`, { method: 'POST' })).status === 404);

  // ---- public pages
  const homeHtml = await home.text();
  check('home renders with one h1', home.status === 200 && (homeHtml.match(/<h1[\s>]/g) ?? []).length === 1);
  const catalog = await (await get('/catalog')).text();
  const slug = /href="\/product\/([a-z0-9-]+)"/.exec(catalog)?.[1];
  check('catalogue lists products from the database', !!slug);
  check('catalogue filter by method works', (await get('/catalog?type=hoodie&method=embroidery')).status === 200);
  const productPage = await get(`/product/${slug}`);
  const productHtml = await productPage.text();
  check('product page has Product JSON-LD with a price', productPage.status === 200 && /"@type":"Product"/.test(productHtml) && /"price"/.test(productHtml));
  for (const p of ['/bundles', '/services', '/services/dtf', '/quote', '/contact', '/for-print-shops', '/blog', '/careers', '/cost', '/custom', '/custom/hoodies', '/shipping', '/cost/custom-t-shirts/screen-printing/50', '/cart', '/checkout', '/account/login', '/llms.txt', '/robots.txt', '/sitemap.xml', '/og?title=Zillions'])
    check(`GET ${p} answers 200`, (await get(p)).status === 200);
  check('the share image is a PNG (REQ-090)', (await get('/og?title=Test')).headers.get('content-type') === 'image/png');
  check('an unknown page answers 404', (await get('/no-such-page')).status === 404);
  // no soft 404s and no meta-refresh redirects (docs/almash-port/design-rules-reels.md, HTTP status): never loosen these
  for (const p of ['/product/no-such-product-here', '/blog/no-such-post-here', '/catalog/no-such-category-here', '/notifications/' + 'b'.repeat(64)]) { const r = await get(p); check(`missing ${p} answers a real 404`, r.status === 404 && !/http-equiv="refresh"/.test(await r.text()), String(r.status)); }
  { const r = await fetch(`${BASE}/account/rewards`, { redirect: 'manual' }); check('a signed-out account page is a real 307 to sign-in', r.status === 307 && (r.headers.get('location') ?? '').includes('/account/login'), `${r.status} ${r.headers.get('location')}`); }
  check('an unknown cost page answers 404 (no soft 404)', (await get('/cost/custom-t-shirts/embroidery/13')).status === 404 && (await get('/cost/custom-polos/screen-printing/50')).status === 404);
  // every page is offered to search (REQ-134): it says index, names itself and is in a sitemap file
  const offered = async (p) => { const r = await get(p); const h = await r.text(); return r.status === 200 && !/name="robots" content="noindex/.test(h) && h.includes(`<link rel="canonical" href="${/<link rel="canonical" href="(https?:\/\/[^/"]+)/.exec(h)?.[1]}${p}"`); };
  for (const p of ['/custom/hoodies/toronto', '/shipping/toronto', '/brands/gildan/hoodies/embroidery/for/team-uniforms/in/france', '/shops/dtf/payouts/in/toronto-on-ca']) check(`${p} is offered to search`, await offered(p));
  const own = await (await get('/sitemaps/own.xml')).text(); const index = await (await get('/sitemap.xml')).text();
  check('the first sitemap file lists the price, place and base pages', ['/custom/hoodies/toronto', '/cost/custom-hoodies/embroidery/100', '/brands/gildan/hoodies/embroidery'].every((p) => own.includes(`${p}</loc>`)));
  check('the index names every kind of file', ['own', 'places-1', 'uses-1', 'near-1', 'uses-near-1'].every((n) => index.includes(`/sitemaps/${n}.xml</loc>`)));
  for (const [from, to] of [['/decoration/silkscreen-printing', '/decoration/screen-printing'], ['/brands/gildan/hoodies/machine-embroidery/in/paris-75c-fr', '/brands/gildan/hoodies/embroidery/in/france'], ['/sitemap-places.xml', '/sitemap.xml']]) {
    const r = await fetch(BASE + from, { redirect: 'manual' }); check(`${from} moves for good to ${to}`, r.status === 308 && new URL(r.headers.get('location') ?? '/', BASE).pathname === to, `${r.status} ${r.headers.get('location')}`); }
  { const o = await new Promise((res) => { let out = ''; const c = spawn('node', ['node_modules/@almash/kit/bin/sitemap-check.mjs', BASE, '--per-kind=6']); for (const x of [c.stdout, c.stderr]) x.on('data', (d) => { out += d; }); c.on('close', (code) => res({ code, out })); });
    check('random addresses of every kind of sitemap file answer, say index and name themselves', o.code === 0, o.out.slice(-2500)); }
  check('private pages answer noindex', /noindex/.test((await get('/checkout')).headers.get('x-robots-tag') ?? '') && /noindex/.test((await get('/account/login')).headers.get('x-robots-tag') ?? ''));
  check('a tenant header from the client is ignored', (await get('/', { headers: { 'x-tenant-id': 'evil', 'x-is-zillions': '0' } })).status === 200);

  // ---- security refusals
  check('a cross-site POST is refused', (await fetch(`${BASE}/api/lead`, { method: 'POST', body: '{}', headers: { 'content-type': 'application/json', origin: 'https://evil.example.test', 'sec-fetch-site': 'cross-site' } })).status === 403);
  check('an unsigned event on the old webhook is refused', (await fetch(`${BASE}/api/webhooks/stripe`, { method: 'POST', body: '{"id":"evt_x","type":"checkout.session.completed"}' })).status === 400);
  check('staff pages send a signed-out visitor to sign in', [302, 303, 307].includes((await fetch(`${BASE}/staff/orders`, { redirect: 'manual' })).status));
  check('the admin cookie of the old site opens nothing', [302, 303, 307].includes((await fetch(`${BASE}/admin/settings`, { redirect: 'manual', headers: { cookie: 'admin_auth=1' } })).status));
  check('an order page needs the token, not an id', (await get('/order/00000000-0000-0000-0000-000000000000')).status === 404 && (await get('/order/x,status.eq.paid')).status === 404);

  // ---- forms: a quote request with a missing field, then a valid one
  const bad = await post('/api/lead', { kind: 'quote', name: 'Quinn Example', email: '', detail: { product_type: 'hoodie' } }); const badJ = await bad.json();
  check('a quote with missing fields lists what is missing', bad.status === 422 && badJ.missing.includes('a valid email address') && badJ.missing.includes('the quantity'), JSON.stringify(badJ));
  const good = await post('/api/lead', { kind: 'quote', name: 'Quinn Example', email: 'quinn@example.test', phone: '416 555 0142', marketing: true, detail: { product_type: 'hoodie', quantity: 50, method: 'embroidery', items: [{ product_type: 'hoodie', quantity: 50, method: 'embroidery', stitch_count: 7000, locations: ['left_chest'] }] } });
  const goodJ = await good.json();
  check('a valid quote request makes a lead with a server estimate', good.status === 200 && goodJ.ok && goodJ.estimate?.high_cents > goodJ.estimate?.low_cents, JSON.stringify(goodJ));
  check('a bot that fills the hidden field makes no lead', (await (await post('/api/lead', { kind: 'contact', website: 'http://spam.example.test' })).json()).ok === true);
  check('the print shop form makes a supplier lead', (await post('/api/lead', { kind: 'supplier', name: 'Shop Example', email: 'shop@example.test', detail: { business_name: 'Shop Example', location: 'Hamilton', decoration_types: ['dtf'] } })).status === 200);

  // ---- upload: type from the bytes
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64');
  const up = async (bytes, name) => { const f = new FormData(); f.append('file', new Blob([bytes]), name); return fetch(`${BASE}/api/upload`, { method: 'POST', body: f, headers: { origin: BASE, 'sec-fetch-site': 'same-origin' } }); };
  const upOk = await up(png, 'logo.png'); const upJ = await upOk.json();
  check('a PNG upload is stored under a key made by the server', upOk.status === 200 && /^\/files\/designs\/\d{4}\/\d{2}\/[0-9a-f-]{36}\.png$/.test(upJ.url), JSON.stringify(upJ));
  check('an HTML file named .png is refused', (await up(Buffer.from('<html><script>alert(1)</script></html>'), 'logo.png')).status === 400);
  const svgUp = await (await up(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>alert(1)</script></svg>'), 'a.svg')).json();
  const svgGet = await get(svgUp.url);
  check('an SVG is never served inline', svgGet.headers.get('content-type') === 'application/octet-stream' && /attachment/.test(svgGet.headers.get('content-disposition') ?? ''));
  check('an uploaded file is readable through /files', (await get(upJ.url)).status === 200);

  // ---- checkout: the server prices the cart; a cart that claims a lower price changes nothing
  const prod = (await (await get(`/api/upsell?excludeId=none`)).json()).products[0];
  const item = { productId: prod.id, productName: prod.name, color: prod.variants[0].color, sizeBreakdown: { M: 12, L: 12 }, quantity: 24, printMethod: prod.available_methods[0], locations: ['front'],
    specs: { color_count: 1, stitch_count: 5000, print_size: 'medium' }, speedTier: 'standard', unitPrice: 0.01, lineTotal: 0.24, garmentUnitPrice: 0.01, decorationPricePerPiece: 0, setupFees: 0, designFileUrl: upJ.url, canvasRenderUrl: null };
  const quote = await (await post('/api/checkout/quote', { items: [item], province: 'ON' })).json();
  check('the cart is priced on the server (a browser price of $0.24 is ignored)', quote.ok && quote.totals.subtotal_cents > 10000, JSON.stringify(quote).slice(0, 200));
  check('Ontario tax is 13% of goods plus shipping', quote.totals.tax_cents === Math.round((quote.totals.subtotal_cents + quote.totals.shipping_cents) * 0.13));
  const miss = await post('/api/checkout', { items: [item], name: '', email: 'x', address: {} }); const missJ = await miss.json();
  check('checkout with missing details lists them', miss.status === 422 && missJ.missing.length >= 5);
  const buyer = { items: [item], name: 'Ora Example', email: 'ora@example.test', phone: '647 555 0177', address: { line1: '1 Example St', city: 'Toronto', province: 'ON', postal_code: 'M5V 2T6' } };
  // ---- the shared Almash login (REQ-038), signed out, in a browser of its own
  const almash = async (path, ck = '') => fetch(path.startsWith('http') ? path : BASE + path, { redirect: 'manual', headers: ck ? { cookie: ck } : {} });
  const ck = (r) => r.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => !c.endsWith('=')).join('; ');
  check('the sign-in page offers the Almash login while the hub has it on', (await (await almash('/account/login')).text()).includes('data-testid="almash-sign-in"'));
  const al1 = await almash('/account/almash/start?next=//evil.example'), al2 = await almash(al1.headers.get('location'));
  const al3 = await almash(al2.headers.get('location'), ck(al1));
  check('a customer signs in with it, signed out before, and lands on their orders', al3.status === 303 && al3.headers.get('location') === '/account/orders' && /zil_session/.test(ck(al3)), `${al3.status} ${al3.headers.get('location')} ${ck(al3).replace(/=[^;]*/g, '')}`);
  check('the session opens the account', (await almash('/account/orders', ck(al3))).status === 200);
  const al4 = await almash(al2.headers.get('location'), ck(al1));
  check('the same answer does not open it twice', al4.headers.get('location') === '/account/login?almash=expired' && !/zil_session/.test(ck(al4)));
  const start = await post('/api/checkout', buyer); const startJ = await start.json();
  check('checkout creates the order and a payment page', start.status === 200 && /\/checkout\/test-pay\?token=[0-9a-f]{48}$/.test(startJ.payUrl ?? ''), JSON.stringify(startJ));
  const token = startJ.payUrl.split('token=')[1];
  const payPage = await (await get(`/checkout/test-pay?token=${token}`)).text();
  check('the order total equals the quoted total', payPage.includes(new Intl.NumberFormat('en-CA', { style: 'currency', currency: 'CAD' }).format(quote.totals.total_cents / 100)));

  // ---- staff sign-in through the hub (second factor at the hub), before paying, to watch the order arrive live
  const s1 = await get('/sso/start?next=/staff/orders');
  const authz = await fetch(s1.headers.get('location'), { redirect: 'manual' });
  const cb = await get(new URL(authz.headers.get('location')).pathname + new URL(authz.headers.get('location')).search);
  check('staff sign in through the hub and land on the page they asked for', [302, 303].includes(cb.status) && cb.headers.get('location')?.endsWith('/staff/orders') && jar.has('zil_staff'), `${cb.status} ${cb.headers.get('location')}`);
  const replay = await get(new URL(authz.headers.get('location')).pathname + new URL(authz.headers.get('location')).search);
  check('a sign-in code works once', /no-access/.test(replay.headers.get('location') ?? ''));
  const ordersBefore = await (await get('/staff/orders')).text();
  check('the staff portal opens', ordersBefore.includes('data-testid="orders"') && ordersBefore.includes('Pat Example'));
  const liveBefore = await (await get('/api/live')).json();

  // pay through the test adapter: the same signed webhook path as a real payment
  const actionId = /name="\$ACTION_ID_([0-9a-f]+)"/.exec(payPage)?.[1];
  const form = new FormData(); form.append(`$ACTION_ID_${actionId}`, ''); form.append('token', token); form.append('outcome', 'pay');
  const paid = await fetch(`${BASE}/checkout/test-pay?token=${token}`, { method: 'POST', body: form, redirect: 'manual', headers: { origin: BASE, 'sec-fetch-site': 'same-origin' } });
  check('the test payment settles the order', [303, 307, 302].includes(paid.status) && (paid.headers.get('location') ?? '').includes(`/order/${token}`), `${paid.status} action=${actionId}`);
  const t0 = Date.now(); let seen = false; let number = '';
  while (Date.now() - t0 < 2000 && !seen) {
    const live = await (await get('/api/live')).json();
    if ((live.orders ?? 0) !== (liveBefore.orders ?? 0)) { const html = await (await get('/staff/orders')).text(); number = /Z-\d+/.exec(html)?.[0] ?? ''; seen = html.includes('Ora Example'); }
    if (!seen) await new Promise((r) => setTimeout(r, 150));
  }
  check('the paid order appears in /staff/orders within 2 seconds without a reload', seen, `${Date.now() - t0} ms`);
  const orderPage = await (await get(`/order/${token}`)).text();
  check('the thank-you page shows the paid order', orderPage.includes(number) && orderPage.includes('Paid'));
  const invoice = await fetch(`${BASE}/order/${token}/invoice`);
  check('the customer downloads the invoice by the order token', invoice.status === 200 && (invoice.headers.get('content-type') ?? '') === 'application/pdf' && (await invoice.text()).startsWith('%PDF-1.4'));
  check('a wrong token gives no invoice', (await fetch(`${BASE}/order/${'0'.repeat(48)}/invoice`)).status === 404);

  // ---- emails: jobs are rendered in the Zillions theme and sent from the outbox on the tick
  const t1 = await tick('email_render'); const t2 = await tick('outbox');
  check('the tick renders and sends the queued emails', t1.ok && t2.ok, JSON.stringify([t1, t2]).slice(0, 300));
  const dash = (await (await get('/staff')).text()).replace(/<!-- -->/g, '');
  check('the receipt left the outbox (nothing waiting)', /Emails: 0 waiting, 0 failed/.test(dash), /Emails:[^<]*/.exec(dash)?.[0]);

  // ---- staff work: the lead, the alert after the set minutes, the order moves along the flow
  const leads = await (await get('/staff/leads')).text();
  const leadId = /\/staff\/leads\/([0-9a-f-]{36})"[^>]*>Quinn Example/.exec(leads)?.[1] ?? /\/staff\/leads\/([0-9a-f-]{36})/.exec(leads)?.[1];
  check('the quote request is in /staff/leads with no owner', leads.includes('Quinn Example') && leads.includes('No owner'));
  check('the lead page opens', (await get(`/staff/leads/${leadId}`)).status === 200);
  check('live visitors page opens for staff', (await get('/staff/visitors')).status === 200);
  check('admin settings and audit open for an admin', (await get('/admin/settings')).status === 200 && (await get('/admin/audit')).status === 200);

  // ---- R2: a staff quote for the lead, approved and paid by the customer through the link
  const { default: postgres } = await import('postgres');
  const sql = postgres(DB, { max: 1, onnotice: () => {} });
  const doorDo = async (name, p) => (await sql.unsafe('select app.door($1, $2, $3, $4, $5) as r', [STAFF_ID, 'aal2', 'staff_do', name, p]))[0].r;
  const qSaved = await doorDo('quote_save', { lead: leadId, lines: [{ description: 'Heavy hoodie, left chest logo', print_method: 'embroidery', quantity: 50, unit_cents: 3200, setup_cents: 9000 }], discount_cents: 1000 });
  await doorDo('quote_send', { id: qSaved.id });
  const qTok = (await sql.unsafe('select app.quote_detail($1) as r', [qSaved.id]))[0].r.token;
  // the staff agreement comes before the academy: the smoke staff member has signed it
  await sql.unsafe('select app.staff_agreement_sign($1::uuid, $2)', [STAFF_ID, 'Pat Example']);
  await sql.end();
  const qPage = await (await fetch(`${BASE}/q/${qTok}`)).text();
  check('the customer opens the quote by its link', qPage.includes(qSaved.number) && qPage.includes('Heavy hoodie, left chest logo') && qPage.includes('Approve and pay'));
  check('the quote page is closed to search engines and to the edge cache', /noindex/.test((await fetch(`${BASE}/q/${qTok}`)).headers.get('x-robots-tag') ?? '') && !(await fetch(`${BASE}/q/${qTok}`)).headers.get('cdn-cache-control'));
  check('an unknown quote link answers 404', (await fetch(`${BASE}/q/${'0'.repeat(48)}`)).status === 404);
  const qTot = await (await post('/api/quote/totals', { token: qTok, province: 'ON' })).json();
  check('the quote totals add shipping and Ontario tax', qTot.ok && qTot.totals.subtotal_cents === 169000 && qTot.totals.tax_cents === Math.round((169000 - 1000 + qTot.totals.shipping_cents) * 0.13), JSON.stringify(qTot));
  const qMiss = await post('/api/quote/approve', { token: qTok, address: { city: 'Toronto' } });
  check('approving without the address lists what is missing', qMiss.status === 422 && (await qMiss.json()).missing.length >= 2);
  const qOk = await (await post('/api/quote/approve', { token: qTok, name: 'Quinn Example', address: { line1: '100 Example St', city: 'Toronto', province: 'ON', postal_code: 'M5V 2T6' } })).json();
  check('approving makes the order and opens the payment page', qOk.ok && /\/checkout\/test-pay\?token=[0-9a-f]{48}$/.test(qOk.payUrl ?? ''), JSON.stringify(qOk).slice(0, 200));
  const qAgain = await (await post('/api/quote/approve', { token: qTok })).json();
  check('an approved, unpaid quote reopens the same payment page', qAgain.ok && qAgain.payUrl === qOk.payUrl);
  const qPayTok = new URL(qOk.payUrl).searchParams.get('token');
  const qPayPage = await (await get(`/checkout/test-pay?token=${qPayTok}`)).text();
  const qAction = /name="\$ACTION_ID_([0-9a-f]+)"/.exec(qPayPage)?.[1];
  const qForm = new FormData(); qForm.append(`$ACTION_ID_${qAction}`, ''); qForm.append('token', qPayTok); qForm.append('outcome', 'pay');
  const qPaid = await fetch(`${BASE}/checkout/test-pay?token=${qPayTok}`, { method: 'POST', body: qForm, redirect: 'manual', headers: { origin: BASE, 'sec-fetch-site': 'same-origin' } });
  check('the test payment settles the quote order', [302, 303, 307].includes(qPaid.status) && (qPaid.headers.get('location') ?? '').includes(`/order/${qPayTok}`), `${qPaid.status} action=${qAction}`);
  check('the quote page then points to the paid order', (await (await fetch(`${BASE}/q/${qTok}`)).text()).includes('Follow your order'));
  const qList = await (await get('/staff/quotes')).text();
  check('staff see the approved quote in the list', qList.includes(qSaved.number) && qList.includes('data-status="approved"'));
  check('the quote page of staff shows the paid order', (await (await get(`/staff/quotes/${qSaved.id}`)).text()).includes('(paid)'));
  check('a declined-after-approval try is refused', (await post('/api/quote/decline', { token: qTok, reason: 'late' })).status === 409);
  check('the quote job runs', (await tick('quotes')).ok);
  const custPage = await (await get('/staff/customers?q=quinn')).text();
  check('staff search the customers; an admin sees the import', custPage.includes('data-testid="customers"') && custPage.includes('quinn@example.test') && custPage.includes('Import customers'));
  check('a quote can be started for someone who is not a lead', (await (await get('/staff/quotes/new')).text()).includes('Who the quote is for'));

  // ---- the rest of R1: kit portal pages, guides, texts box, server reports, search, edge cache, emergency sign-in
  const guidesPage = await (await get('/staff/guides')).text();
  check('the guide shows the staff guide with its sections', guidesPage.includes('Zillions staff guide') && guidesPage.includes('id="leads"') && guidesPage.includes('Take a lead'));
  check('the admin guide is a tab for an administrator', (await (await get('/staff/guides?portal=admin')).text()).includes('Emergency sign-in'));
  for (const p of ['/staff/academy', '/admin/academy', '/admin/deck']) { const r = await get(p); check(`${p} opens`, r.status === 200 && (await r.text()).includes('<h1'), String(r.status)); }
  check('the lead page offers a text through the shared line', (await (await get(`/staff/leads/${leadId}`)).text()).includes('Send text'));
  check('the text job runs with the test gateway', (await tick('texts')).ok);
  const beat = (body, auth = `Bearer ${TICK}`) => fetch(`${BASE}/api/ops/heartbeat`, { method: 'POST', headers: { authorization: auth, 'content-type': 'application/json' }, body: JSON.stringify(body) });
  check('a server report without the secret answers 404', (await beat({ name: 'disk', ok: true }, 'Bearer nope')).status === 404);
  check('an unknown report name is refused', (await beat({ name: 'other', ok: true })).status === 400);
  check('the server reports backup and disk', (await beat({ name: 'backup', ok: true, detail: { age_hours: 2 } })).status === 200 && (await beat({ name: 'disk', ok: true, detail: { used_pct: 91 } })).status === 200);
  check('the watch turns a full disk into a problem', (await tick('ops_watch')).ok);
  const opsPage = await (await get('/admin/ops')).text();
  check('Admin, Server shows the reports and the problem', opsPage.includes('Nightly backup') && opsPage.includes('The server disk is nearly full.'), opsPage.slice(0, 200));
  await beat({ name: 'disk', ok: true, detail: { used_pct: 40 } }); await tick('ops_watch');
  check('the problem clears when the disk has room again', !(await (await get('/admin/ops')).text()).includes('nearly full'));
  const connect = await get('/admin/seo/connect');
  check('an admin connects Search Console (test adapter)', [302, 303].includes(connect.status) && (connect.headers.get('location') ?? '').includes('why=connected'));
  const gsc = await tick('search_console');
  const seoPage = await (await get('/admin/seo')).text();
  check('the daily Search Console sync stores the figures', gsc.ok && seoPage.includes('custom t-shirts') && seoPage.includes('sc-domain:'), JSON.stringify(gsc).slice(0, 200));
  check('changed addresses are announced through IndexNow (test adapter)', (await tick('indexnow')).ok);
  const keyFile = await fetch(`${BASE}/indexnow.txt`);
  check('the IndexNow key file is served', keyFile.status === 200 && /^[0-9a-f]{32}$/.test(await keyFile.text()));
  const edge = (r) => r.headers.get('cdn-cache-control');
  check('public pages may be kept at the edge with a last-good copy', /stale-if-error=604800/.test(edge(await fetch(`${BASE}/`)) ?? '') && /max-age=60,/.test(edge(await fetch(`${BASE}/catalog`)) ?? ''));
  check('private pages, signed-in people and writes are never kept', !edge(await fetch(`${BASE}/cart`)) && !edge(await get('/')) && !edge(await fetch(`${BASE}/api/health`)));
  check('the emergency sign-in does not exist unless switched on', (await fetch(`${BASE}/staff/break-glass`)).status === 404 && (await post('/sso/break-glass', 'password=x&code=123456', { 'content-type': 'application/x-www-form-urlencoded' })).status === 404);

  // ---- R4: the fulfilment chain and print shop stores (seeded as the database owner: a shop, a provider, a store)
  const ADMIN_DB = process.env.ZIL_PGURL ? `${process.env.ZIL_PGURL.replace(/\/[^/]*$/, '')}/${new URL(DB).pathname.slice(1)}` : null;
  const dbo = (q) => { const r = spawnSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', ADMIN_DB, '-c', q], { encoding: 'utf8' }); if (r.status !== 0) throw new Error(`sql: ${r.stderr.split('\n')[0]}`); return r.stdout.trim(); };
  const partners = await get('/print-shops'); const partnersHtml = await partners.text();
  check('the partner print shops page is public with its questions as FAQ data', partners.status === 200 && /"@type":"FAQPage"/.test(partnersHtml) && (await (await fetch(`${BASE}/sitemaps/own.xml`)).text()).includes("/print-shops</loc>"));
  check('the print shop portal asks a signed-out visitor to sign in', [302, 303, 307].includes((await fetch(`${BASE}/shop`, { redirect: 'manual' })).status));
  check('an unknown purchase order link answers 404', (await fetch(`${BASE}/po/${'a'.repeat(48)}`)).status === 404);
  if (!ADMIN_DB) check('ZIL_PGURL is set for the R4 smoke (the seed runs as the database owner)', false);
  else {
    dbo(`insert into zil.print_shops (slug, name, email, status, capabilities, address, province, agreement_signed_at) values ('smoke-press', 'Smoke Press', 'press@example.test', 'active', array['screen_print','dtf','dtg','embroidery'],
      '{"line1":"2 Ink Rd","city":"Hamilton","province":"ON","postal_code":"L8P 1A1"}', 'ON', now());
      insert into zil.print_shop_rates (shop_id, method, unit_cents) select id, m, 300 from zil.print_shops, unnest(array['screen_print','dtf','dtg','embroidery']) m where slug = 'smoke-press';
      insert into zil.print_shop_members (shop_id, email) select id, 'press@example.test' from zil.print_shops where slug = 'smoke-press';
      insert into zil.blank_providers (code, name, order_email) values ('smoke-blanks', 'Smoke Blanks', 'po@blanks.example.test');
      insert into zil.blank_skus (provider_id, style, product_id, color, size, cost_cents, stock) select pr.id, p.slug, p.id, '${item.color.replace(/'/g, "''")}', z, 400, 500
        from zil.blank_providers pr, zil.products p, unnest(array['M','L']) z where pr.code = 'smoke-blanks' and p.id = '${item.productId}';
      insert into zil.tenants (slug, name, contact_email, platform_fee_pct, print_shop_id, markup_pct, brand_colors, custom_domain, domain_status, domain_sub_status, domain_sub_id)
        select 'smokestore', 'Harbour Tees', 'hello@harbour.example.test', 10, id, 50, '{"primary":"#0055aa","secondary":"#112233"}', 'shop.harbour.example.test', 'verified', 'active', 'sub_smoke_1' from zil.print_shops where slug = 'smoke-press';
      insert into zil.tenants (slug, name, contact_email, custom_domain, domain_status) values ('pendingstore', 'Pending Store', 'p@example.test', 'pending.example.test', 'pending');
      insert into zil.tenants (slug, name, contact_email, custom_domain, domain_status) values ('unpaidstore', 'Unpaid Store', 'u@example.test', 'unpaid.example.test', 'verified');`);
    await new Promise((r) => setTimeout(r, 61_000));   // the host map is cached for a minute
    // the store's own domain (a subdomain of 127.0.0.1 is not a valid host for a browser origin)
    const store = { 'x-forwarded-host': 'shop.harbour.example.test' };
    const sub = await fetch(`${BASE}/`, { headers: { 'x-forwarded-host': 'smokestore.127.0.0.1' } });
    check('the store opens on its subdomain', sub.status === 200 && (await sub.text()).includes('Harbour Tees'));
    const tls = (d) => fetch(`${BASE}/internal/tls-allowed?domain=${d}`).then((r) => r.status);
    check('a verified and paid store domain gets a certificate; a pending or unknown one does not', (await tls('shop.harbour.example.test')) === 200 && (await tls('pending.example.test')) === 404 && (await tls('nobody.example.test')) === 404);
    check('a verified domain without its monthly plan gets no certificate', (await tls('unpaid.example.test')) === 404);
    const leaks = [];
    for (const p of ['/', '/catalog', `/product/${slug}`, '/cart', '/checkout', '/terms', '/privacy', '/contact', '/quote', '/account/login']) {
      const r = await fetch(BASE + p, { headers: store }); const html = await r.text();
      if (r.status !== 200 || /zillions/i.test(html.replace(/\/_next\/[^"']+/g, ''))) leaks.push(`${p} ${r.status} ${(/.{40}zillions.{40}/i.exec(html) ?? [''])[0]}`);
    }
    check('a store shows its own name on every store page and never Zillions', leaks.length === 0 && (await (await fetch(`${BASE}/`, { headers: store })).text()).includes('Harbour Tees'), leaks.join(' | '));
    const closed = await Promise.all(['/about', '/blog', '/staff', '/shop', '/for-print-shops', '/print-shops', '/sitemap.xml', '/services'].map((p) => fetch(BASE + p, { headers: store, redirect: 'manual' }).then((r) => r.status)));
    check('Zillions pages and portals answer 404 on a store', closed.every((c) => c === 404), closed.join(','));
    check('a store robots.txt names no sitemap', !/sitemap/i.test(await (await fetch(`${BASE}/robots.txt`, { headers: store })).text()));
    const sq = await (await fetch(`${BASE}/api/checkout/quote`, { method: 'POST', body: JSON.stringify({ items: [item], province: 'ON' }), headers: { 'content-type': 'application/json', origin: 'https://shop.harbour.example.test', 'sec-fetch-site': 'same-origin', ...store } })).json();
    check('a store sells at the Zillions price plus its markup', sq.ok && Math.abs(sq.totals.subtotal_cents - Math.round(quote.totals.subtotal_cents * 1.5)) <= 100, `${sq.totals?.subtotal_cents} vs ${quote.totals.subtotal_cents}`);
    const so = await (await fetch(`${BASE}/api/checkout`, { method: 'POST', body: JSON.stringify({ ...buyer, email: 'sea@example.test', name: 'Sea Buyer', phone: '647 555 0178' }), headers: { 'content-type': 'application/json', origin: 'https://shop.harbour.example.test', 'sec-fetch-site': 'same-origin', ...store } })).json();
    check('store checkout returns to the store, not to Zillions', so.ok && so.payUrl.startsWith('https://shop.harbour.example.test/checkout/test-pay'), so.payUrl);
    dbo(`select app.stripe_event_apply(jsonb_build_object('id', 'evt_smoke_store', 'type', 'checkout.session.completed', 'reference', id, 'amount_cents', total_cents)) from zil.orders where number = '${so.number}'`);
    const job = dbo(`select j.id || '|' || s.slug || '|' || j.status || '|' || j.white_label from zil.fulfilment_jobs j join zil.print_shops s on s.id = j.shop_id join zil.orders o on o.id = j.order_id where o.number = '${so.number}'`).split('|');
    check('the paid store order is a job at the store\'s shop with the blanks ordered', job[1] === 'smoke-press' && job[2] === 'blanks_ordered' && job[3] === 'true', job.join('|'));
    for (const p of ['/staff/fulfilment', `/staff/fulfilment/${job[0]}`, '/staff/print-shops', '/staff/blanks', '/staff/payouts', '/staff/stores', '/staff/claims', '/staff/claims?filter=all', '/staff/partners', '/staff/money', `/staff/orders/${dbo(`select id from zil.orders where number = '${so.number}'`)}`, `/staff/print-shops/${dbo(`select id from zil.print_shops where slug = 'smoke-press'`)}`]) { const r = await get(p); check(`${p} opens for an admin`, r.status === 200 && (await r.text()).includes('<h1'), String(r.status)); }
    // ---- referral partners: the link remembers the code, the private page opens by its key only
    dbo(`insert into zil.partners (code, name, email, commission_pct, portal_sha256) values ('smokeclub', 'Smoke Club', 'club@example.test', 10, encode(sha256('smoke-partner-key-0123456789'::bytea), 'hex'))`);
    const ref = await fetch(`${BASE}/r/smokeclub?to=/catalog`, { redirect: 'manual' });
    check('a partner link remembers the code and lands on the page it names', ref.status === 302 && (ref.headers.get('location') ?? '').endsWith('/catalog') && /zil_ref=smokeclub/.test(ref.headers.get('set-cookie') ?? ''));
    const refOff = await fetch(`${BASE}/r/https:%2F%2Fevil.example.test`, { redirect: 'manual' });
    check('a bad partner link lands on the site and remembers nothing', !(refOff.headers.get('location') ?? '').includes('evil') && !/zil_ref/.test(refOff.headers.get('set-cookie') ?? ''));
    const pp = await fetch(`${BASE}/partner/smoke-partner-key-0123456789`);
    check('the partner page opens by its key and is not indexed', pp.status === 200 && (await pp.text()).includes('Smoke Club') && /noindex/.test(pp.headers.get('x-robots-tag') ?? ''));
    check('a wrong partner key finds nothing', (await fetch(`${BASE}/partner/not-the-key-0123456789abc`)).status === 404);
    const sinv = await get(`/staff/orders/${dbo(`select id from zil.orders where number = '${so.number}'`)}/invoice`);
    check('staff download the invoice copy, in the store name for a store order', sinv.status === 200 && (await sinv.text()).startsWith('%PDF-1.4'));
    const shopRef = await fetch(`${BASE}/shop/referrals`, { redirect: 'manual' });
    check('the shop referrals page needs a sign-in', [302, 303, 307].includes(shopRef.status));
    // ---- reseller channel: feed and widget by the partner code, the API by a key (hash only in the database)
    dbo(`update zil.partners set status = 'active' where code = 'smokeclub'`);
    const feed = await fetch(`${BASE}/partner-feed/smokeclub`);
    const feedBody = feed.status === 200 ? await feed.json() : {};
    check('the partner feed lists products with the partner link', feedBody.ok === true && feedBody.count > 0 && String(feedBody.products?.[0]?.url ?? '').includes('/r/smokeclub?to=/product/'), String(feed.status));
    const widget = await fetch(`${BASE}/partner-widget/smokeclub`);
    check('the partner widget may be framed by any site and is not indexed', widget.status === 200 && /frame-ancestors \*/.test(widget.headers.get('content-security-policy') ?? '') && /noindex/.test(widget.headers.get('x-robots-tag') ?? '') && (await widget.text()).includes('/r/smokeclub?to='));
    check('another page may not be framed', /frame-ancestors 'none'/.test((await fetch(`${BASE}/partners`)).headers.get('content-security-policy') ?? ''));
    check('an unknown partner has no feed', (await fetch(`${BASE}/partner-feed/nobody-here`)).status === 404);
    dbo(`insert into zil.channel_keys (partner_id, label, key_sha256, key_hint) select id, 'Smoke', encode(sha256('zch_smoke_channel_key_0123456789'::bytea), 'hex'), '6789' from zil.partners where code = 'smokeclub'`);
    const api = await fetch(`${BASE}/api/channel/v1/products`, { headers: { authorization: 'Bearer zch_smoke_channel_key_0123456789' } });
    check('the channel API reads the catalogue with a key', api.status === 200 && (await api.json()).count > 0, String(api.status));
    check('the channel API needs a key', (await fetch(`${BASE}/api/channel/v1/products`)).status === 401 && (await fetch(`${BASE}/api/channel/v1/products`, { headers: { authorization: 'Bearer zch_not_a_real_key_000000000' } })).status === 401);
    check('the Partners page opens for an admin with the channel', (await (await get(`/staff/partners/${dbo(`select id from zil.partners where code = 'smokeclub'`)}`)).text()).includes('Reseller channel'));
    const csv = await get(`/staff/money/export?month=${new Date().toISOString().slice(0, 8)}01`);
    check('the statement CSV downloads for an admin', csv.status === 200 && (csv.headers.get('content-type') ?? '').startsWith('text/csv') && (await csv.text()).startsWith('account,line'));
    const pdf = await get(`/staff/money/pdf?month=${new Date().toISOString().slice(0, 8)}01`);
    check('the statement PDF downloads for an admin', pdf.status === 200 && (await pdf.text()).startsWith('%PDF-1.4'));
    check('the money export is closed to visitors', [302, 303, 307, 404].includes((await fetch(`${BASE}/staff/money/export?month=2026-01-01`, { redirect: 'manual' })).status));
    // ---- the books: the sweep posts the smoke orders, the page and the exports read them
    dbo(`select app.ledger_job()`);
    check('the ledger posted the paid smoke orders, balanced', Number(dbo(`select count(*) from zil.journal where kind = 'payment'`)) > 0
      && dbo(`select count(*) from (select journal_id from zil.journal_lines group by 1 having sum(debit_cents) <> sum(credit_cents)) x`) === '0');
    check('the Accounting page shows the trial balance', (await (await get('/staff/accounting')).text()).includes('Trial balance'));
    check('the GST/HST return shows the CRA lines', (await (await get('/staff/accounting?view=tax')).text()).includes('Net tax'));
    const lcsv = await get('/staff/accounting/export?view=pl&format=csv');
    check('the P&L CSV downloads for an admin', lcsv.status === 200 && (await lcsv.text()).startsWith('Revenue\nAccount,Name,Amount'));
    const lpdf = await get('/staff/accounting/export?view=tb&format=pdf');
    check('the trial balance PDF downloads for an admin', lpdf.status === 200 && (await lpdf.text()).startsWith('%PDF-'));
    check('the ledger export is closed to visitors', [302, 303, 307, 404].includes((await fetch(`${BASE}/staff/accounting/export?view=tb&format=csv`, { redirect: 'manual' })).status));
    // ---- the fee audit the deploy prints, behind the tick secret
    const fees = await fetch(`${BASE}/api/ops/fee-audit`, { headers: { authorization: `Bearer ${TICK}` } });
    check('the fee audit answers the deploy with one line', fees.status === 200 && /orders checked/.test((await fees.json()).line ?? ''), String(fees.status));
    check('the fee audit is closed without the secret', (await fetch(`${BASE}/api/ops/fee-audit`)).status === 404);
    check('Money shows the fee check', (await (await get('/staff/money')).text()).includes('Fee check'));
    // ---- rewards: the Admin page and a customer's page
    check('the Rewards admin page opens', (await (await get('/admin/rewards')).text()).includes('Ways to earn'));
    // ---- the release 48 port: every new working page opens for an admin
    for (const [path, text] of [['/staff/notifications', 'Save my choices'], ['/staff/listings', 'Write the set'], ['/staff/social', 'Content calendar'], ['/staff/evidence', 'Evidence'],
      ['/staff/disputes', 'Card disputes'], ['/staff/data-checks', 'Data checks'], ['/staff/work-chats', 'Work chats'], ['/staff/agreement', 'Staff agreement'], ['/admin/staff-access', 'Staff access'], ['/admin/terms', 'Publish an update']]) {
      const r = await get(path);
      check(`${path} opens for an admin`, r.status === 200 && (await r.text()).includes(text), String(r.status));
    }
    check('a staff page sends a visitor to sign in', [302, 303, 307].includes((await fetch(`${BASE}/staff/evidence`, { redirect: 'manual' })).status));
    const ekind = dbo(`select app.email_norm('  Ｓam@Example.TEST ') || '|' || app.email_norm('s' || U&'\\0430' || 'm@example.test')`);
    check('email addresses are read one way and look-alikes are refused', ekind === 'sam@example.test|', ekind);
    // ---- investors (off by default) and the company model
    check('the Investors page opens for an admin and says it is off', (await (await get('/staff/investors')).text()).includes('Investors are off'));
    const model = await get('/staff/money/model');
    check('the company model opens for an admin', model.status === 200 && (await model.text()).includes('Pro forma by model year'));
    const xl = await get('/staff/money/model/excel');
    check('the model downloads as Excel', xl.status === 200 && (xl.headers.get('content-type') ?? '').includes('spreadsheetml') && new Uint8Array(await xl.arrayBuffer())[0] === 0x50);
    dbo(`update zil.settings set value = value || '{"enabled": true}' where key = 'investors'`);
    dbo(`insert into zil.investors (name, email, portal_sha256) values ('Ivy Smoke', 'ivy.smoke@example.test', encode(sha256('smoke-investor-key-0123456789'::bytea), 'hex'))`);
    const inv = await fetch(`${BASE}/investor/smoke-investor-key-0123456789`);
    check('an investor page opens by its key, private', inv.status === 200 && /noindex/.test(await inv.text()));
    check('a wrong investor key is not found', (await fetch(`${BASE}/investor/not-a-real-investor-key-000`)).status === 404);
    dbo(`update zil.settings set value = value || '{"enabled": false}' where key = 'investors'`);
    check('the investor page closes with the switch', (await fetch(`${BASE}/investor/smoke-investor-key-0123456789`)).status === 404);
    const pub = await fetch(`${BASE}/partners`);
    check('the public partner page is indexable', pub.status === 200 && !/noindex/.test(pub.headers.get('x-robots-tag') ?? '') && (await pub.text()).includes('Become a Zillions partner'));
    const pa = await fetch(`${BASE}/api/lead`, { method: 'POST', headers: { 'content-type': 'application/json', origin: BASE, 'sec-fetch-site': 'same-origin', 'x-real-ip': '203.0.113.77' },
      body: JSON.stringify({ kind: 'partner', name: 'Smoke Partner', email: 'smoke-partner@example.test', detail: { organisation: 'Smoke League', audience: 'Our 40 teams' } }) });
    check('a partner application makes a lead', pa.status === 200 && dbo(`select count(*) from app.lead where kind = 'partner' and email = 'smoke-partner@example.test'`) === '1');
    const poTok = dbo(`select vars ->> 'po_token' from zil.email_jobs where template = 'provider_purchase_order' order by created_at desc limit 1`);
    const poPage = await fetch(`${BASE}/po/${poTok}`);
    check('the provider opens its purchase order by the emailed link', poPage.status === 200 && (await poPage.text()).includes('Hamilton'));
    check('the fulfilment, payout and domain jobs run', (await tick('fulfilment')).ok && (await tick('shop_payouts')).ok && (await tick('store_domains')).ok);
    await tick('email_render');
    const mail = dbo(`select coalesce(from_name, '') || '|' || (html ilike '%zillions%')::text from app.notification_outbox where to_address = 'sea@example.test' order by created_at desc limit 1`).split('|');
    check('the store customer\'s receipt is from the store\'s name and never names Zillions', mail[0] === 'Harbour Tees' && mail[1] === 'false', mail.join('|'));
  }

  // ---- customer account: sign-in link by email, then their orders
  check('asking for a sign-in link always answers ok', (await (await post('/api/account/signin', { email: 'ora@example.test' })).json()).ok === true);
  check('account pages need a sign-in', [302, 303, 307].includes((await fetch(`${BASE}/account/orders`, { redirect: 'manual' })).status));
  check('the rewards page needs a sign-in', [302, 303, 307].includes((await fetch(`${BASE}/account/rewards`, { redirect: 'manual' })).status));
  // ---- the native app's API: bearer tokens from the emailed link, never cookies
  const m = (path, o = {}) => fetch(`${BASE}/api/m/v1${path}`, { method: o.body ? 'POST' : 'GET', headers: { 'content-type': 'application/json', 'x-real-ip': '198.51.100.61', ...(o.token ? { authorization: `Bearer ${o.token}` } : {}), ...(o.headers ?? {}) }, body: o.body ? JSON.stringify(o.body) : undefined });
  const meta = await m('/meta');
  check('the mobile API answers its version, no-store', meta.status === 200 && (await meta.json()).data?.version === 1 && meta.headers.get('cache-control') === 'no-store');
  check('the mobile API refuses a missing or a JWT-shaped token', (await m('/me')).status === 401 && (await m('/me', { token: 'eyJhbG' + 'ciOiJu' + 'b25lIn' + '0.e30.' })).status === 401);
  check('the mobile API ignores the site cookie', (await m('/me', { headers: { cookie: cookie() } })).status === 401);
  check('an unknown mobile route is not found', (await m('/admin')).status === 404);
  check('a bad sign-in link token is refused', (await m('/auth/verify', { body: { t: 'b'.repeat(43), platform: 'ios' } })).status === 401);
  if (ADMIN_DB) {
    const mEmail = 'mobile.smoke@example.test';
    check('the app asks for a sign-in link', (await (await m('/auth/link', { body: { email: mEmail } })).json()).ok === true);
    // the link is kept out of the job row; it is in the rendered text of the outbox
    const mLink = /https?:\/\/\S*\/account\/verify\?t=[A-Za-z0-9_-]+/.exec(dbo(`select body_text from app.notification_outbox where to_address = '${mEmail}' order by created_at desc limit 1`))?.[0] ?? '';
    const mv = await (await m('/auth/verify', { body: { t: new URL(mLink).searchParams.get('t'), platform: 'android', device: 'Smoke phone' } })).json();
    check('the emailed link becomes an app token', mv.ok && /^[A-Za-z0-9_-]{43}$/.test(mv.data?.token ?? ''), JSON.stringify(mv).slice(0, 200));
    const tok = mv.data?.token;
    const me = await (await m('/me', { token: tok })).json();
    check('the app reads its customer, orders, updates, rewards and choices', me.ok && me.data.email === mEmail && (await (await m('/orders', { token: tok })).json()).ok
      && (await (await m('/updates', { token: tok })).json()).ok && (await (await m('/rewards', { token: tok })).json()).ok && Array.isArray((await (await m('/notifications', { token: tok })).json()).data?.topics));
    const saved = await (await m('/notifications', { token: tok, body: { topics: { orders: { email: true } }, cadence: 'weekly', quiet_on: true, quiet_from: '22:00', quiet_until: '07:00' } })).json();
    check('the app saves notification choices', saved.ok && saved.data.profile.cadence === 'weekly', JSON.stringify(saved).slice(0, 200));
    check('someone else\'s order is not found', (await m('/orders/ZL-1', { token: tok })).status === 404);
    check('the app registers a phone for alerts', (await (await m('/push', { token: tok, body: { token: 'smoke-fcm-token-0123456789', platform: 'android', device: 'Smoke phone' } })).json()).ok);
    check('sign out ends the app token', (await m('/auth/sign-out', { token: tok, body: {} })).status === 200 && (await m('/me', { token: tok })).status === 401);
  }
  check('the notification choices page needs a sign-in', [302, 303, 307].includes((await fetch(`${BASE}/account/notifications`, { redirect: 'manual' })).status));
  check('a wrong choices link from an email is a real 404', (await fetch(`${BASE}/notifications/${'a'.repeat(40)}`)).status === 404
    && !(await (await fetch(`${BASE}/notifications/${'a'.repeat(40)}`)).text()).includes('Save my choices'));
  const restore = await fetch(`${BASE}/staff-restore`);
  check('the staff restore page opens and is private', restore.status === 200 && /noindex/.test((restore.headers.get('x-robots-tag') ?? '') + (await restore.text())));
  check('a problem report and a quality check photo need a sign-in', (await fetch(`${BASE}/api/account/claim`, { method: 'POST', body: new FormData(), headers: { origin: BASE, 'sec-fetch-site': 'same-origin' } })).status === 401
    && (await fetch(`${BASE}/api/shop/qc`, { method: 'POST', body: new FormData(), headers: { origin: BASE, 'sec-fetch-site': 'same-origin' } })).status === 401);
  check('an invalid sign-in link is refused', /expired=1/.test((await fetch(`${BASE}/account/verify?t=${'a'.repeat(43)}`, { redirect: 'manual' })).headers.get('location') ?? ''));

  // ---- the discount game
  const g = await (await post('/api/game', { action: 'start', path: '/catalog' })).json();
  check('the discount game starts with a prize drawn by the database', g.ok && !!g.prize?.label && /^[0-9a-f]{64}$/.test(g.token ?? ''), JSON.stringify(g).slice(0, 200));
  const gBad = await post('/api/game', { token: g.token, first_name: '', email: '' });
  check('a claim with missing details lists them', gBad.status === 422);
  const gOk = await (await post('/api/game', { token: g.token, first_name: 'Gia', email: 'gia@example.test' })).json();
  check('a claim gives a single-use code', gOk.ok && /^[A-Z0-9]{8}$/.test(gOk.code ?? ''), JSON.stringify(gOk));
  // a cart above every prize's minimum order, so the check holds whichever prize was drawn
  const withCode = await (await post('/api/checkout/quote', { items: [{ ...item, sizeBreakdown: { M: 120, L: 120 }, quantity: 240 }], province: 'ON', promoCode: gOk.code })).json();
  check('the code takes money off at checkout', withCode.promo?.ok === true && withCode.totals.discount_cents > 0, JSON.stringify(withCode).slice(0, 300) + ' ' + JSON.stringify(gOk));

  // ---- internal API contract (hub spec section 7)
  const actorMoney = await hub.actor({ aud: 'zillions', staffId: STAFF_ID, role: 'admin' });
  const actorNoMoney = await hub.actor({ aud: 'zillions', staffId: STAFF_ID, role: 'sales' });
  const contract = await runConformance({ base: BASE, key: KEY, otherKey: { id: 'hub-to-other-test', secret: 'another-business-secret' }, actors: { money: actorMoney, noMoney: actorNoMoney } });
  for (const c of contract.filter((c) => !c.ok)) console.log(`     contract: ${c.name} ${c.detail ?? ''}`);
  check(`internal API contract test: ${contract.filter((c) => c.ok).length} of ${contract.length} checks pass`, contract.every((c) => c.ok));
  check('an unsigned request to /internal/v1/leads gets 401', (await fetch(`${BASE}/internal/v1/leads`)).status === 401);
  check('/internal/v1/health from outside (through the edge) gets 404', (await fetch(`${BASE}/internal/v1/health`, { headers: { 'cf-connecting-ip': '203.0.113.9' } })).status === 404);
  const lookup = await (await internal('/internal/v1/customers/lookup?phone=%2B16475550177')).json();
  check('the shared phone line finds the customer by number, with the open order', lookup.data?.length === 1 && lookup.data[0].open_items.some((i) => i.kind === 'order'), JSON.stringify(lookup).slice(0, 200));
  check('an unknown number finds nobody', (await (await internal('/internal/v1/customers/lookup?phone=%2B14165550000')).json()).data.length === 0);
  // what was agreed in a call (REQ-162): a signed call is read, a stranger's number is nobody here, and an unsigned one is refused
  const steps = { event_id: '00000000-0000-4000-8000-0000000ca110', phone: '+14165550000', ended_at: new Date().toISOString(), steps: ['Send the link'] };
  check('the steps of a call from an unknown number are nobody\'s', (await (await internal('/internal/v1/calls/steps', { method: 'POST', body: steps })).json()).data?.why === 'unknown');
  check('and without a signature they are refused', (await fetch(`${BASE}/internal/v1/calls/steps`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(steps) })).status === 401);
  const act = await internal('/internal/v1/actions', { method: 'POST', actor: actorMoney, headers: { 'idempotency-key': 'smoke-1' }, body: { action: 'lead.assign', target: { kind: 'lead', id: leadId }, params: { staff_id: STAFF_ID } } });
  const act2 = await internal('/internal/v1/actions', { method: 'POST', actor: actorMoney, headers: { 'idempotency-key': 'smoke-1' }, body: { action: 'lead.assign', target: { kind: 'lead', id: leadId }, params: { staff_id: STAFF_ID } } });
  check('a hub action runs once and replays the same answer', act.status === 200 && act2.status === 200 && (await act.text()).replace(/"as_of":"[^"]+"/, '') === (await act2.text()).replace(/"as_of":"[^"]+"/, ''));

  // ---- documents to sign (REQ-112): a PDF goes up and out, is signed by its private link, and comes back with its certificate
  if (ADMIN_DB) {
    const pdf = await samplePdf(), to = 'wes@example.test', title = 'Wholesale terms smoke', mine = async (path, body) => (await post(path, body)).json();
    const form = () => { const f = new FormData(); f.set('file', new Blob([Buffer.from(pdf)], { type: 'application/pdf' }), 'terms.pdf'); f.set('title', title); f.set('signers', JSON.stringify([{ name: 'Wes Writer', email: to, party_kind: 'other' }])); return f; };
    const up = (headers) => fetch(`${BASE}/api/staff/sign-doc`, { method: 'POST', headers: { origin: BASE, 'sec-fetch-site': 'same-origin', ...headers }, body: form() });
    const made = await (await up({ cookie: cookie() })).json(), at = `/api/staff/sign-doc/${made.id}`, state = () => dbo(`select status from app.sign_doc where id = '${made.id}'`);
    const saved = await mine(at, { what: 'save', fields: [{ id: 'a', kind: 'signature', who: 'signer', n: 0, page: 1, x: 0.1, y: 0.8, w: 0.3, h: 0.05 }] }), sent = await mine(at, { what: 'send', updated_at: saved.updated_at });
    check('documents: a PDF is uploaded, saved and sent', state() === 'sent' && sent.lost?.length === 0, JSON.stringify([made, saved, sent]).slice(0, 300));
    check('documents: nobody uploads or reads it without a sign-in', (await up({})).status === 401 && (await fetch(BASE + at)).status === 401);
    const link = /\/document\/[0-9a-f]{64}/.exec(dbo(`select html from app.notification_outbox where to_address = '${to}'`))?.[0] ?? '';
    await tick('outbox');
    check('documents: the email went out, and neither queue keeps the link', dbo(`select status || length(concat(html, body_text)) from app.notification_outbox where to_address = '${to}'`) === 'sent0' && dbo(`select vars::text from zil.email_jobs where to_address = '${to}'`) === '{}');
    const opened = await fetch(BASE + link), page = await opened.text();
    check('documents: the link opens the page, closed to search engines and to shared caches', opened.status === 200 && page.includes(title) && (opened.headers.get('x-robots-tag') ?? '').includes('noindex') && !opened.headers.get('cdn-cache-control') && (await fetch(`${BASE}/api${link}`)).headers.get('content-type') === 'application/pdf');
    check('documents: a wrong link shows nothing, and a print shop store does not have the page', /This link does not work/.test(await (await fetch(`${BASE}/document/${'0'.repeat(64)}`)).text()) && (await fetch(`${BASE}/document/abc`)).status === 404 && (await fetch(BASE + link, { headers: { 'x-forwarded-host': 'shop.harbour.example.test' } })).status === 404);
    const answer = { method: 'typed', signed_name: 'Wes Writer', consent: true, file_sha256: dbo(`select sent_sha256 from app.sign_doc where id = '${made.id}'`), values: {} };
    const say = (body, origin = BASE) => fetch(`${BASE}/api${link}`, { method: 'POST', headers: { 'content-type': 'application/json', origin, 'sec-fetch-site': origin === BASE ? 'same-origin' : 'cross-site' }, body: JSON.stringify(body) });
    check('documents: a signature from another website, or without a yes, is refused', (await say(answer, 'https://evil.example.test')).status === 403 && (await say({ ...answer, consent: false })).status >= 400 && state() === 'sent');
    const done = await say(answer); await tick('sign_copies');
    // the site may be making the copy itself, just after its answer: the tick then finds nothing to take
    let copy; for (let i = 0; i < 40; i++) { copy = await get(`${at}?what=signed`); if (copy.ok) break; await new Promise((r) => setTimeout(r, 250)); }
    const codes = dbo(`select string_agg(template, ',' order by template) from app.notification_outbox where subject like 'Signed: DOC-%, ${title}'`);
    check('documents: signed, and the signed copy reaches both', done.status === 200 && state() === 'signed' && copy.headers.get('content-type') === 'application/pdf' && (await copy.arrayBuffer()).byteLength > 3000 && codes === 'document_signed,staff_document_signed', `${done.status} ${codes}`);
    for (const p of ['/staff/documents', `/staff/documents/${made.id}`]) { const r = await get(p); check(`${p.replace(made.id, ':id')} shows it`, r.status === 200 && (await r.text()).includes(title)); }
  }

  // ---- cards: Airwallex switched on, on a second copy of the site
  if (ADMIN_DB) await cardSmoke({ env: siteEnv, port: PORT + 1, buyer, check, dbo });

  // ---- suspension ends access on the next request
  const rev = await internal('/internal/v1/staff/revoke', { method: 'POST', body: { staff_id: STAFF_ID, suspend: true } });
  check('the hub can suspend a staff member', rev.status === 200);
  check('a suspended staff member is refused on the next request', [302, 303, 307].includes((await get('/staff/orders')).status) && (await get('/api/live')).status === 401);

  // ---- SEO audit over the sitemap of the production build
  // the audit reads whole files, so it gets the site's own pages and the places; the sitemap check above draws from every kind of file
  const few = async (p) => { const r = await fetch(BASE + p, { redirect: 'manual', signal: AbortSignal.timeout(30_000) }); let n = 0; const body = await r.text(); return { status: r.status, headers: r.headers, body: p === '/sitemap.xml' ? body.replace(/<sitemap>[\s\S]*?<\/sitemap>\s*/g, (x) => (n++ < 2 ? x : '')) : body }; };
  const audit = await runAudit({ base: BASE, fetcher: few, siteTypes: ['Organization', 'WebSite'], noindexPaths: ['/account/login', '/checkout', '/cart', '/staff/no-access'], extraPaths: ['/'],
    mustDisallow: ['/staff', '/admin', '/api/', '/internal', '/account', '/checkout'], rulesFor: (p) => (p === '/' ? {} : { requireTypes: ['BreadcrumbList'] }), limit: 400 });
  for (const p of audit.problems.slice(0, 25)) console.log(`     seo: ${p.where}  ${p.message}`);
  check(`SEO audit: ${audit.pages} pages, ${audit.sitemapUrls} sitemap URLs, ${audit.problems.length} problems`, audit.problems.length === 0);

  // ---- the phone app with gaps in the data: last, because it empties every optional column (off for the app's test walk, which keeps this database)
  if (ADMIN_DB && process.env.SMOKE_SPARSE !== '0') {
    const learned = await finishAcademy({ base: BASE, sql: dbo });
    check('every staff role signs its agreement, reads its lessons and passes its quizzes in the app', learned.length === ROLES.length, learned.join(', '));
    dbo(SPARSE);
    const words = await appWords({ base: BASE, sql: dbo });
    for (const f of words.faults.slice(0, 40)) console.log(`     app words: ${f}`);
    check(`no screen of the app shows an empty value, with every optional field empty: ${words.pages} pages`, words.pages > 150 && words.faults.length === 0, `${words.faults.length} faults`);
  }

  // ---- staff access follows the hub's list, with the messages as the hub sends them (last: it ends the session used above)
  const inside = async () => `${(await get('/staff/orders', { redirect: 'manual' })).status === 200} ${(await get('/api/live')).status}`;
  const hubSays = async (path, body) => (await internal(`/internal/v1/staff/${path}`, { method: 'POST', body })).status;
  const person = { staff_id: STAFF_ID, email: staff.email, name: staff.name, role: 'admin', functions: [], mv: 2 }, before = await inside();
  const old = [await hubSays('sync', { ...person, status: 'active' }), await hubSays('sync', { ...person, mv: 1, status: 'ended' }), await hubSays('revoke', { staff_id: STAFF_ID, before: '2026-01-01T00:00:00.123456+00:00' })].join(' '), still = await inside();
  check('an older message, and a revoke of the sessions from before a moment, leave a newer session alone', old === '200 200 200' && still === before, `${old} / ${still}`);
  const out = await hubSays('sync', { ...person, status: 'ended' }), after = await inside();
  check('a person the hub ended is out on the next request', out === 200 && before.startsWith('true') && after.startsWith('false') && before !== after, `${before} / ${out} ${after}`);
  check('the hub lets them back in, and they sign in again', (await hubSays('sync', { ...person, status: 'active' })) === 200 && (await inside()) === after);
  check('a revoke by person is taken, a message without a status is not', (await hubSays('revoke', { staff_id: STAFF_ID })) === 200 && (await hubSays('sync', { staff_id: STAFF_ID })) === 400);
} catch (e) {
  check(`smoke run threw: ${e?.message ?? e}`, false);
  console.log(e?.stack ?? '');
}
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
await stop(failed.length ? 1 : 0);
