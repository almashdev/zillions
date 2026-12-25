// The site the app reads in the Simulator check of its widgets (almash REQ-120; .github/workflows/widget-shots.yml, and almashdev/almash
// scripts/native-widgets.mjs says what is exported here). Made-up orders and jobs only. The words come from the real site code,
// src/features/mobile/glance-view.ts, so the pictures show what a person would see. One staff sign-in stands for everyone: the widget and
// the card draw what the site answers, whoever's day it is.
import { createServer } from 'node:http';
import { glanceView } from '../../../src/features/mobile/glance-view.ts';

const day = (n) => new Date(Date.now() + n * 86_400_000).toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
// a card runs in waking hours only, and this check runs at any hour: the day is read as at noon in Toronto
const noon = () => Date.parse(`${day(0)}T17:00:00Z`);
const COLOURS = ['t-shirt.cc0000', 'hoodie.0a0a0a', 't-shirt.ffffff'], pic = (n) => COLOURS[n % COLOURS.length];
const order = (n, status, due, proof = false) => ({ id: `order-${n}`, number: `Z-${n}`, status, due, proof, pic: pic(n) });
const job = (n, status, due) => ({ id: `job-${n}`, number: `J-${n}`, status, due, pic: pic(n) });
const queue = (k, n, url, now = false) => ({ k, n, url, now });
const DAYS = {
  'customer-shipped': () => ({ kind: 'customer', orders: [order(1042, 'shipped', day(0)), order(1050, 'in_production', day(3)), order(1057, 'new', null)], quotes: [{ number: 'Q-2031', token: 'q'.repeat(43) }] }),
  'customer-proof': () => ({ kind: 'customer', orders: [order(1050, 'paid', null, true), order(1051, 'in_production', day(4))], quotes: [] }),
  shop: () => ({ kind: 'shop', late: 1, jobs: [job(311, 'printing', day(-1)), job(315, 'printed', day(0)), job(320, 'routed', day(4))] }),
  admin: () => ({ kind: 'staff', todos: 2, queues: [queue('Proofs to send', 3, '/staff/orders'), queue('Late orders', 1, '/staff/orders', true), queue('Leads with no owner', 4, '/staff/leads')] }),
  clear: () => ({ kind: 'staff', todos: 0, queues: [] })
};
export const signIn = `staff/app-return?code=${'s'.repeat(43)}`;
export const menu = 'Today|Orders|Leads|Money';
export const people = [
  { who: 'customer-shipped', home: 'Today|Order Z-1042', live: 'Order Z-1042' },
  { who: 'customer-proof', home: 'Proof ready|Z-1050', live: null },
  { who: 'shop', home: 'Late to ship|Job J-315', live: 'Job J-315' },
  { who: 'admin', home: 'Late orders|Proofs to send', live: null },
  { who: 'clear', home: 'All clear', live: null }
];

const ME = { id: 'staff-1', name: 'Sam Example', role: 'admin', nav: [{ path: '/staff/orders', label: 'Orders' }], work: [{ path: '/staff/orders', label: 'Orders' }], money_ok: true, hub_ok: true };
export async function serve(port) {
  let who = people[0].who;
  const answers = {
    '/meta': () => ({ version: 1, min_build: 1, site: 'https://zillions.ink', help: '', privacy: '', terms: '', shop: '', delete_account: '' }),
    '/screen': () => ({ path: '/', title: 'Zillions', description: null, blocks: [] }),
    '/staff/auth/trade': () => ({ token: 'saved-staff-token', expires_in_hours: 12, staff: { id: ME.id, name: ME.name, role: ME.role } }),
    '/staff/me': () => ME,
    '/staff/live': () => ({}),
    '/staff/desk': () => ({ path: '/staff', title: 'Today', blocks: [] }),
    '/staff/glance': () => {
      const v = glanceView(DAYS[who](), noon());
      if (v.refused.length) console.log(`::error::${who}: ${v.refused.join('; ')}`);
      return { view: { ...v.view, at: new Date().toISOString() }, showing: null, seen: [] };
    }
  };
  const server = createServer((req, res) => {
    const path = new URL(req.url, 'http://x').pathname.replace('/api/m/v1', '');
    console.log(`${req.method} ${path}${answers[path] ? '' : ' (no saved answer)'}`);
    // an error the app reports is a line of the run's log
    if (path === '/api/client-error') { let b = ''; req.on('data', (d) => { b += d; }).on('end', () => { console.log(`::error::the app reported ${b.slice(0, 1500)}`); res.end('{}'); }); return; }
    // the garment drawings of the widget are the live site's own
    if (path.startsWith('/garment/')) {
      fetch(`https://zillions.ink${path}`).then(async (r) => { res.statusCode = r.status; res.setHeader('content-type', r.headers.get('content-type') ?? ''); res.end(Buffer.from(await r.arrayBuffer())); })
        .catch((e) => { console.log(`::error::${path}: ${e.message}`); res.statusCode = 502; res.end(); });
      return;
    }
    req.resume(); res.setHeader('content-type', 'application/json');
    // as the real site: a path without an answer is a refusal, never an empty page that the app cannot draw
    if (!answers[path]) { res.statusCode = 404; res.end(JSON.stringify({ ok: false, code: 'not_found', error: 'That was not found.' })); return; }
    res.end(JSON.stringify({ ok: true, data: answers[path]() }));
  });
  await new Promise((r) => { server.listen(port, r); });
  return { port: server.address().port, show: (w) => { who = w; }, close: () => new Promise((r) => { server.closeAllConnections(); server.close(r); }) };
}
