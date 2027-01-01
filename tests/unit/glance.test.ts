import { readdirSync, readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { AREAS, glanceView, LOOK, QUEUES, readCard, readPhone, type GlanceFacts } from '@/features/mobile/glance-view';
import { matchRoute } from '@/features/mobile/contract';

const NOON = Date.parse('2027-01-13T17:00:00Z'), NIGHT = Date.parse('2027-01-13T05:30:00Z');   // 12:00 and 00:30 in Toronto
const order = (n: number, status: string, due: string | null, proof = false) => ({ id: `o-${n}`, number: `Z-${n}`, status, due, proof });
const see = (f: GlanceFacts, now = NOON) => { const r = glanceView(f, now); expect(r.refused).toEqual([]); return r.view; };

test('a customer reads what needs them first, then what comes next', () => {
  const v = see({ kind: 'customer', orders: [order(1, 'paid', null, true), order(2, 'shipped', '2027-01-14'), order(3, 'new', '2027-01-20')], quotes: [{ number: 'Q-7', token: 'a'.repeat(43) }] });
  expect(v.board?.lead).toMatchObject({ value: 'Proof ready', label: 'Check order Z-1', path: '/account/orders/Z-1' });
  expect(v.board?.rows.map((r) => `${r.title}|${r.note}|${r.time}`)).toEqual(['Quote Q-7|Ready for your answer|', 'Order Z-2|Shipped|Tomorrow', 'Order Z-3|Waiting for payment|']);
  expect(see({ kind: 'customer', orders: [], quotes: [{ number: 'Q-7', token: 'a'.repeat(43) }] }).board?.lead.value).toBe('Quote ready');
  expect(see({ kind: 'customer', orders: [], quotes: [] }).board).toBeNull();
});
test('the card is for the day a shipped order is expected, in waking hours only', () => {
  const f: GlanceFacts = { kind: 'customer', orders: [order(2, 'shipped', '2027-01-13'), order(4, 'in_production', '2027-01-13')], quotes: [] };
  expect(see(f).live).toMatchObject([{ kind: 'delivery', id: 'o-2', title: 'Order Z-2', step: 'Shipped, expected today', short: 'Today' }]);
  expect(see(f, NIGHT).live).toEqual([]);
  expect(see({ ...f, orders: [order(2, 'shipped', '2027-01-12')] }).board?.lead).toMatchObject({ value: 'Shipped' });
});
test('no words of ours read as an address, a phone number or an amount, with real order numbers in them', () => {
  for (const status of ['new', 'paid', 'in_production', 'shipped']) for (const due of [null, '2027-01-12', '2027-01-13', '2027-01-20']) for (const proof of [true, false]) {
    expect(see({ kind: 'customer', orders: [order(1042, status, due, proof), order(1050, status, due, proof)], quotes: [{ number: 'Q-2031', token: 'a'.repeat(43) }] }).board).not.toBeNull();
  }
  for (const status of ['routed', 'blanks_ordered', 'blanks_shipped', 'blanks_received', 'printing', 'printed']) for (const due of [null, '2027-01-12', '2027-01-13']) {
    expect(see({ kind: 'shop', late: 0, jobs: [{ id: 'j-1', number: 'J-1042', status, due }] }).board).not.toBeNull();
  }
});
test('a print shop reads what is late, then the next job, and gets a card on the day a job ships', () => {
  const job = (n: number, status: string, due: string | null) => ({ id: `j-${n}`, number: `J-${n}`, status, due });
  const v = see({ kind: 'shop', late: 1, jobs: [job(1, 'printing', '2027-01-12'), job(2, 'printed', '2027-01-13'), job(3, 'routed', '2027-01-15')] });
  expect(v.board?.lead).toMatchObject({ value: '1', label: 'Late to ship', tone: 'bad' });
  expect(v.board?.rows.map((r) => `${r.note}|${r.time}`)).toEqual(['Printing|Late', 'Printed|Today', 'New job|Fri, Jan 15']);
  expect(v.live.map((l) => l.id)).toEqual(['j-2']);
  expect(see({ kind: 'shop', late: 0, jobs: [job(3, 'routed', '2027-01-15')] }).board?.lead.label).toBe('Job J-3 ships Fri, Jan 15');
});
test('an order and a job show our own drawing of the garment, and nothing else is let through as a picture', () => {
  const v = see({ kind: 'customer', orders: [{ ...order(1, 'paid', null), pic: 't-shirt.cc0000' }, { ...order(2, 'paid', null), pic: 'designs/a.png' }], quotes: [] });
  expect(v.board?.lead.pic).toBe('/garment/t-shirt.front.cc0000.png');
  expect(v.board?.rows[0]).not.toHaveProperty('pic');
  expect(see({ kind: 'shop', late: 0, jobs: [{ id: 'j-1', number: 'J-1', status: 'routed', due: null, pic: 'hoodie.0a0a0a' }] }).board?.lead.pic).toBe('/garment/hoodie.front.0a0a0a.png');
});
test('staff read the queues that cannot wait first; an ended person reads nothing', () => {
  const v = see({ kind: 'staff', todos: 2, queues: [{ k: 'Proofs to send', n: 3, url: '/staff/orders?view=board', now: false }, { k: 'Late orders', n: 1, url: '/staff/orders?view=board', now: true }] });
  expect(v.board?.lead).toMatchObject({ value: '1', label: 'Late orders', path: '/staff/orders' });
  expect(v.board?.rows.map((r) => r.title)).toEqual(['Proofs to send', 'To dos']);
  expect(see({ kind: 'staff', todos: 0, queues: [] }).board?.lead.value).toBe('All clear');
  expect(see({ kind: 'none' })).toMatchObject({ board: null, live: [] });
});
test('the chip says what else needs somebody, never what the first line already says', () => {
  const two = see({ kind: 'customer', orders: [order(1, 'paid', null, true), order(3, 'new', null)], quotes: [] });
  expect(two.board?.chip).toEqual({ text: '2 to do', tone: 'warn' });
  expect(see({ kind: 'customer', orders: [order(1, 'paid', null, true), order(2, 'paid', null)], quotes: [] }).board).not.toHaveProperty('chip.text');
  const job = (n: number, status: string, due: string | null) => ({ id: `j-${n}`, number: `J-${n}`, status, due });
  expect(see({ kind: 'shop', late: 1, jobs: [job(1, 'printing', '2027-01-12'), job(2, 'routed', '2027-01-15')] }).board?.chip?.text).toBe('New job');
  expect(see({ kind: 'shop', late: 0, jobs: [job(2, 'routed', '2027-01-15')] }).board?.chip).toBeUndefined();
  const q = (k: string, n: number, now: boolean) => ({ k, n, url: '/staff/orders', now });
  expect(see({ kind: 'staff', todos: 0, queues: [q('Waiting for an answer', 1, true), q('Late orders', 2, true)] }).board?.chip).toEqual({ text: '2 late', tone: 'bad' });
  expect(see({ kind: 'staff', todos: 0, queues: [q('Late orders', 2, true)] }).board?.chip).toBeUndefined();
});
test('an Admin picks a board of one function; every queue is on one of them; other roles have nothing to pick', () => {
  const queues = [{ k: 'Waiting for an answer', n: 1, url: '/staff/inbox', now: true }, { k: 'Late orders', n: 2, url: '/staff/orders?view=board', now: true }];
  const v = see({ kind: 'staff', role: 'admin', todos: 1, queues });
  expect(v.more?.map((m) => `${m.name}|${m.board.lead.value}|${m.board.lead.label}`)).toEqual(['Sales|1|Waiting for an answer', 'Production|2|Late orders', 'Money|All clear|Nothing is waiting']);
  expect(see({ kind: 'staff', role: 'production', todos: 0, queues }).more).toEqual([]);
  expect(AREAS.flatMap((a) => a.queues).sort()).toEqual([...QUEUES].sort());
});
test('every queue the database names has its words here', () => {
  const dir = 'db/migrations/', sql = readdirSync(dir).sort().map((f) => readFileSync(dir + f, 'utf8')).filter((s) => /function app\.staff_today\(/.test(s) && /'k',/.test(s)).at(-1)!;
  const names = [...sql.slice(sql.indexOf('function app.staff_today(')).matchAll(/jsonb_build_object\('k', '([^']+)'/g)].map((m) => m[1] === 'Chats waiting' ? 'Waiting for an answer' : m[1]); // 0226 renames that one in place
  expect(names.length).toBeGreaterThan(8);
  for (const n of names) expect(QUEUES).toContain(n);
});
test('the card has the app\'s own colours, whoever starts it', () => {
  const theme = readFileSync('apps/zillions-native/src/theme.ts', 'utf8');   // read as text: the file itself needs React Native
  for (const m of ['light', 'dark'] as const) { const t = Object.fromEntries([...theme.match(new RegExp(`\\b${m}: \\{([^}]+)\\}`))![1]!.matchAll(/(\w+): '(#\w+)'/g)].map((x) => [x[1], x[2]])); expect(LOOK[m]).toEqual({ bg: t.card, card: t.surface, text: t.text, dim: t.text2, brand: t.ink, good: t.ok, warn: t.warn, bad: t.bad }); }
});
test('the phone says only what it may', () => {
  expect(readPhone({ token: 'short', who: 'customer:x', app: '1.1.0; drop', start: 'zz' })).toEqual({ token: null, platform: 'ios', app: null, start: null, draws: true });
  expect(readCard({ token: 't'.repeat(30), key: 'delivery:o-1', activity: 'A1', live: 'ab'.repeat(20) })).toMatchObject({ key: 'delivery:o-1' });
  for (const b of [null, [], { token: 't'.repeat(30) }, { token: 't'.repeat(30), key: 'Bad key', activity: 'A' }, { over: 'done' }]) expect(readCard(b)).toBeNull();
  expect(matchRoute('POST', '/staff/glance')?.route.auth).toBe('staff');
  expect(matchRoute('POST', '/glance')?.route.auth).toBe('customer');
});
