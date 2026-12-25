#!/usr/bin/env node
// The made-up people of a test walk, and every screen each of them opens. Needs a database filled by scripts/preview/fill.sh
// and the site running on it. Writes a JSON list: [{ who, tokens, path }].
//   node --experimental-strip-types scripts/preview/people.mjs --db <database url> --site http://127.0.0.1:3102 --out /tmp/screens.json
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { createCart, fromSite } from '../../src/cart.ts';

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const DB = arg('db'), SITE = arg('site'), OUT = arg('out');
const sql = (q) => execFileSync('psql', ['-X', '-q', '-At', '-v', 'ON_ERROR_STOP=1', DB, '-c', q], { encoding: 'utf8' }).trim();
const one = (q) => sql(q).split('\n')[0] ?? '';
const key = (name) => `walk-${name}-${'x'.repeat(43)}`.slice(0, 43);   // a sign-in for this throwaway database only
const sha = (s) => createHash('sha256').update(s).digest('hex');

const customer = (name, email) => { const t = key(name); sql(`insert into zil.customer_sessions (token_hash, customer_id, expires_at) select '${sha(t)}', id, now() + interval '1 day' from zil.customers where email = '${email}' on conflict do nothing`); return t; };
const staffRole = (role) => {
  const t = key(role), id = `22222222-2222-4222-8222-00000000000${['admin', 'sales', 'support', 'production', 'finance'].indexOf(role) + 1}`;
  sql(`insert into app.staff (id, email, name, role) values ('${id}', '${role}@example.test', '${role[0].toUpperCase()}${role.slice(1)} Example', '${role}') on conflict do nothing;
       insert into app.staff_app_token (token_hash, staff_id, sid, device, platform, sfa, mv, expires_at, hard_expires_at, checked_at) values ('${sha(t)}', '${id}', 'walk-${role}', 'Test phone', 'ios', extract(epoch from now())::bigint, 0, now() + interval '12 hours', now() + interval '1 day', now()) on conflict do nothing`);
  return t;
};
const buyer = one(`select c.email from zil.customers c join zil.orders o on o.customer_id = c.id group by 1 order by count(*) desc, 1 limit 1`);
const member = one(`select m.email from zil.print_shop_members m join zil.fulfilment_jobs j on j.shop_id = m.shop_id where m.role = 'owner' group by 1 order by count(*) desc limit 1`);
sql(`insert into zil.customers (email, name) values ('${member}', 'Pat Press') on conflict (email) do nothing`);
sql(`update zil.settings set value = value || '{"enabled": true}' where key = 'investors'`);
const investorKey = key('investor-page'), investorToken = key('investor');
sql(`update zil.investors set portal_sha256 = '${sha(investorKey)}' where email = (select email from zil.investors order by email desc limit 1) and not exists (select 1 from zil.investors where portal_sha256 = '${sha(investorKey)}')`);
sql(`insert into app.investor (name, email) select 'Ivo Invest', 'walk.investor@example.test' where not exists (select 1 from app.investor where email = 'walk.investor@example.test')`);
sql(`insert into app.investor_session (investor_id, token_sha256, expires_at) select id, '${sha(investorToken)}', now() + interval '1 day' from app.investor where email = 'walk.investor@example.test' on conflict do nothing`);
const partnerKey = key('partner'), poKey = sha('walk-po').slice(0, 48), notifyKey = sha('walk-notify');
sql(`update zil.partners set portal_sha256 = '${sha(partnerKey)}' where id = (select id from zil.partners order by id limit 1) and not exists (select 1 from zil.partners where portal_sha256 = '${sha(partnerKey)}')`);
sql(`update zil.blank_purchase_orders set token_sha256 = '${sha(poKey)}', link_expires_at = now() + interval '1 day' where id = (select id from zil.blank_purchase_orders where status = 'sent' order by id limit 1) and not exists (select 1 from zil.blank_purchase_orders where token_sha256 = '${sha(poKey)}')`);
sql(`insert into zil.notify_token (token_sha256, who) values ('${sha(notifyKey)}', 'customer:${buyer}') on conflict (who) do update set token_sha256 = excluded.token_sha256`);

const PEOPLE = {
  visitor: {}, customer: { customer: customer('customer', buyer) }, shop: { customer: customer('shop', member) }, investor: { investor: investorToken },
  ...Object.fromEntries(['admin', 'sales', 'support', 'production', 'finance'].map((r) => [r, { staff: staffRole(r) }]))
};
const api = async (p, token) => { const r = await fetch(`${SITE}/api/m/v1${p}`, { headers: { 'x-real-ip': `198.51.100.${1 + Math.floor(Math.random() * 250)}`, ...(token ? { authorization: `Bearer ${token}` } : {}) } }); return (await r.json().catch(() => null))?.data ?? null; };
// the customer has a full cart (which a shared cart is made of too), the visitor an empty one
const tee = JSON.parse(one(`select json_build_object('productId', id, 'productName', name, 'productType', product_type, 'color', variants->0->>'color') from zil.products where is_active and product_type = 't-shirt' order by slug limit 1`));
const lines = [{ S: 6, M: 12, L: 6 }, { XL: 12 }].map((sizeBreakdown, n) => ({ ...tee, sizeBreakdown, quantity: n ? 12 : 24, printMethod: n ? 'dtg' : 'screen_print', locations: n ? ['left_chest'] : ['front', 'back'], specs: { color_count: 2, stitch_count: 5000, thread_colors: 1, print_size: 'medium' }, speedTier: 'standard', unitPrice: 19, setupFees: 100, lineTotal: n ? 328 : 556 }));
let cart = ''; const c = createCart({ get: async () => null, set: async (v) => { cart = v; } });
for (const l of lines) c.add({ ...fromSite(l), image: null });
PEOPLE.customer.cart = cart;
const shared = sha('walk-cart').slice(0, 48);
sql(`insert into zil.shared_carts (token, tenant_id, items, owner_name, owner_email) select '${shared}', tenant_id, '${JSON.stringify(lines)}', 'Sam Share', 'sam.share@example.test' from zil.shared_carts where not exists (select 1 from zil.shared_carts where token = '${shared}') limit 1`);
const list = [];
const add = (who, p) => { if (p && !list.some((x) => x.who === who && x.path === p)) list.push({ who, tokens: PEOPLE[who], path: p }); };

// ---- a visitor: every public page of parity.json, with one real address for a pattern
const slug = one(`select slug from zil.products where is_active limit 1`);
const REAL = { '/product/[id]': slug && `/product/${slug}`, '/blog/[slug]': null, '/notes/[slug]': null, '/cart/shared/[token]': `/cart/shared/${shared}`,
  '/sizes/[token]': `/sizes/${one('select token from zil.size_lists limit 1')}`, '/sizes/manage/[token]': `/sizes/manage/${one('select manage_token from zil.size_lists limit 1')}`,
  '/order/[token]': `/order/${one("select token from zil.orders where status = 'delivered' limit 1")}`, '/q/[token]': `/q/${one("select token from zil.quotes order by (status = 'sent') desc, created_at desc limit 1")}`,
  '/po/[token]': `/po/${poKey}`, '/partner/[token]': `/partner/${partnerKey}`, '/review/[token]': `/review/${one("select token from zil.orders where status = 'delivered' limit 1")}`,
  '/notifications/[token]': `/notifications/${notifyKey}`, '/custom/[product]': '/custom/hoodies', '/custom/[product]/[place]': '/custom/hoodies/toronto', '/shipping/[place]': null,
  '/cost/[product]/[decoration]/[qty]': '/cost/custom-t-shirts/screen-printing/50', '/investor/[token]': `/investor/${investorKey}` };
const parity = Object.keys(JSON.parse(readFileSync(new URL('../../parity.json', import.meta.url), 'utf8')));
for (const p of parity) {
  if (/^\/(account|staff|admin|shop|investor\/(documents|updates|sign))(\/|$)/.test(p) || p === '/investor') continue;
  if (p in REAL) { add('visitor', REAL[p]); continue; }
  if (!p.includes('[')) add('visitor', p);
}
// one page of every kind the site lists (a brand, a brand and garment, a place, a comparison, a price...)
const deep = (p) => { const x = p.split('/').filter(Boolean); return `${x[0]}/${x.length}`; };
const map = [...(await (await fetch(`${SITE}/sitemap.xml`)).text()).matchAll(/<loc>[^<]*?:\/\/[^/<]+([^<]*)<\/loc>/g)].map((m) => m[1]).filter(Boolean);
for (const k of new Set(map.map(deep))) if (!list.some((x) => deep(x.path) === k)) add('visitor', map.find((p) => deep(p) === k));
add('visitor', '/account/login'); add('visitor', '/investor/sign-in'); add('visitor', '/staff'); add('visitor', '/no-such-page');
add('visitor', `/order/${one("select token from zil.orders where status = 'new' limit 1")}`);
// a customer and a print shop
for (const p of parity) if (/^\/account\//.test(p) && !p.includes('[') && p !== '/account/login') add('customer', p);
for (const n of sql(`select number from zil.orders o join zil.customers c on c.id = o.customer_id where c.email = '${buyer}'`).split('\n')) add('customer', `/account/orders/${n}`);
for (const p of ['/account/delete', '/cart', '/checkout']) add('customer', p);
for (const p of ['staff', 'admin', 'customer', 'shop']) add('admin', `/staff/guides?portal=${p}`);
for (const p of parity) if (/^\/shop(\/|$)/.test(p) && !p.includes('[')) add('shop', p);
for (const id of sql(`select distinct on (j.status) j.id from zil.fulfilment_jobs j join zil.print_shop_members m on m.shop_id = j.shop_id where m.email = '${member}'`).split('\n').filter(Boolean)) add('shop', `/shop/jobs/${id}`);
add('shop', `/shop/statements/${one(`select s.id from zil.shop_statements s join zil.print_shop_members m on m.shop_id = s.shop_id where m.email = '${member}' limit 1`)}`);
for (const p of ['/investor', '/investor/documents', '/investor/updates']) add('investor', p);
// staff: every page of the role's menu, and the first page of each kind behind it
const kind = (p) => p.split('?')[0].replace(/\/[0-9a-f]{8}-[0-9a-f-]{27}|\/[A-Z]{1,4}-?\d+|\/\d+/g, '/:id');
for (const role of ['admin', 'sales', 'support', 'production', 'finance']) {
  const token = PEOPLE[role].staff; const me = await api('/staff/me', token);
  if (!me) throw new Error(`no staff answer for ${role}`);
  const queue = ['/staff', ...me.nav.map((x) => x.path), ...me.work.map((x) => x.path), ...parity.filter((p) => /^\/(staff|admin)(\/|$)/.test(p) && !p.includes('[') && !/break-glass|no-access/.test(p) && (role === 'admin' || !p.startsWith('/admin')))];
  const kinds = new Set();
  while (queue.length) {
    const p = queue.shift(); if (!/^\/(staff|admin)(\/|$)/.test(p) || kinds.has(kind(p))) continue;
    kinds.add(kind(p));
    const d = await api(`/staff/desk?path=${encodeURIComponent(p)}`, token);
    if (!d) { if (role === 'admin') console.log(`no page for ${role}: ${p}`); continue; }
    add(role, p);
    const links = []; JSON.stringify(d, (k, v) => { if (k === 'path' && typeof v === 'string') links.push(v); return v; });
    queue.push(...links);
  }
}
writeFileSync(OUT, JSON.stringify(list, null, 1));
console.log(Object.keys(PEOPLE).map((w) => `${w} ${list.filter((x) => x.who === w).length}`).join(', '), `: ${list.length} screens`);
