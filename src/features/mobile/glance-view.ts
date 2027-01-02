import { safeGlance, sayer, timeWords, type Board, type BoardChoice, type BoardRow, type GlanceLook, type GlanceView, type Live, type Vocab } from '@almash/kit/glance';

// What the phone shows outside the app (almash REQ-120): the widget and the Lock Screen and Dynamic Island card, from the facts of
// app.glance_facts (0123). A Lock Screen is public, so every text is one of these phrases with an order number, a count or a day in it;
// the kit takes out anything else. Pure: the app's route and the minute tick share it.
const say = {
  myOrders: 'Your orders', order: 'Order {ref}', noOrders: 'No other orders', quote: 'Quote {ref}', quoteReady: 'Quote ready', answer: 'Ready for your answer',
  proofReady: 'Proof ready', proofOf: 'Check order {ref}', unpaid: 'Waiting for payment', toPay: 'To pay', paid: 'Paid', making: 'In production', shipped: 'Shipped', onItsWay: 'Order {ref}, shipped', expected: 'Order {ref}, expected {time}', arrives: 'Shipped, expected today', today: 'Today',
  myJobs: 'Your jobs', job: 'Job {ref}', noJobs: 'No other jobs', late: 'Late', lateJobs: 'Late to ship', shipDay: 'Job {ref} ships {time}', shipToday: 'Due to ship today', shipShort: 'Ship today',
  routed: 'New job', blanks: 'Blanks on their way', received: 'Blanks are here', printing: 'Printing', printed: 'Printed',
  team: 'Zillions today', clear: 'All clear', nothing: 'Nothing is waiting', todos: 'To dos',
  nLate: '{n} late', nToDo: '{n} to do', sales: 'Sales', production: 'Production', money: 'Money'
} as const;
/** The queue names of app.staff_today: a new one is left out of the widget until it is added here (a test reads them from the database's own function). */
export const QUEUES = ['Leads with no owner', 'Follow-ups due', 'Waiting for an answer', 'Quotes ending soon', 'Problems to decide', 'Proofs to send', 'Ready to print', 'Late orders', 'Jobs with a problem', 'Refunds to send', 'Payouts that failed', 'Disputes to answer', 'Reviews to publish', 'Unpaid orders'] as const;
/** The boards an Admin can pick for a widget (hold it, Edit Widget, Show): the queues of one function each. The other roles have one function, so nothing to pick. */
export const AREAS: ReadonlyArray<{ name: string; queues: ReadonlyArray<(typeof QUEUES)[number]> }> = [
  { name: say.sales, queues: ['Leads with no owner', 'Follow-ups due', 'Waiting for an answer', 'Quotes ending soon', 'Reviews to publish'] },
  { name: say.production, queues: ['Problems to decide', 'Proofs to send', 'Ready to print', 'Late orders', 'Jobs with a problem'] },
  { name: say.money, queues: ['Refunds to send', 'Payouts that failed', 'Disputes to answer', 'Unpaid orders'] }
];
export const VOCAB: Vocab = { phrases: say, items: QUEUES };
const t = sayer(VOCAB);
const clock = timeWords('America/Toronto');

export type GlanceFacts =
  | { kind: 'customer'; orders: Array<{ id: string; number: string; status: string; due: string | null; proof: boolean; /** "t-shirt.cc0000" */ pic?: string | null }>; quotes: Array<{ number: string; token: string }> }
  | { kind: 'shop'; late: number; jobs: Array<{ id: string; number: string; status: string; due: string | null; pic?: string | null }> }
  | { kind: 'staff'; role?: string; queues: Array<{ k: string; n: number; url: string; now: boolean }>; todos: number }
  /** Access ended: the phone shows nothing. */
  | { kind: 'none' };

/** Our own drawing of the garment in its colour, never the customer's artwork: what is made stays private. */
const garment = (x: { pic?: string | null }): { pic?: string } => (x.pic && /^[a-z-]{3,20}\.[0-9a-f]{6}$/.test(x.pic) ? { pic: `/garment/${x.pic.replace('.', '.front.')}.png` } : {});
const noon = (d: string) => `${d}T17:00:00Z`;
/** "Today", "Tomorrow", "Fri, Jan 2"; a day that has passed says nothing. */
const day = (d: string | null, now: number): string => (d && noon(d).slice(0, 10) >= today(now) ? clock.day(noon(d), now) : '');
const today = (now: number) => new Date(now).toLocaleDateString('en-CA', { timeZone: 'America/Toronto' });
/** A card for the day itself, in waking hours: it lasts 8 hours at most, so it never starts at midnight. */
const isToday = (d: string | null, now: number) => { const h = Number(new Date(now).toLocaleTimeString('en-CA', { hour: '2-digit', hourCycle: 'h23', timeZone: 'America/Toronto' }).slice(0, 2)); return d === today(now) && h >= 9 && h < 20; };
const card = (kind: string, id: string, title: string, step: string, short: string, path: string): Live => ({ kind, id, icon: 'box', title, step, short, startsAt: null, endsAt: null, staleAt: null, path });

function customer(f: Extract<GlanceFacts, { kind: 'customer' }>, now: number): { board: Board | null; live: Live[] } {
  const at = (o: { number: string }) => `/account/orders/${o.number}`;
  const words: Record<string, string> = { new: say.unpaid, paid: say.paid, in_production: say.making, shipped: say.shipped };
  const live = f.orders.filter((o) => o.status === 'shipped' && isToday(o.due, now)).map((o) => card('delivery', o.id, t('order', { ref: o.number }), say.arrives, say.today, at(o)));
  const [first, ...rest] = f.orders, q = f.quotes[0];
  if (!first && !q) return { board: null, live };
  const when = first && first.status !== 'new' ? day(first.due, now) : '';
  const lead: Board['lead'] = !first ? { value: say.quoteReady, label: t('quote', { ref: q!.number }), icon: 'done', tone: 'good', until: null, path: `/q/${q!.token}` }
    : first.proof ? { value: say.proofReady, label: t('proofOf', { ref: first.number }), icon: 'print', tone: 'warn', until: null, path: at(first) }
      : first.status === 'new' ? { value: say.toPay, label: t('order', { ref: first.number }), icon: 'alert', tone: 'warn', until: null, path: at(first) }
        : first.status === 'shipped' ? { value: when || say.shipped, label: t('onItsWay', { ref: first.number }), icon: 'box', tone: 'good', until: null, path: at(first) }
          : { value: words[first.status] ?? say.paid, label: when ? t('expected', { ref: first.number, time: when }) : t('order', { ref: first.number }), icon: 'print', tone: 'brand', until: null, path: at(first) };
  if (first) Object.assign(lead, garment(first));
  const rows: BoardRow[] = [
    ...(first ? f.quotes : f.quotes.slice(1)).map((x): BoardRow => ({ title: t('quote', { ref: x.number }), note: say.answer, time: '', icon: 'done', tone: 'good', path: `/q/${x.token}` })),
    ...rest.map((o): BoardRow => ({ title: t('order', { ref: o.number }), note: o.proof ? say.proofReady : words[o.status] ?? '', time: o.status === 'new' ? '' : day(o.due, now), icon: o.status === 'shipped' ? 'box' : 'print', tone: o.proof || o.status === 'new' ? 'warn' : 'quiet', path: at(o), ...garment(o) }))
  ];
  const yours = f.orders.filter((o) => o.proof || o.status === 'new').length + f.quotes.length;   // the first is the lead: the chip says there are more
  return { board: { title: say.myOrders, path: '/account/orders', lead, rows: rows.slice(0, 3), nothing: say.noOrders, ...(yours > 1 ? { chip: { text: t('nToDo', { n: yours }), tone: 'warn' as const } } : {}) }, live };
}

function shop(f: Extract<GlanceFacts, { kind: 'shop' }>, now: number): { board: Board | null; live: Live[] } {
  const at = (j: { id: string }) => `/shop/jobs/${j.id}`;
  const words: Record<string, string> = { routed: say.routed, blanks_ordered: say.blanks, blanks_shipped: say.blanks, blanks_received: say.received, printing: say.printing, printed: say.printed };
  const late = (j: { due: string | null }) => !!j.due && j.due < today(now);
  const live = f.jobs.filter((j) => ['blanks_received', 'printing', 'printed'].includes(j.status) && isToday(j.due, now)).map((j) => card('ship', j.id, t('job', { ref: j.number }), say.shipToday, say.shipShort, at(j)));
  const [first, ...rest] = f.jobs;
  if (!first) return { board: null, live };
  const lead: Board['lead'] = f.late > 0 ? { value: String(Math.min(f.late, 9999)), label: say.lateJobs, icon: 'alert', tone: 'bad', until: null, path: '/shop' }
    : { value: words[first.status] ?? say.routed, label: day(first.due, now) ? t('shipDay', { ref: first.number, time: day(first.due, now) }) : t('job', { ref: first.number }), icon: 'print', tone: 'brand', until: null, path: at(first), ...garment(first) };
  const row = (j: (typeof f.jobs)[number]): BoardRow => ({ title: t('job', { ref: j.number }), note: words[j.status] ?? '', time: late(j) ? say.late : day(j.due, now), icon: 'print', tone: late(j) ? 'bad' : j.status === 'routed' ? 'warn' : 'quiet', path: at(j), ...garment(j) });
  const isNew = f.jobs.some((j) => j.status === 'routed') && (f.late > 0 || first.status !== 'routed');
  return { board: { title: say.myJobs, path: '/shop', lead, rows: (f.late > 0 ? f.jobs : rest).slice(0, 3).map(row), nothing: say.noJobs, ...(isNew ? { chip: { text: say.routed, tone: 'warn' as const } } : {}) }, live };
}

type Queue = { k: string; n: number; page: string; tone: 'warn' | 'brand' };
function queueBoard(title: string, all: Queue[]): Board {
  const [first, ...rest] = all, n = (x: number) => String(Math.min(x, 9999)), late = all.find((q) => q.k === 'Late orders');
  return {
    title, path: '/staff', nothing: say.nothing,
    lead: first ? { value: n(first.n), label: first.k, icon: 'alert', tone: first.tone, until: null, path: first.page } : { value: say.clear, label: say.nothing, icon: 'done', tone: 'good', until: null, path: '/staff' },
    rows: rest.slice(0, 3).map((x): BoardRow => ({ title: x.k, note: '', time: n(x.n), icon: 'job', tone: x.tone, path: x.page })),
    ...(late && late !== first ? { chip: { text: t('nLate', { n: Math.min(late.n, 9999) }), tone: 'bad' as const } } : {})
  };
}
function staff(f: Extract<GlanceFacts, { kind: 'staff' }>): { board: Board; more: BoardChoice[]; live: Live[] } {
  const all = [...f.queues].sort((a, b) => Number(b.now) - Number(a.now)).filter((q) => (QUEUES as readonly string[]).includes(q.k)).map((q): Queue => ({ k: q.k, n: q.n, page: q.url.split('?')[0]!, tone: q.now ? 'warn' : 'brand' }));
  const todos: Queue[] = f.todos ? [{ k: say.todos, n: f.todos, page: '/staff', tone: 'brand' }] : [];
  // a board with nothing waiting stays on the list and says so: a widget set to it never changes subject by itself
  const more = f.role === 'admin' ? AREAS.map((a) => ({ name: a.name, board: queueBoard(a.name, all.filter((q) => (a.queues as readonly string[]).includes(q.k))) })) : [];
  return { board: queueBoard(say.team, [...all, ...todos]), more, live: [] };
}

/** The phone's view of one person, with everything that may not be on a Lock Screen taken out. */
export function glanceView(f: GlanceFacts, now = Date.now()): { view: GlanceView; refused: string[] } {
  const v = f.kind === 'none' ? { board: null, live: [] } : f.kind === 'customer' ? customer(f, now) : f.kind === 'shop' ? shop(f, now) : staff(f);
  return safeGlance({ at: new Date(now).toISOString(), ...v }, VOCAB);
}

/** The card's colours when the server starts it (the app's own: apps/zillions-native/src/theme.ts; a test keeps them the same). */
const light = { bg: '#FFFFFF', card: '#F5F5F5', text: '#0A0A0A', dim: '#555555', brand: '#CC0000', good: '#1E6B3A', warn: '#9A4A00', bad: '#AA0000' };
const dark = { bg: '#171717', card: '#232323', text: '#F5F5F5', dim: '#B3B3B3', brand: '#FF4D4D', good: '#6FCF8F', warn: '#F0A060', bad: '#FF8080' };
export const LOOK: GlanceLook = { name: 'Zillions', scheme: 'zillions', symbol: 'tshirt.fill', light, dark };
/** The first app version that can draw a card. */
export const GLANCE_MIN_APP = '1.1.0';

const text = (v: unknown, n: number): string | null => (typeof v === 'string' && v.length > 0 && v.length <= n && !/\s/.test(v) ? v : null);
const hex = (v: unknown) => { const s = text(v, 600); return s && /^[0-9a-f]{20,600}$/i.test(s) ? s : null; };
const obj = (b: unknown): Record<string, unknown> => (b && typeof b === 'object' && !Array.isArray(b) ? (b as Record<string, unknown>) : {});
/** What the app may say about its phone. No token: the view is still answered, nothing is kept. */
export function readPhone(b: unknown) {
  const o = obj(b), token = text(o.token, 4096);
  return { token: token && token.length >= 20 ? token : null, platform: o.platform === 'android' ? 'android' : 'ios', app: /^\d{1,4}(\.\d{1,4}){1,2}$/.test(String(o.app)) ? String(o.app) : null, start: hex(o.start), draws: o.draws !== false };
}
/** A card that runs on the phone, or is over. Anything else is null. */
export function readCard(b: unknown): { [k: string]: unknown } | null {
  const o = obj(b), { token } = readPhone(b);
  if (!token) return null;
  if (o.over === 'swiped' || o.over === 'done') return { token, over: o.over };
  const key = text(o.key, 100), activity = text(o.activity, 80);
  return key && /^[a-z][a-z_]{1,23}:[A-Za-z0-9-]{1,64}$/.test(key) && activity ? { token, key, activity, live: hex(o.live) } : null;
}
