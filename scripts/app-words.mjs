// The words of the phone app's screens when the data has gaps: every page of every staff role, every public page and every
// list of a customer and a print shop is read from the running site, and no sentence may show an empty value ("null", "[]",
// "in ."). SPARSE first empties every optional column of a throwaway database, so each gap a real record can have is there.
// Used by scripts/smoke.mjs (each release) and, for the page list and the words on the screen, by the app's test walk
// (apps/zillions-native/scripts/preview). Made-up data only.
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const EMPTY = [/\bnull\b/i, /\bundefined\b/, /\[\s*\]/, /\{\s*\}/, /\(\s*\)/, /\bNaN\b/, /\[object /, /Invalid Date/, /\b(Dec 31, 1969|Jan 1, 1970|1969-12-31|1970-01-01|December 31, 1969|January 1, 1970)\b/, /\S {2,}\S/, /\s[,.;:!?](\s|$)/, /,\s*,/, /:\s*[,.]/, /^.{0,40}[,:]\s*$/, /,\s*\n/, /^\s*[,.;:]\s/];
/** The part of a sentence that shows an empty value, or null when it reads well. */
export const emptyWords = (s) => { for (const e of EMPTY) { const m = e.exec(s); if (m) return s.slice(Math.max(0, m.index - 30), m.index + 40).trim(); } return null; };

/** Empties every column that may be empty, one by one, with triggers off; a column a rule needs keeps its value. */
export const SPARSE = `set session_replication_role = replica;
do $$ declare r record; begin
  for r in select c.table_schema s, c.table_name t, c.column_name k from information_schema.columns c join information_schema.tables x using (table_schema, table_name)
    where x.table_type = 'BASE TABLE' and c.table_schema in ('zil', 'app') and c.is_nullable = 'YES' and c.is_generated = 'NEVER' and c.table_name !~ '(session|token|setting|_event|outbox|job|step)s?$' and c.column_name !~ '(revoked|suspended|deleted|archived)' loop
    begin execute format('update %I.%I set %I = null where %I is not null', r.s, r.t, r.k, r.k); exception when others then null; end;
  end loop;
end $$;
set session_replication_role = origin;`;

const sha = (s) => createHash('sha256').update(s).digest('hex');
export const walkKey = (name) => `walk-${name}-${'x'.repeat(43)}`.slice(0, 43);   // a sign-in for a throwaway database only
export const ROLES = ['admin', 'sales', 'support', 'production', 'finance'];
/** A made-up staff member of the role, signed in on a test phone; answers the sign-in key. */
export function staffRole(sql, role) {
  const id = `22222222-2222-4222-8222-00000000000${ROLES.indexOf(role) + 1}`;
  sql(`insert into app.staff (id, email, name, role) values ('${id}', '${role}@example.test', '${role[0].toUpperCase()}${role.slice(1)} Example', '${role}') on conflict do nothing;
       insert into app.staff_app_token (token_hash, staff_id, sid, device, platform, sfa, mv, expires_at, hard_expires_at, checked_at) values ('${sha(walkKey(role))}', '${id}', 'walk-${role}', 'Test phone', 'ios', extract(epoch from now())::bigint, 0, now() + interval '12 hours', now() + interval '1 day', now()) on conflict do nothing`);
  return walkKey(role);
}
export function customer(sql, name, email) { sql(`insert into zil.customer_sessions (token_hash, customer_id, expires_at) select '${sha(walkKey(name))}', id, now() + interval '1 day' from zil.customers where email = '${email}' on conflict do nothing`); return walkKey(name); }

export const reader = (base) => async (p, token) => { const r = await fetch(`${base}/api/m/v1${p}`, { headers: { 'x-real-ip': `198.51.100.${1 + Math.floor(Math.random() * 250)}`, ...(token ? { authorization: `Bearer ${token}` } : {}) } }); const j = await r.json().catch(() => null); return r.status >= 500 ? { broken: r.status } : (j?.data ?? null); };

/** Every page of a role: its menu, and the first page of each kind behind it. */
export async function* desksOf(api, token, role) {
  const parity = Object.keys(JSON.parse(readFileSync(new URL('../apps/zillions-native/parity.json', import.meta.url), 'utf8')));
  const me = await api('/staff/me', token);
  if (!me?.nav) throw new Error(`no staff answer for ${role}`);
  const kind = (p) => p.split('?')[0].replace(/\/[0-9a-f]{8}-[0-9a-f-]{27}|\/[A-Z]{1,4}-?\d+|\/\d+/g, '/:id');
  const queue = ['/staff', ...me.nav.map((x) => x.path), ...me.work.map((x) => x.path), ...parity.filter((p) => /^\/(staff|admin)(\/|$)/.test(p) && !p.includes('[') && !/break-glass|no-access/.test(p) && (role === 'admin' || !p.startsWith('/admin')))];
  const kinds = new Set();
  while (queue.length) {
    const path = queue.shift(); if (!/^\/(staff|admin)(\/|$)/.test(path) || kinds.has(kind(path))) continue;
    kinds.add(kind(path));
    const desk = await api(`/staff/desk?path=${encodeURIComponent(path)}`, token);
    yield { path, desk };
    JSON.stringify(desk, (k, v) => { if (k === 'path' && typeof v === 'string') queue.push(v); return v; });
  }
}

/** Each role signs its agreement, reads its lessons and passes its quizzes in the app, with the buttons the pages offer. Answers the roles that finished. */
export async function finishAcademy({ base, sql }) {
  const api = reader(base), done = [];
  for (const role of ROLES) {
    const token = staffRole(sql, role), desk = (p) => api(`/staff/desk?path=${encodeURIComponent(p)}`, token);
    const press = async (path, a, more = {}) => { const r = await (await fetch(`${base}/api/m/v1/staff/act`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}`, 'x-real-ip': '198.51.100.77' }, body: JSON.stringify({ path, action: a.action, fields: { ...a.fields, ...more } }) })).json(); if (!r.ok) throw new Error(`${role} ${path} ${a.label}: ${r.error}`); return r.data.message; };
    const acts = (d, name) => { const out = []; JSON.stringify(d, (k, v) => { if (v?.action === name) out.push(v); return v; }); return out; };
    const sign = acts(await desk('/staff/agreement'), 'staff_agreement_sign')[0];
    if (sign) await press('/staff/agreement', sign, { name: `${role[0].toUpperCase()}${role.slice(1)} Example`, agree: 'on' });
    const slugs = sql(`select s.slug from app.academy_path p join app.academy_path_section ps on ps.path_code = p.code join app.academy_section s on s.id = ps.section_id where '${role}' = any (p.roles) order by p.sort, ps.sort`).split('\n').filter(Boolean);
    let passed = 0;
    for (const slug of slugs) {
      const path = `/staff/academy/${slug}`, page = await desk(path);
      for (const a of acts(page, 'academy_seen')) await press(path, a);
      const answers = sql(`select q.answer from app.academy_question q join app.academy_section s on s.id = q.section_id where s.slug = '${slug}' order by q.sort`).split('\n');
      const said = await press(path, acts(page, 'academy_quiz')[0], Object.fromEntries(answers.map((a, i) => [`q${i}`, a])));
      if (/Passed/.test(said) && acts(await desk(path), 'academy_seen').length === 0) passed++;
    }
    if (slugs.length && passed === slugs.length) done.push(role);
  }
  return done;
}

// what a person does not read: addresses, ids and what a form sends
const QUIET = new Set(['fields', 'path', 'query', 'id', 'value', 'options', 'action', 't', 'url', 'href', 'file', 'tone', 'slug', 'key', 'search', 'token', 'src', 'name', 'with', 'src', 'file_url']);
export function wordsOf(v, out = [], k = '') {
  if (typeof v === 'string') out.push(v);
  else if (Array.isArray(v) && v.length > 0 && v.every((x) => x && typeof x === 'object' && typeof x.text === 'string' && !('t' in x) && !('who' in x))) out.push(v.map((x) => x.text).join(''));   // the runs of one sentence
  else if (Array.isArray(v)) for (const x of v) wordsOf(x, out, k);
  else if (v && typeof v === 'object') for (const [kk, x] of Object.entries(v)) if (!QUIET.has(kk) || typeof x === 'object' && kk !== 'fields' && kk !== 'query' && kk !== 'options' && kk !== 'with') wordsOf(x, out, kk);
  return out;
}

/** Every fault as "role page: the words". `sql` runs a statement as the database owner. */
export async function appWords({ base, sql }) {
  const api = reader(base), faults = new Set(); let pages = 0;
  const read = (who, path, answer) => { pages++; if (!answer || answer.broken) { faults.add(`${who} ${path}: ${answer?.broken ? `the site answered ${answer.broken}` : 'no page'}`); return; } for (const w of wordsOf(answer)) { const e = emptyWords(w); if (e) faults.add(`${who} ${path.replace(/[0-9a-f]{8}-[0-9a-f-]{27}/, ':id')}: ${e}`); } };
  for (const role of ROLES) for await (const { path, desk } of desksOf(api, staffRole(sql, role), role)) if (desk || role === 'admin') read(role, path, desk);
  const buyer = sql(`select c.email from zil.customers c join zil.orders o on o.customer_id = c.id group by 1 order by count(*) desc, 1 limit 1`), member = sql(`select m.email from zil.print_shop_members m join zil.fulfilment_jobs j on j.shop_id = m.shop_id group by 1 order by count(*) desc limit 1`);
  if (buyer) { const t = customer(sql, 'customer', buyer); for (const p of ['/me', '/orders', '/updates', '/rewards', '/notifications', '/quotes']) { const a = await api(p, t); if (a) read('customer', p, a); } for (const o of (await api('/orders', t))?.orders ?? []) read('customer', `/orders/${o.number}`, await api(`/orders/${o.number}`, t)); }
  if (member) { sql(`insert into zil.customers (email, name) values ('${member}', 'Pat Press') on conflict (email) do nothing`); const t = customer(sql, 'shop', member); const home = await api('/shop/home', t); if (home) read('shop', '/shop', home); }
  for (const p of sql(`select 'order/' || token from zil.orders union all select 'quote/' || token from zil.quotes`).split('\n').filter(Boolean)) { const [kind, t] = p.split('/'), a = await api(`/shop/${kind}?t=${t}`); if (a) read('visitor', `/${kind}`, a); }
  return { pages, faults: [...faults] };
}
