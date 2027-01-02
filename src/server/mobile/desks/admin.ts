import { stop } from '@almash/kit/time';
import 'server-only';
import { CHANNEL_LABEL, pageName, type LensDevice } from '@almash/kit/lens/model';
import { ago, HEALTH_WORDS, replyHealth, type ReplyChannelRow } from '@almash/kit/reply-watch/model';
import { rewriteReasonText } from '@almash/kit/seo';
import { crawlerVerdict, healSections, type HealStatus } from '@almash/kit/heal';
import { scenesText, type AcademyAdminData, type Deck } from '@almash/kit/learn';
import { deck } from '@/content/deck';
import { deckUpdates } from '@/content/deck-updates';
import { firstOfNextMonth } from '@/features/investors/returns';
import { staffNav } from '@/features/staff/nav';
import { paidAsk, stuck, type StuckPayout } from '@/features/staff/stuck-payout';
import { learn } from '@/features/learn/server';
import type { DBlock, DField } from '@/features/mobile/desk';
import { call } from '../../db';
import { env } from '../../env';
import type { EmailRuleRow } from '@almash/kit/ui';
import { setting } from '../../settings';
import type { InvestorSettings } from '../../investors';
import { investorDeps } from '../../investor';
import { adminRead, longDate, shownKinds, versionLine } from '@almash/kit/investor';
import { settingFields, settingTitle } from '@/features/staff/setting-fields';
import type { Builder } from './kit';
import { auditWho, auditWords } from '@/features/staff/audit-words';
import { NEWS_MAX, NEWS_NONE, NEWS_PURPOSE, NEWS_STOPS, NEWS_WAYS, newProductLine, newsPeople, newsRun, type ProductNews } from '@/lib/product-news';
import { greetingDay, type GreetingList } from '@almash/kit/greetings/model';
import { GREETING_NO_ADDRESS, GREETING_PURPOSE, PROMO_PURPOSE, PROMO_STATE, promoDetail, type PromoRow } from '@/lib/promo';
import { act, cad, count, input, join, read, row, sentences, startCase, text, tone, when, whenEnd, words } from './kit';
import { longDay } from '@/lib/clock';
import { isoDay } from '@almash/kit/time';

// The Admin pages (src/app/admin/<name>/page.tsx), each read the way its site page reads (the same admin_read names and the
// same words) and described as a desk. The desk router answers every role but Admin the closed page, as the site's
// layout sends them to /staff. Actions are the names in src/server/staff-allowed.ts and src/server/mobile/admin-custom.ts.
const UUID = /^[0-9a-f-]{36}$/;
const denied = (path: string, title: string, why: string) => ({ path, title, up: '/admin', blocks: [text(why, true)] });

// ---- the index: the Admin pages, as the site's header lists them
export const adminHome: Builder = async ({ staff, path }) => ({
  path, title: 'Admin', kicker: `${staff.name}, ${staff.role}`, purpose: 'Settings, access, money approvals, the audit log and the server.', up: '/staff',
  blocks: [{ t: 'list', search: true, empty: 'Nothing here.', rows: staffNav('admin').filter(([p]) => p.startsWith('/admin')).map(([p, label]) => row(p, label, { path: p })) }]
});

// ---- audit log
export const audit: Builder = async ({ staff, path, query }) => {
  const actor = query.get('actor') ?? '';
  const rows = await read<Array<{ at: string; actor: string; action: string; subject: string | null }>>(staff, 'admin_read', 'audit', { actor: UUID.test(actor) ? actor : '' });
  if (!rows) return denied(path, 'Audit log', 'The audit log is for administrators.');
  return { path, title: 'Audit log', kicker: 'Admin', purpose: 'Every sensitive change and sign-in, newest first. It cannot be edited.', up: '/admin',
    blocks: [{ t: 'list', search: true, empty: 'Nothing recorded yet.', rows: rows.map((r, i) => { const w = auditWords(r.action, r.subject);
      return row(String(i), w.what, { detail: join(auditWho(r.actor), w.on, when(r.at)), search: `${r.action} ${r.subject ?? ''}` }); }) }] };
};

// ---- company documents
const DOC_KINDS: Array<[string, string]> = [['articles', 'Articles of incorporation'], ['insurance', 'Insurance'], ['lease', 'Lease'], ['agreement', 'Agreement'], ['licence', 'Licence or permit'], ['tax', 'Tax'], ['other', 'Other']];
interface Doc { id: string; kind: string; title: string; notes: string | null; expires_on: string | null; archived: boolean; version: number; days_left: number | null;
  current: { id: string; size_bytes: number; created_at: string; note: string | null } | null; history: Array<{ id: string; version: number; created_at: string; note: string | null }> }
export const companyDocuments: Builder = async ({ staff, path }) => {
  const d = await read<{ rows: Doc[] }>(staff, 'admin_read', 'company_documents');
  if (!d) return denied(path, 'Company documents', 'Company documents are for administrators.');
  const label = (k: string) => DOC_KINDS.find(([x]) => x === k)?.[1] ?? k;
  const kinds = DOC_KINDS.map(([value, l]) => ({ value, label: l }));
  const ending = d.rows.filter((r) => !r.archived && r.days_left !== null && r.days_left <= 30);
  const fields = (r: Doc) => [input('title', 'Title', { required: true, value: r.title, max: 120 }), input('kind', 'Kind', { kind: 'select', value: r.kind, options: kinds }), input('expires_on', 'Ends on', { kind: 'date', value: r.expires_on ?? '' }), input('notes', 'Notes', { value: r.notes ?? '', max: 2000 })];
  const blocks: DBlock[] = [];
  if (ending.length) blocks.push(text(`${ending.length === 1 ? 'One document ends' : `${ending.length} documents end`} within 30 days: ${ending.map((r) => r.title).join(', ')}.`, false, 'bad'));
  blocks.push({ t: 'card', title: 'Add a document', blocks: [{ t: 'form', act: act('company_document_save', 'Add document', { done: 'Added. Now add its file.', inputs: [input('title', 'Title', { required: true, max: 120 }), input('kind', 'Kind', { kind: 'select', value: 'articles', options: kinds }), input('expires_on', 'Ends on (optional)', { kind: 'date' }), input('notes', 'Notes (optional)', { max: 2000 })] }) }] });
  if (d.rows.length === 0) blocks.push(text('No company documents yet.'));
  for (const r of d.rows) {
    const left = r.expires_on && r.days_left !== null && r.days_left <= 30 ? (r.days_left < 0 ? ` (ended ${count(-r.days_left, 'day')} ago)` : r.days_left === 0 ? ' (today)' : ` (${count(r.days_left, 'day')} left)`) : '';
    blocks.push({ t: 'card', title: `${r.title} (${label(r.kind)})${r.archived ? ', archived' : ''}`, blocks: [
      text(`${r.version === 0 ? 'No file yet.' : `Version ${r.version}, added ${r.current ? stop(when(r.current.created_at)) : '.'}`}${r.expires_on ? ` Ends ${r.expires_on}${left}.` : ''}${r.notes ? ` ${r.notes}` : ''}`),
      ...(r.archived ? [] : [{ t: 'buttons' as const, acts: [act('company_document_add', 'Add as new version', { fields: { document: r.id }, done: 'Saved as the new version.', inputs: [input('file', 'A PDF, PNG or JPEG file', { kind: 'file', required: true }), input('note', 'What changed (optional)', { max: 500 })] })] }]),
      ...(r.history.length > 1 ? [{ t: 'kv' as const, rows: r.history.slice(1).map((h) => [`Version ${h.version}`, `${when(h.created_at)}${h.note ? `: ${h.note}` : ''}`]) }] : []),
      { t: 'links', items: [...(r.current ? [{ label: 'Download', file: 'company_document_file', query: { id: r.current.id } }] : []), ...r.history.slice(1).map((h) => ({ label: `Download version ${h.version}`, file: 'company_document_file', query: { id: h.id } }))] },
      { t: 'buttons', acts: [
        act('company_document_save', 'Save details', { fields: { id: r.id, archived: String(r.archived) }, quiet: true, done: 'Saved.', inputs: fields(r) }),
        act('company_document_save', r.archived ? 'Bring back' : 'Archive', { fields: { id: r.id, title: r.title, kind: r.kind, expires_on: r.expires_on ?? '', notes: r.notes ?? '', archived: String(!r.archived) }, quiet: true, done: r.archived ? 'Brought back.' : 'Archived.' })] }] });
  }
  return { path, title: 'Company documents', kicker: 'Admin', purpose: 'Add a new version of a document: the old ones stay in its history.', live: ['company_documents'], up: '/admin', blocks };
};

// ---- the investor deck (and the return calculator)
export const deckPage: Builder = async ({ path }) => {
  const dk = deck as Deck;
  const ups = deckUpdates;
  const s = await setting<InvestorSettings>('investors').catch(() => null);
  const slide = (x: Deck['slides'][number]): DBlock[] => {
    switch (x.kind) {
      case 'title': return x.subtitle ? [text(x.subtitle)] : [];
      case 'points': return x.points.map((p) => text(p));
      case 'text': return [text(x.body)];
      case 'figures': return [{ t: 'kv', rows: x.figures.map((f) => [f.label, `${f.value}. Source: ${f.source}`]) }];
      case 'updates': return ups.length ? ups.slice(0, x.count ?? 3).map((u) => text(`${u.title}${u.date ? ` (${u.date})` : ''}: ${u.summary}`)) : [text('No release notes yet.', true)];
    }
  };
  const blocks: DBlock[] = [
    ...(dk.asOf ? [text(`As of ${dk.asOf}`, true)] : []),
    ...dk.slides.map((x, i): DBlock => ({ t: 'card', title: `${i + 1} of ${dk.slides.length}: ${x.title}`, blocks: [...slide(x), ...(x.note ? [text(`Notes: ${x.note}`, true)] : [])] })),
    { t: 'card', title: 'Investor updates', blocks: [text('Written from the release notes in docs/releases, newest first.', true),
      ...(ups.length === 0 ? [text('No release notes yet.', true)] : ups.map((u): DBlock => ({ t: 'card', title: `${u.title}${u.date ? ` ${u.date}` : ''}`, blocks: [...(u.summary ? [text(u.summary)] : []), ...u.points.map((p) => text(p))] })))] }
  ];
  if (s) blocks.push({ t: 'card', title: 'Return calculator', blocks: [
    text(`At ${s.yearly_bps / 100}% a year. No Return for the ${s.lockup_months}-month lockup; then each month earns one twelfth of the yearly percentage on the amount at the start of the month, paid on day ${s.payment_day} of the next month or added to the amount.`, true),
    { t: 'form', act: act('deck_calc', 'Work it out', { inputs: [input('amount', 'Amount ($)', { kind: 'number', required: true, value: String(Math.round(s.min_cents / 100)) }),
      input('returns', 'Returns', { kind: 'select', value: 'pay', options: [{ value: 'pay', label: 'Paid monthly' }, { value: 'reinvest', label: 'Reinvested' }, { value: 'switch', label: 'Reinvested for a year, then paid' }] }),
      input('years', 'Years', { kind: 'select', value: '3', options: Array.from({ length: 10 }, (_, k) => ({ value: String(k + 1), label: String(k + 1) })) }),
      input('date', 'Investment Date', { kind: 'date', required: true, value: firstOfNextMonth(isoDay()) })] }) }] });
  return { path, title: dk.title, kicker: 'Admin', up: '/admin', blocks };
};

// ---- academy setup
export const academySetup: Builder = async ({ staff, path }) => {
  const d = (await learn.admin(staff.id)) as AcademyAdminData;
  const q = (v?: { prompt: string; options: string[]; answer: number; explain: string }) => [
    input('prompt', 'Question', { required: true, value: v?.prompt, max: 400 }), input('options', 'Options (one per line, 2 to 6)', { kind: 'long', required: true, value: v?.options.join('\n') }),
    input('answer', 'Right option (its number in the list)', { kind: 'number', required: true, value: String(v ? v.answer + 1 : 1) }), input('explain', 'Why (shown after a try)', { value: v?.explain ?? '', max: 600 })];
  return { path, title: 'Academy setup', kicker: 'Admin', purpose: 'Change a lesson or a quiz here. Your edit stays when new content arrives.', up: '/admin', blocks: [
    { t: 'card', title: 'Pass mark and gate', blocks: [{ t: 'form', act: act('academy_setup', 'Save settings', { fields: { op: 'settings' }, done: 'Saved.', inputs: [
      input('pass_pct', 'Pass mark (%)', { kind: 'number', required: true, value: String(Math.round(d.settings.pass_bps / 100)) }),
      input('gate', 'Gate: staff open only the academy and the guide until they pass their path', { kind: 'check', value: String(d.settings.gate) })] }) }] },
    { t: 'card', title: 'Progress', blocks: [{ t: 'list', empty: 'No staff yet.', rows: d.progress.map((p) => row(p.staff_id, p.name, { detail: `${startCase(p.role)}. Passed ${p.passed} of ${p.total}, ${count(p.attempts, 'attempt')}${p.last_at ? `, last try ${longDay(p.last_at)}` : ''}` })) }] },
    { t: 'card', title: 'Paths', blocks: [{ t: 'list', empty: 'No path yet. Paths come with each release.', rows: d.paths.map((p) => row(p.code, p.title, { detail: `For ${p.roles.join(', ')}: ${p.sections.length ? p.sections.join(', ') : 'no sections yet'}` })) }] },
    ...d.sections.map((s): DBlock => ({ t: 'card', title: `${s.title}${s.edited ? ' (Edited here)' : ''}`, blocks: [
      { t: 'buttons', acts: [act('academy_setup', 'Save section', { fields: { op: 'section', slug: s.slug }, quiet: true, done: 'Saved.', inputs: [input('title', 'Title', { required: true, value: s.title, max: 100 }), input('blurb', 'Blurb', { value: s.blurb, max: 400 })] })] },
      { t: 'list', title: 'Lessons', empty: 'No lessons.', rows: s.lessons.map((l) => row(l.id, `Lesson ${l.sort + 1}: ${l.title}`, { acts: [act('academy_setup', 'Edit lesson', { fields: { op: 'lesson', id: l.id }, quiet: true, done: 'Saved.', inputs: [
        input('title', 'Title', { required: true, value: l.title, max: 100 }), input('scenes', 'Scenes (one per block; first line the caption, "- " lines are points, "Say:" is read aloud)', { kind: 'long', required: true, value: scenesText(l.scenes) })] })] })) },
      { t: 'list', title: 'Questions', empty: 'No questions.', rows: s.questions.map((x) => row(x.id, `Question ${x.sort + 1}: ${x.prompt}`, { acts: [
        act('academy_setup', 'Edit question', { fields: { op: 'question', id: x.id }, quiet: true, done: 'Saved.', inputs: q(x) }),
        act('academy_setup', 'Delete question', { fields: { op: 'question_delete', id: x.id }, quiet: true, confirm: 'Delete this question?', done: 'Saved.' })] })) },
      { t: 'buttons', acts: [act('academy_setup', 'Add a question', { fields: { op: 'question_add', slug: s.slug }, quiet: true, done: 'Saved.', inputs: q() })] }] }))
  ] };
};

// ---- investor documents and the people let into the investor portal (kit investor)
export const investorsAdmin: Builder = async ({ staff, path }) => {
  const d = await adminRead(investorDeps(), staff.id);
  const kinds = shownKinds(d.library, true);
  const blocks: DBlock[] = [
    { t: 'card', title: 'Documents', blocks: [text('A replacement is a new version: every earlier one stays here. Every active investor is emailed once per version.', true),
      ...kinds.flatMap((k): DBlock[] => [{ t: 'list', title: k.label, empty: 'Nothing in this section yet.', rows: k.items.map((i) => row(i.id, `${i.title}${i.archived ? ' (Hidden)' : ''}`, {
        detail: [versionLine(i), ...(i.history ?? []).map((h) => `Version ${h.version}, ${longDate(h.created_at)}${h.uploaded_by ? `, ${h.uploaded_by}` : ''}${h.note ? `: ${h.note}` : ''}`)].join('. '),
        acts: [act('investor_admin', i.archived ? 'Show to investors' : 'Hide from investors', { fields: { what: 'archive', item: i.id, archived: i.archived ? 'false' : 'true' }, quiet: true, done: i.archived ? 'Shown to investors again.' : 'Hidden from investors.' }),
          act('investor_admin', `Add version ${i.version + 1}`, { fields: { what: 'document', item: i.id }, quiet: true, inputs: [input('file', 'A PDF of the deck', { kind: 'file', hint: 'pdf' }), input('link_url', 'Or a link to the deck (https)', { max: 500 }), input('note', 'What changed (optional)', { max: 500 })] })] })) },
        { t: 'links', items: k.items.flatMap((i) => (i.history ?? []).map((h) => (h.file_kind === 'link' && h.link_url ? { label: `${i.title}, version ${h.version} (link)`, url: h.link_url } : { label: `${i.title}, version ${h.version}`, file: 'investor_version', query: { id: h.id } }))) }]),
      { t: 'form', title: 'Add a document', act: act('investor_admin', 'Add the document', { fields: { what: 'document' }, inputs: [
        input('kind', 'Section', { kind: 'select', required: true, value: kinds[0]?.key ?? '_new', options: [...kinds.map((k) => ({ value: k.key, label: k.label })), { value: '_new', label: 'A new section' }] }),
        input('kind_label', 'New section name (only for a new section)', { max: 60 }), input('title', 'Title', { required: true, max: 120 }), input('file', 'A PDF of the deck', { kind: 'file', hint: 'pdf' }), input('link_url', 'Or a link to the deck (https)', { max: 500 })] }) }] },
    { t: 'card', title: 'People', blocks: [text('An investor signs in with a one-time link emailed to them. Pausing or ending an investor signs them out at once.', true),
      { t: 'list', empty: 'No investors yet.', rows: d.investors.map((v) => row(v.id, v.name, { detail: `${v.email}${v.last_seen_at ? `, last seen ${longDate(v.last_seen_at)}` : ', not signed in yet'}`, badge: { text: v.status, tone: tone(v.status === 'paused' ? 'held' : v.status === 'ended' ? 'cancelled' : 'active') },
        acts: [...(v.status === 'active' ? [act('investor_admin', 'Send sign-in link', { fields: { what: 'link', id: v.id, name: v.name }, quiet: true, done: 'Sign-in link sent.' })] : []),
          act('investor_admin', v.status === 'active' ? 'Pause' : 'Let in again', { fields: { what: 'person', id: v.id, status: v.status === 'active' ? 'paused' : 'active' }, quiet: true, done: 'Saved.' })] })) },
      { t: 'form', title: 'Add an investor', act: act('investor_admin', 'Add and send the portal link', { fields: { what: 'person' }, done: 'The investor was added and sent a sign-in link.', inputs: [input('name', 'Name', { required: true, max: 120 }), input('email', 'Email', { kind: 'email', required: true, max: 254 }), input('note', 'Note (optional, staff only)', { max: 500 })] }) }] }
  ];
  return { path, title: 'Investors', kicker: 'Admin', up: '/admin', blocks };
};

// ---- server
interface Ops {
  heartbeats: Array<{ name: string; at: string; ok: boolean; detail: Record<string, unknown> }>; problems: Array<{ code: string; message: string; since: string }>;
  site: { problem: string | null; since: string | null } | null; schema: number;
  usage: Array<{ day: string; db_bytes: number; orders: number; paid_cents: number; leads: number; emails_sent: number; texts_sent: number; visitors: number }>;
  pages: { limit_ms: number; openings: number; rows: Array<{ route: string; openings: number; usual_ms: number; slow_ms: number; slow: boolean }> };
  jobs: Array<{ name: string; at: string; ok: boolean; ms: number; error: string | null }>;
}
const HEARTBEAT: Record<string, string> = { backup: 'Nightly backup', backup_offsite: 'Copy of the backup off the server', restore_test: 'Weekly restore test', disk: 'Disk space', deploy: 'Last deploy', watchdog: 'Watchdog' };
/** What a report says about itself, by the key the server sends. */
const REPORT: Record<string, (v: string) => string> = { age_hours: (v) => `${count(Number(v), 'hour')} old`, age_days: (v) => `${count(Number(v), 'day')} old`, bytes: (v) => mb(Number(v)), used_pct: (v) => `${v}% used`, health_fails: (v) => `${count(Number(v), 'failed check')} in a row`, error: (v) => v };
const mb = (b: number) => `${(b / 1048576).toFixed(1)} MB`;
export const ops: Builder = async ({ staff, path }) => {
  const d = await read<Ops>(staff, 'admin_read', 'ops');
  if (!d) return denied(path, 'Server', 'This page is for administrators.');
  const problems = [...d.problems.map((p) => ({ message: p.message, since: p.since })), ...(d.site?.problem ? [{ message: d.site.problem, since: d.site.since ?? '' }] : [])];
  return { path, title: 'Server', kicker: 'Admin', purpose: 'A missing or failed report emails the team.', live: ['alerts'], up: '/admin', blocks: [
    { t: 'card', title: 'Problems now', blocks: problems.length === 0 ? [text('Nothing is wrong right now.', true)] : problems.map((p) => text(`${p.message} Since ${whenEnd(p.since)}`, false, 'warn')) },
    { t: 'card', title: `Reports from the server: database schema ${String(d.schema).padStart(4, '0')}`, blocks: d.heartbeats.length === 0 ? [text('No report yet. The server sends them once it is set up (docs/hosting).', true)] : [{ t: 'list', empty: '', rows: d.heartbeats.map((h) => row(h.name, HEARTBEAT[h.name] ?? h.name,
      { detail: `${whenEnd(h.at)} ${sentences(...Object.entries(h.detail).map(([k, v]) => (REPORT[k] ?? ((x) => `${startCase(words(k))}: ${x}`))(String(v))))}`, badge: { text: h.ok ? 'ok' : 'failed', tone: h.ok ? 'ok' : 'bad' } })) }] },
    { t: 'card', title: 'How fast pages open', tone: d.pages.rows.some((x) => x.slow) ? 'next' : undefined, blocks: [text(`The website's pages in the last 7 days, slowest first. A page is slow when a quarter of its openings take longer than ${d.pages.limit_ms / 1000} s, with at least ${d.pages.openings} openings in a day.`, true),
      { t: 'list', empty: 'No page was opened yet.', rows: d.pages.rows.map((x) => row(x.route, x.route, { detail: `Opened ${count(x.openings, 'time')}, usually ${(x.usual_ms / 1000).toFixed(2)} s`, trailing: `${(x.slow_ms / 1000).toFixed(2)} s`, badge: { text: x.slow ? 'Slow' : 'Fast', tone: x.slow ? 'bad' : 'ok' } })) }] },
    { t: 'card', title: 'Usage by day', blocks: d.usage.length === 0 ? [text('The first day is recorded tonight.', true)] : [{ t: 'table', head: ['Day', 'Orders', 'Paid', 'Leads', 'Visitors', 'Emails', 'Texts', 'Database'],
      rows: d.usage.map((u) => [u.day, String(u.orders), cad(u.paid_cents), String(u.leads), String(u.visitors), String(u.emails_sent), String(u.texts_sent), mb(u.db_bytes)]) }] },
    { t: 'card', title: 'Timed jobs: failures and the daily run', blocks: d.jobs.length === 0 ? [text('No failure recorded in the last 30 days.', true)] : [{ t: 'kv', rows: d.jobs.map((j, i) => [`${when(j.at)} ${j.name} (${i + 1})`, j.ok ? `ok, ${j.ms} ms` : `failed: ${j.error ?? 'error'}`]) }] }
  ] };
};

// ---- payouts to banks (Airwallex)
interface Approvals {
  banks: Array<{ id: string; holder: string; institution_no: string; transit_no: string; last4: string; shop: string | null }>;
  waiting: Array<{ id: string; shop: string | null; reference: string; amount_cents: number; eligible_at: string; bank_verified: boolean; hand: boolean }>;
  failed: StuckPayout[]; on: boolean;
}
const paidAct = (p: { id: string; amount_cents: number; reference: string }) => act('payout_desk_do', 'Paid by e-Transfer', { fields: { what: 'paid', id: p.id }, money: true, quiet: true, confirm: paidAsk(p), done: 'Saved as paid by hand.' });
export const adminPayouts: Builder = async ({ staff, path }) => {
  const d = await read<Approvals>(staff, 'admin_read', 'payout_approvals');
  if (!d) return denied(path, 'Payouts to banks', 'This page is for Admin.');
  return { path, title: 'Payouts to banks', purpose: "Verify a shop's bank account, then approve each payout.", up: '/admin', blocks: [
    { t: 'card', title: 'Sending', blocks: [text(d.on ? 'On: approved payouts are sent through Airwallex.' : 'Off: nothing is sent through Airwallex; every payout is paid by hand.'),
      { t: 'buttons', acts: [act('payout_desk_do', d.on ? 'Turn off' : 'Turn on', { fields: { what: 'switch', on: d.on ? 'false' : 'true' }, quiet: true, money: true, done: 'Saved.' })] }] },
    { t: 'card', title: `Bank accounts to verify (${d.banks.length})`, blocks: [{ t: 'list', empty: 'None waiting.', rows: d.banks.map((b) => row(b.id, b.shop ?? 'Shop', { detail: `${b.holder}, institution ${b.institution_no}, transit ${b.transit_no}, account ending ${b.last4}`,
      acts: [act('payout_desk_do', 'Verified with the shop', { fields: { what: 'verify', id: b.id }, money: true, done: 'Verified.' })] })) }] },
    { t: 'card', title: `Payouts to approve (${d.waiting.length})`, blocks: [{ t: 'list', empty: 'None waiting.', rows: d.waiting.map((w) => row(w.id, w.shop ?? 'Payee', { detail: `${cad(w.amount_cents)} for ${w.reference}, due ${when(w.eligible_at)}${w.bank_verified ? '' : '. No verified bank account: paid by hand'}`,
      acts: [...(w.bank_verified ? [act('payout_desk_do', 'Approve', { fields: { what: 'approve', id: w.id }, money: true, done: 'Approved. It is sent on the next run.' })] : []), ...(w.hand ? [paidAct(w)] : [])] })) }] },
    ...(d.failed.length ? [{ t: 'card' as const, title: 'Payouts that did not go', blocks: [text('Release sends it back to be approved again. Cancel ends it: the money stays with Zillions.'),
      { t: 'list' as const, empty: '', rows: d.failed.map((f) => { const k = stuck(f); return row(f.id, f.shop ?? 'Payee', { detail: join(`${cad(f.amount_cents)} for ${f.reference}`, k.why, k.ids), acts: [
        ...(f.hand ? [paidAct(f)] : []),
        ...(k.release ? [act('payout_desk_do', 'Release', { fields: { what: 'release', id: f.id }, money: true, confirm: k.release.ask, inputs: k.release.tick ? [input('checked', k.release.tick, { kind: 'check', required: true })] : undefined, done: 'Released. Approve it to send it again.' })] : []),
        act('payout_desk_do', 'Cancel the payout', { fields: { what: 'cancel', id: f.id }, money: true, quiet: true, confirm: k.cancel.ask, inputs: [...(k.cancel.tick ? [input('checked', k.cancel.tick, { kind: 'check' as const, required: true })] : []), input('reason', 'Why', { required: true, max: 300 })], done: 'Cancelled. It will not be paid.' })] }); }) }] }] : [])
  ] };
};

// ---- promos
export const promos: Builder = async ({ staff, path, query }) => {
  const view = query.get('view'), greetings = view === 'greetings';
  const chips = [{ label: 'Promos', path: '/admin/promos', on: !greetings && view !== 'new' }, { label: 'Holiday greetings', path: '/admin/promos?view=greetings', on: greetings }, { label: 'New products', path: '/admin/promos?view=new', on: view === 'new' }];
  if (view === 'new') {
    const d = await read<ProductNews>(staff, 'admin_read', 'product_news');
    if (!d) return denied(path, 'Promos', 'New products are for administrators.');
    const first = d.ready.slice(0, NEWS_MAX), warn = !d.address_ok ? GREETING_NO_ADDRESS : !d.stops_ok ? NEWS_STOPS : null;
    return { path, title: 'Promos', kicker: 'Admin', up: '/admin', purpose: NEWS_PURPOSE, chips, blocks: [
      ...(warn ? [text(warn, false, 'bad')] : []), text(newsPeople(d)),
      { t: 'list', title: `New products (${d.ready_all})`, empty: NEWS_NONE, rows: d.ready.map((p) => row(p.id, p.name, { detail: newProductLine(p), path: `/product/${p.slug}`, image: p.photo ? `${env.origin}${p.photo}` : undefined })) },
      ...(first.length ? [{ t: 'buttons' as const, acts: [act('product_news', 'Write the email', { inputs: [...first.map((p) => input(`p_${p.id}`, p.name, { kind: 'check', value: 'true' })), input('intro', 'Your own words above the list (optional)', { kind: 'long', max: 400 }),
        input('do', 'What to do', { kind: 'select', required: true, value: 'look', options: NEWS_WAYS.map(([value, label]) => ({ value, label })) })] })] }] : []),
      { t: 'list', title: 'Sent', empty: 'Nothing sent yet.', rows: d.runs.map((r) => row(r.id, when(r.at), { detail: `${newsRun(r)}.` })) }] };
  }
  if (greetings) {
    const g = await read<GreetingList & { address_ok: boolean }>(staff, 'admin_read', 'greetings');
    if (!g) return denied(path, 'Promos', 'Holiday greetings are for administrators.');
    const s = g.settings;
    return { path, title: 'Promos', kicker: 'Admin', up: '/admin', purpose: GREETING_PURPOSE, chips, blocks: [
      ...(g.address_ok ? [] : [text(GREETING_NO_ADDRESS, false, 'bad')]),
      { t: 'card', title: `The gift (${s.enabled ? 'on' : 'off'})`, blocks: [text(`${s.discount_bps / 100}% off, up to $${s.max_discount_cents / 100}, for ${s.valid_days} days, plus ${s.points} points.`),
        { t: 'buttons', acts: [act('greeting_save', 'Change the gift', { quiet: true, done: 'Saved.', inputs: [input('enabled', 'Send a greeting on each holiday', { kind: 'check', value: String(s.enabled) }), input('discount', 'Percent off', { kind: 'number', required: true, value: String(s.discount_bps / 100) }),
          input('most', 'Most it takes off ($)', { kind: 'number', required: true, value: String(s.max_discount_cents / 100) }), input('days', 'Days the code works', { kind: 'number', required: true, value: String(s.valid_days) }), input('points', 'Points', { kind: 'number', required: true, value: String(s.points) })] })] }] },
      { t: 'card', title: 'Holidays', blocks: [{ t: 'list', empty: 'No holidays.', rows: g.rows.map((r) => row(r.code, r.name, { detail: sentences(r.next_on ? greetingDay(r.next_on) : 'No date', `${r.greeting}${r.solemn ? ', words only' : ''}`, r.last ? `Last: ${r.last.queued} of ${r.last.people} people` : 'Not sent yet'),
        badge: r.enabled ? undefined : { text: 'Off', tone: 'accent' }, acts: [act('greeting_save', 'Edit', { fields: { code: r.code }, quiet: true, done: 'Saved.', inputs: [input('greeting', 'Greeting (the subject)', { required: true, max: 80, value: r.greeting }), input('message', 'Message', { kind: 'long', required: true, max: 400, value: r.message }),
          ...(r.next_on ? [input('next_on', 'Next day (7 days either way)', { kind: 'date' as const, required: true, value: r.next_on })] : []), input('enabled', 'Send this greeting', { kind: 'check', value: String(r.enabled) })] })] })) }] }
    ] };
  }
  const d = await read<PromoRow[]>(staff, 'admin_read', 'promos');
  if (!d) return denied(path, 'Promos', 'Promos are for administrators.');
  return { path, title: 'Promos', kicker: 'Admin', up: '/admin', purpose: PROMO_PURPOSE, chips, blocks: [
    { t: 'card', title: 'Plan a promo', blocks: [{ t: 'form', act: act('promo_save', 'Plan the promo', { done: 'Planned.', inputs: [input('headline', 'What the site says', { required: true, max: 60, hint: 'Boxing Week' }), input('code', 'Code', { required: true, max: 16, hint: 'BOXING15' }),
      input('percent', 'Percent off (5 to 25)', { kind: 'number', required: true }), input('starts_on', 'First day', { kind: 'date', required: true }), input('ends_on', 'Last day', { kind: 'date', required: true }), input('min_order', 'Smallest order ($, optional)', { kind: 'number' })] }) }] },
    { t: 'card', title: 'Planned, running and ended', blocks: [{ t: 'list', empty: 'No promo yet.', rows: d.map((x) => row(x.id, `${x.headline}, ${x.percent}% off`, { detail: promoDetail(x), badge: { text: PROMO_STATE[x.state], tone: x.state === 'on' ? 'ok' : 'accent' },
      acts: x.state === 'ended' ? [] : [act('promo_save', 'End it now', { fields: { what: 'end', id: x.id }, quiet: true, confirm: `End ${x.code} now?`, done: 'Ended.' })] })) }] }
  ] };
};

// ---- rewards
interface Tier { code: string; name: string; min_points: number; occasion_pct: number; perks: string[] }
interface RewardsView {
  tiers: Tier[]; actions: Array<{ code: string; label: string; points: number; on_off: boolean }>;
  members: Array<{ id: string; name: string | null; email: string; balance: number; points_12m: number; tier: string }>;
  recent: Array<{ name: string | null; email: string; kind: string; points: number; label: string; at: string; by: string | null }>;
}
const n = (v: number) => v.toLocaleString('en-CA');
export const rewards: Builder = async ({ staff, path }) => {
  const d = await read<RewardsView>(staff, 'admin_read', 'rewards');
  if (!d) return denied(path, 'Rewards', 'Rewards are for administrators.');
  return { path, title: 'Rewards', kicker: 'Admin', up: '/admin', purpose: 'A point a dollar on delivered orders. A code and a birthday discount never add up.', blocks: [
    text('Points per dollar, code value, windows and expiry are in Settings, rewards.', true),
    { t: 'card', title: 'Tiers', blocks: [{ t: 'list', empty: '', rows: d.tiers.map((t) => row(t.code, t.name, { detail: `${n(t.min_points)} points in 12 months, ${t.occasion_pct}% birthday and holiday. ${t.perks.join(', ')}`,
      acts: [act('rewards_do', `Save ${t.name}`, { fields: { what: 'tier', code: t.code }, quiet: true, done: 'Saved.', inputs: [input('name', 'Name', { value: t.name }), input('min_points', 'Points in 12 months', { kind: 'number', value: String(t.min_points) }),
        input('occasion_pct', 'Birthday and holiday %', { kind: 'number', value: String(t.occasion_pct) }), input('perks', 'Perks (one a line)', { kind: 'long', value: t.perks.join('\n') })] })] })) }] },
    { t: 'card', title: 'Ways to earn', blocks: [{ t: 'list', empty: '', rows: d.actions.map((a) => row(a.code, a.label, { detail: `${a.points} points, ${a.on_off ? 'on' : 'off'}`,
      acts: [act('rewards_do', 'Save', { fields: { what: 'action', code: a.code }, quiet: true, done: 'Saved.', inputs: [input('points', 'Points', { kind: 'number', value: String(a.points) }), input('on', 'On', { kind: 'check', value: String(a.on_off) })] })] })) }] },
    { t: 'card', title: 'Add or take points', blocks: [{ t: 'form', act: act('rewards_do', 'Save the points', { fields: { what: 'adjust' }, done: 'Saved.', inputs: [input('email', 'Customer email', { kind: 'email', required: true }), input('points', 'Points (minus to take)', { kind: 'number', required: true }), input('reason', 'Reason (the customer sees it)', { required: true, max: 160 })] }) }] },
    { t: 'card', title: 'Members', blocks: [{ t: 'list', search: false, empty: 'No points earned yet.', rows: d.members.map((m) => row(m.id, `${m.name ?? m.email} (${m.email})`, { detail: `${m.tier}, ${n(m.balance)} to use, ${n(m.points_12m)} in 12 months` })) }] },
    { t: 'card', title: 'Latest movements', blocks: [{ t: 'list', empty: 'Nothing yet.', rows: d.recent.map((r, i) => row(String(i), r.name ?? r.email, { detail: `${when(r.at)} ${r.label}${r.by ? ` (by ${r.by})` : ''}`, trailing: `${r.points > 0 ? '+' : ''}${r.points}` })) }] }
  ] };
};

// ---- self-healing
export const selfHealing: Builder = async ({ staff, path }) => {
  const s = await call<HealStatus>('heal_status', staff.id, {});
  const { needs, fixing, fixed } = healSections(s);
  const c = s.counts;
  const at = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-CA', { timeZone: 'America/Toronto', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : '');
  return { path, title: 'Self-healing', kicker: 'Admin', up: '/admin', purpose: 'What the site cannot fix by itself stands first. Money is never fixed automatically.', blocks: [
    text(`${c.escalated} need you, ${c.open} being fixed, ${c.healed_7d} fixed this week (${c.healed_by_playbook_7d} by a fix), ${c.attempts_7d} fixes run this week.`, true),
    { t: 'card', title: 'Needs you', blocks: needs.length === 0 ? [text('Nothing. Every problem this week cleared by itself or with a fix.', true)] : [{ t: 'list', empty: '', rows: needs.map((i) => row(i.id, `#${i.number} ${i.title}${i.money ? ' (money)' : ''}`, {
      detail: [i.escalation_reason, i.detail, i.tried.length ? i.tried.map((t) => `${at(t.at)}: ${t.playbook ?? t.action} (${t.verified ? 'cleared' : t.verified === false ? 'did not clear' : t.result})`).join('; ') : 'Nothing tried yet.'].filter(Boolean).join(' '),
      acts: [act('heal_do', 'Resolve', { fields: { what: 'resolve', incident: i.id }, quiet: true, done: 'Resolved.', inputs: [input('note', 'What fixed it', { required: true, max: 1000 })] }),
        ...(i.money ? [] : [act('heal_do', 'Save as fix', { fields: { what: 'fix', incident: i.id }, quiet: true, done: 'Saved to the fix library and resolved.', inputs: [input('action', 'Fix to run next time', { kind: 'select', required: true, options: s.actions.map((a) => ({ value: a.key, label: a.label })) })] })])] })) }] },
    { t: 'card', title: 'Being fixed', blocks: fixing.length === 0 ? [text('Nothing right now.', true)] : fixing.map((i) => text(`#${i.number} ${i.title} (${i.attempts} tried, last seen ${at(i.last_seen)})`)) },
    { t: 'card', title: 'Fixed in the last 7 days', blocks: fixed.length === 0 ? [text('Nothing needed fixing.', true)] : fixed.map((i) => text(`#${i.number} ${i.title} (${i.healed_by === 'playbook' ? 'by a fix' : i.healed_by === 'staff' ? `by an Admin: ${i.resolution_note ?? ''}` : 'cleared by itself'}, ${at(i.healed_at)})`)) },
    { t: 'card', title: 'Fix library', blocks: [{ t: 'list', empty: '', rows: s.playbooks.map((p) => row(p.id, p.title, { detail: `${p.action_label}; ${p.successes} fixed, ${p.failures} failed${p.disabled_reason ? `; ${p.disabled_reason}` : ''}`,
      acts: [act('heal_do', p.enabled ? 'Switch off' : 'Switch on', { fields: { what: 'toggle', id: p.id, enabled: p.enabled ? 'false' : 'true' }, quiet: true, done: p.enabled ? 'Switched off.' : 'Switched on.' })] })) }] },
    ...(s.crawlers ? [{ t: 'card' as const, title: 'Search engine crawlers (24 hours)', blocks: [text(crawlerVerdict(s.crawlers), true),
      ...s.crawlers.day.map((x) => text(`${x.engine === 'google' ? 'Googlebot' : 'Bingbot'}: ${count(x.hits, 'visit')}, ${x.avg_ms} ms on average, ${x.e5xx} server errors, ${x.slow} slow`)),
      ...s.crawlers.failing.map((f) => text(`${f.path}: ${f.count} answers ${f.status}, last ${at(f.last)}`)),
      ...(s.crawlers.days.length ? [text(`Googlebot by day: ${s.crawlers.days.map((x) => `${x.day} ${x.hits} visits, ${x.e5xx} errors`).join('; ')}`, true)] : []),
      text('Counted at the server for crawlers verified by their address. Answers Cloudflare served from its cache do not reach the server.', true)] }] : []),
    { t: 'card', title: 'The server', blocks: [s.server.reported_at ? text(`Last report ${at(s.server.reported_at)}: build ${s.server.web_tag ?? 'unknown'}, ${s.server.web_health ?? 'health unknown'}, disk ${s.server.disk_pct ?? '?'}% used, certificate ${s.server.cert_days ?? '?'} days left.`) : text('The heal agent on the server has not reported yet. Server fixes wait until it does.', true), text(s.note, true)] }
  ] };
};

// ---- reply channels (REQ-108)
export const replyChannels: Builder = async ({ path }) => {
  const rows = await call<ReplyChannelRow[]>('reply_channel_matrix');
  const now = new Date();
  return { path, title: 'Reply channels', kicker: 'Admin', up: '/admin', purpose: 'Every message gets a reply within its window. A late one opens a To do.', blocks: [
    { t: 'list', empty: 'No channel is set up.', rows: rows.map((r) => {
      const h = replyHealth(r);
      return row(r.channel, r.label, { badge: { text: HEALTH_WORDS[h], tone: h === 'ok' ? 'ok' : h === 'off' ? 'accent' : 'warn' },
        detail: [r.missing && !r.connected ? r.missing : '', `Last message in ${ago(r.last_in, now)}, last reply ${ago(r.last_reply, now)}.`, `This week: ${r.code_7d} by code, ${r.assistant_7d} by the assistant, ${r.person_7d} by a person.`, `Waiting over ${r.window_minutes} min: ${r.unanswered}.`].filter(Boolean).join(' ') });
    }) }
  ] };
};

// ---- search (Google Search Console)
interface Seo {
  link: { status: string; account_email: string | null; property: string | null; last_sync_at: string | null; last_error: string | null; window_start: string | null; window_end: string | null;
    clicks: number; impressions: number; ctr: number | null; position: number | null; sitemap_at: string | null; sitemap_error: string | null };
  pages: Array<{ path: string; clicks: number; impressions: number; ctr: number | null; position: number | null }>; queries: Array<{ query: string; clicks: number; impressions: number }>;
  index: Record<string, number>; rewrite: Array<{ path: string; reason: string; impressions: number; position: number | null }>;
}
const WHY: Record<string, string> = { connected: 'Google Search Console is connected. The first figures arrive within a day.', refused: 'Google did not give access to Search Console. Connect again and leave the Search Console box ticked.', keys: 'The Google app keys are not set on the server yet (docs/handoff/OWNER_STEPS.md).' };
const n1 = (v: number | null) => (v === null ? '' : v.toFixed(1));
export const seo: Builder = async ({ staff, path, query }) => {
  const d = await read<Seo>(staff, 'admin_read', 'seo');
  if (!d) return denied(path, 'Search', 'This page is for administrators.');
  const l = d.link, why = WHY[query.get('why') ?? ''];
  const canConnect = env.gscFake || (!!env.google.clientId && !!env.google.clientSecret);
  const blocks: DBlock[] = [];
  if (why) blocks.push(text(why, false, 'accent'));
  if (!canConnect && l.status === 'not_connected') blocks.push(text(WHY.keys!, false, 'warn'));
  blocks.push({ t: 'buttons', acts: l.status === 'not_connected' ? (canConnect ? [act('gsc_connect', 'Connect Google Search Console')] : []) : [act('gsc_disconnect', 'Disconnect', { quiet: true, confirm: 'Disconnect Google Search Console?', done: 'Disconnected.' })] });
  blocks.push({ t: 'card', title: `Connection: ${words(l.status)}`, tone: l.status === 'error' ? 'next' : undefined, blocks: [{ t: 'kv', rows: [['Google account', l.account_email ?? ''], ['Property', l.property ?? ''], ['Last read', l.last_sync_at ? when(l.last_sync_at) : ''],
    ['Days covered', l.window_start ? `${l.window_start} to ${l.window_end}` : ''], ['Sitemap sent', l.sitemap_at ? when(l.sitemap_at) : ''], ['Sitemap problem', l.sitemap_error ?? ''], ['Last problem', l.last_error ?? '']] }] });
  if (l.last_sync_at) blocks.push({ t: 'tiles', items: [{ k: 'Clicks', v: String(l.clicks) }, { k: 'Times shown', v: String(l.impressions) }, { k: 'Click rate', v: l.ctr === null ? '' : `${(l.ctr * 100).toFixed(1)}%` }, { k: 'Average position', v: n1(l.position) }] });
  blocks.push({ t: 'card', title: 'Pages', blocks: d.pages.length === 0 ? [text('No figures yet.', true)] : [{ t: 'table', head: ['Page', 'Clicks', 'Shown', 'Position'], rows: d.pages.map((p) => [p.path, String(p.clicks), String(p.impressions), n1(p.position)]) }] });
  blocks.push({ t: 'card', title: 'Searches', blocks: d.queries.length === 0 ? [text('No figures yet.', true)] : [{ t: 'table', head: ['Search', 'Clicks', 'Shown'], rows: d.queries.map((q) => [q.query, String(q.clicks), String(q.impressions)]) }] });
  blocks.push({ t: 'card', title: 'Pages worth rewriting', blocks: [text('Position 8 to 20, or shown 50 times with under 1% clicks', true), ...(d.rewrite.length === 0 ? [text('None right now.', true)] : [{ t: 'kv' as const, rows: d.rewrite.map((r) => [r.path, `${rewriteReasonText(r.reason)}, shown ${r.impressions} times, position ${n1(r.position)}`]) }])] });
  blocks.push({ t: 'card', title: 'Index state of inspected pages', blocks: Object.keys(d.index).length === 0 ? [text('No page inspected yet.', true)] : [{ t: 'kv', rows: Object.entries(d.index).map(([k, v]) => [k, String(v)]) }] });
  return { path, title: 'Search', kicker: 'Admin', purpose: 'What Google shows and what people click, read once a day.', up: '/admin', blocks };
};

// ---- settings
interface SettingsView { settings: Array<{ key: string; label: string; value: unknown; updated_at: string }>; tax: unknown }
export const settings: Builder = async ({ staff, path }) => {
  const s = await read<SettingsView>(staff, 'admin_read', 'settings');
  if (!s) return denied(path, 'Settings', 'Settings are for administrators.');
  const rules = await call<EmailRuleRow[]>('admin_email_rules_read', staff.id);
  const WORD = { now: 'At once', digest: 'Daily email', off: 'Off' } as const;
  return { path, title: 'Settings', kicker: 'Admin', up: '/admin', purpose: 'Open a group, change it, save. The site uses it within a minute.', blocks: [
    { t: 'card', title: 'Emails to you', blocks: [text('Staff emails to an Admin come in one daily email at 07:00, except those you choose to get at once (at most 3 an hour; more wait for the daily email). Security codes, legal notices, pay and receipts always come at once. Everything still shows in the bell.', true),
      { t: 'list', search: true, empty: 'No staff emails yet.', rows: rules.map((r) => row(r.template, r.label ?? r.template.replace(/^staff_/, '').replace(/_/g, ' '), r.locked ? { detail: 'Always at once' } : { detail: r.mine ? WORD[r.mine] : `Default (${WORD[r.default]})`,
        acts: [act('email_rule_set', 'Change', { fields: { template: r.template }, quiet: true, done: 'Saved.', inputs: [input('mode', 'How it comes', { kind: 'select', value: r.mine ?? '', options: [{ value: '', label: `Default (${WORD[r.default]})` }, { value: 'now', label: WORD.now }, { value: 'digest', label: WORD.digest }, { value: 'off', label: WORD.off }] })] })] })) }] },
    { t: 'list', title: 'Site settings', search: true, empty: 'No settings.', rows: s.settings.map((x) => { const { title, about } = settingTitle(x.label), fields = settingFields(x.key, x.value); return row(x.key, title, { detail: about || undefined, search: `${x.key} ${fields.map((f) => f.label).join(' ')}`,
      acts: [act('setting_set', 'Change', { fields: { key: x.key, base: JSON.stringify(x.value) }, quiet: true, done: 'Saved. The site uses it within a minute.', inputs: fields.map((f): DField => f.kind === 'bool' ? { name: f.name, label: f.label, kind: 'check', value: f.value }
        : input(f.name, `${f.label}${f.unit ? ` (${f.unit})` : f.kind === 'list' ? ' (commas between them)' : ''}`, { kind: f.kind === 'json' || f.value.length > 60 ? 'long' : ['cents', 'bps', 'number'].includes(f.kind) ? 'number' : 'text', value: f.value })) })] }); }) }
  ] };
};

// ---- staff access
interface Person { id: string; name: string; role: string; owner: boolean; contractor: boolean; last_seen_at: string | null; suspended_at: string | null; suspend_reason: string | null; agreement_signed: boolean; academy_blocked: boolean; chats_done: boolean; asked: string | null }
export const staffAccess: Builder = async ({ staff, path }) => {
  const v = await read<{ idle_days: number; rows: Person[] }>(staff, 'admin_read', 'staff_access');
  if (!v) return denied(path, 'Staff access', 'This page is for Admin.');
  return { path, title: 'Staff access', up: '/admin', purpose: `Access pauses after ${v.idle_days} days without the portal. Restore it here.`, blocks: [{ t: 'list', search: true, empty: 'No staff yet.', rows: v.rows.map((s) => row(s.id, s.name, {
    detail: [`${s.owner ? 'Owner' : s.role}${s.contractor ? ', contractor' : ''}`, s.last_seen_at ? `Last seen ${when(s.last_seen_at)}` : 'Never signed in', `Agreement: ${s.agreement_signed ? 'signed' : 'not signed'}`, `Academy: ${s.academy_blocked ? 'not finished' : 'done or not required'}`, `Work chats: ${s.chats_done ? 'done' : 'not done'}`,
      ...(s.suspended_at ? [s.suspend_reason ?? '', ...(s.asked ? [`Asked back: ${s.asked}`] : [])] : [])].filter(Boolean).join('. '),
    badge: s.suspended_at ? { text: 'Paused', tone: 'warn' } : { text: 'Active', tone: 'ok' },
    acts: [...(s.suspended_at ? [act('staff_access_do', 'Restore access', { fields: { what: 'restore', id: s.id }, done: 'Restored. They get an email.' })]
      : s.owner ? [] : [act('staff_access_do', 'Pause', { fields: { what: 'suspend', id: s.id }, quiet: true, done: 'Paused.', inputs: [input('reason', 'Reason', { required: true, max: 300 })] })]),
      ...(!s.agreement_signed ? [act('staff_access_do', s.contractor ? 'Mark as employee' : 'Mark as contractor', { fields: { what: 'contractor', id: s.id, ...(s.contractor ? { contractor: '' } : { contractor: 'on' }) }, quiet: true, done: 'Saved.' })] : [])] })) }] };
};

// ---- terms updates
const WHO: Record<string, string> = { customer: 'Customers', shop: 'Print shops', partner: 'Partners', investor: 'Investors', staff: 'Staff' };
export const terms: Builder = async ({ staff, path }) => {
  const rows = await read<Array<{ audience: string; version: number; summary: string; published_at: string; accepted: number }>>(staff, 'admin_read', 'terms');
  if (!rows) return denied(path, 'Terms updates', 'This page is for Admin.');
  return { path, title: 'Terms updates', up: '/admin', purpose: 'Change the terms page first, then publish the update here.', blocks: [
    { t: 'card', title: 'Publish an update', blocks: [{ t: 'form', act: act('terms_publish', 'Publish the update', { done: 'Published. The emails are on their way.', inputs: [
      input('audience', 'Who it is for', { kind: 'select', required: true, value: 'customer', options: Object.entries(WHO).map(([value, label]) => ({ value, label })) }), input('effective_on', 'They start on (optional)', { kind: 'date' }), input('summary', 'What changed, in a sentence or two', { kind: 'long', required: true, max: 600 })] }) }] },
    { t: 'list', title: 'Versions', search: true, empty: 'Nothing published yet.', rows: rows.map((r) => row(`${r.audience}${r.version}`, `${WHO[r.audience] ?? r.audience}, version ${r.version}`, { detail: `${r.summary} Published ${whenEnd(r.published_at)}`, trailing: r.version === 1 ? undefined : `${r.accepted} agreed` })) }
  ] };
};

// ---- Lens (REQ-112): the Admin > Lens overview, natively. Replays, heat maps and the live Watch page draw page copies and stay on the website.
type LensOverview = { totals: { views: number; sessions: number; rage: number; dead: number; avg_depth: number };
  pages: Array<{ path: string; device: LensDevice; views: number; rage: number; dead: number }>; channels: Array<{ channel: string; group: string; sessions: number }> };
export const lens: Builder = async ({ path, staff }) => {
  const d = await call<LensOverview>('lens_read', staff.id, 'aal2', 'lens_overview', { days: 7 });
  return { path, title: 'Lens', kicker: 'Admin', up: '/admin', purpose: 'Where people click, get stuck and stop reading. Replays are on the website.', blocks: [
    { t: 'card', title: 'Last 7 days', blocks: [text(`${count(d.totals.views, 'page view')} in ${count(d.totals.sessions, 'visit')}, read ${d.totals.avg_depth}% on average`), text(`${count(d.totals.rage, 'rage click')}, ${count(d.totals.dead, 'dead click')}`, true)] },
    { t: 'list', empty: 'No page has a stuck click yet.', rows: d.pages.map((p) => row(`${p.path}|${p.device}`, pageName(p), { badge: { text: `${p.rage} rage, ${p.dead} dead`, tone: 'warn' }, detail: `${p.views} views` })) },
    { t: 'card', title: 'Where visits came from', blocks: d.channels.length ? d.channels.map((c) => text(`${CHANNEL_LABEL[c.channel] ?? c.channel}: ${c.sessions}${c.group === 'ai' ? ' (AI answer engine)' : ''}`)) : [text('No visits kept yet.', true)] }
  ] };
};
