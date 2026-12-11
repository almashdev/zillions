import 'server-only';
import { BUG_SEVERITY_LABEL, BUG_STATUS_LABEL } from '@almash/kit/bug-report';
import { learn } from '@/features/learn/server';
import type { DBlock } from '@/features/mobile/desk';
import { call } from '../../db';
import { staffChatDb } from '../../chat';
import type { Builder } from './kit';
import { act, input, row, text, tone, words } from './kit';

// Live chat, bug reports, guides, the academy and the sign-in problem page.
const UUID = /^[0-9a-f-]{36}$/;
const at = (s: string) => new Date(s).toLocaleString('en-CA', { timeZone: 'America/Toronto', dateStyle: 'medium', timeStyle: 'short' });
/** The kit's guide and lesson text is small HTML: the app shows it as plain paragraphs. */
const plain = (h: string) => h.replace(/<\/(p|li|h[1-6]|div|tr)>/gi, '\n').replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&nbsp;/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\n{3,}/g, '\n\n').trim();

// ---- live chat (src/app/staff/chat/page.tsx; the same chat_* database functions as the kit's inbox)
type ChatRow = { id: string; number: string; status: string; name: string | null; email: string | null; last_body: string | null; unread: number; needs_reply: boolean };
type ChatThread = { id: string; number: string; status: string; name: string | null; email: string | null; phone: string | null; page: string | null; reason: string | null; visitor_online: boolean; messages: Array<{ id: number; sender: string; body: string; staff: string | null; staff_only: boolean }> };
const CHAT_WORDS: Record<string, string> = { ai: 'Assistant', waiting: 'Waiting for a person', human: 'With a person', closed: 'Closed' };
export const chat: Builder = async ({ staff, path, query }) => {
  const id = query.get('id') ?? '';
  if (UUID.test(id)) {
    const t = (await staffChatDb.thread(staff.id, { id })) as unknown as ChatThread;
    if (!t.id) return null;
    const mine = (a: string, label: string, quiet = true) => act('chat_do', label, { fields: { action: a, id: t.id }, quiet, done: 'Done.', go: false });
    return { path, title: t.name ?? t.number, kicker: CHAT_WORDS[t.status] ?? t.status, purpose: [t.email, t.phone, t.page].filter(Boolean).join(', ') || 'No contact yet', live: ['chat'], up: '/staff/chat', blocks: [
      ...(t.reason ? [text(`Handed over: ${t.reason}`, false, 'warn')] : []), ...(t.visitor_online ? [text('On the site now.', true, 'ok')] : []),
      { t: 'buttons', acts: [...(t.status !== 'human' && t.status !== 'closed' ? [mine('take', 'Take this chat', false)] : []), ...(t.status === 'human' ? [mine('release', 'Hand back')] : []), ...(t.status !== 'closed' ? [mine('close', 'Close')] : [mine('reopen', 'Reopen')])] },
      { t: 'thread', lines: t.messages.map((m) => ({ who: `${m.staff_only ? 'Staff only: ' : ''}${m.sender === 'visitor' ? (t.name ?? 'Visitor') : (m.staff ?? 'Assistant')}`, text: m.body, at: '', mine: m.sender !== 'visitor' })),
        reply: t.status !== 'closed' ? act('chat_do', 'Send', { fields: { action: 'reply', id: t.id }, done: 'Sent.', inputs: [input('body', 'Reply to the visitor', { kind: 'long', required: true, max: 2000 })] }) : undefined },
      ...(t.status !== 'closed' ? [{ t: 'form' as const, title: 'Staff-only note', act: act('chat_do', 'Add note', { fields: { action: 'note', id: t.id }, done: 'Noted.', inputs: [input('body', 'A note only staff see', { kind: 'long', required: true, max: 2000 })] }) }] : [])] };
  }
  const filter = ['open', 'waiting', 'mine', 'closed'].includes(query.get('filter') ?? '') ? query.get('filter')! : 'open';
  const r = (await staffChatDb.inbox(staff.id, { status: filter })) as unknown as { chats?: ChatRow[] };
  return { path, title: 'Live chat', kicker: 'Support', purpose: 'Visitors chatting with the site. Chats that need a person come first.', live: ['chat'], up: '/staff',
    chips: ['open', 'waiting', 'mine', 'closed'].map((f) => ({ label: f[0]!.toUpperCase() + f.slice(1), path: `/staff/chat?filter=${f}`, on: f === filter })),
    blocks: [{ t: 'list', search: true, empty: 'No chats here.', rows: (r.chats ?? []).map((c) => row(c.id, c.name ?? c.number, { path: `/staff/chat?id=${c.id}`, detail: c.last_body ?? '', trailing: c.unread > 0 ? String(c.unread) : undefined,
      badge: { text: CHAT_WORDS[c.status] ?? c.status, tone: c.needs_reply ? 'warn' : tone(c.status) } })) }] };
};

// ---- bug reports (src/app/staff/bug-reports/page.tsx)
type Log = { at: string; kind: string; msg: string; status?: number };
type Bug = { id: string; number: string; status: keyof typeof BUG_STATUS_LABEL; severity: keyof typeof BUG_SEVERITY_LABEL; page_path: string; happened: string; created_at: string; reporter: { name: string } | null;
  expected?: string | null; steps?: string | null; context?: Record<string, unknown>; client_logs?: Log[]; screenshots?: Array<{ path: string }>; admin_notes?: string | null; fixed_in?: string | null };
export const bugReports: Builder = async ({ staff, path, query }) => {
  const admin = staff.role === 'admin';
  const id = query.get('id');
  if (id) {
    if (!UUID.test(id)) return null;
    const b = await call<Bug>('bug_reports_read', staff.id, { id }).catch(() => null);
    if (!b) return null;
    return { path, title: b.number, kicker: BUG_STATUS_LABEL[b.status], purpose: `${BUG_SEVERITY_LABEL[b.severity]}, from ${b.reporter?.name ?? 'staff'}, ${at(b.created_at)}, on ${b.page_path}`, up: '/staff/bug-reports', blocks: [
      { t: 'card', title: 'What happened', blocks: [text(b.happened), { t: 'kv', rows: [['Expected', b.expected ?? ''], ['Steps', b.steps ?? ''], ['Fixed in', b.fixed_in ?? ''], ['Pictures', b.screenshots?.length ? `${b.screenshots.length} (open the report on the web to see them)` : 'None']] }] },
      { t: 'card', title: 'Last errors in the browser', blocks: [b.client_logs?.length ? { t: 'table', head: ['When', 'Kind', 'Message'], rows: b.client_logs.map((l) => [at(l.at), `${l.kind}${l.status ? ` ${l.status}` : ''}`, l.msg]) } : text('None.', true)] },
      { t: 'card', title: 'Browser', blocks: [text(JSON.stringify(b.context ?? {}, null, 2), true)] },
      ...(admin ? [{ t: 'card' as const, title: 'Triage', blocks: [{ t: 'form' as const, act: act('bug_report_update', 'Save', { fields: { id: b.id }, done: 'Saved.', inputs: [
        input('status', 'Status', { kind: 'select', value: b.status, options: Object.entries(BUG_STATUS_LABEL).map(([value, label]) => ({ value, label })) }), input('note', 'Notes', { kind: 'long', value: b.admin_notes ?? '', max: 8000 }), input('fixed_in', 'Fixed in', { value: b.fixed_in ?? '', max: 40 })] }) }] }] : [])] };
  }
  const r = await call<{ reports: Bug[] }>('bug_reports_read', staff.id, {});
  return { path, title: 'Bug reports', purpose: admin ? 'Everything staff sent with Report a bug, newest first.' : 'The bugs you reported, newest first, and where each one stands.', up: '/staff',
    blocks: [{ t: 'list', search: true, empty: 'No bug reports yet.', rows: r.reports.map((b) => row(b.id, b.number, { path: `/staff/bug-reports?id=${b.id}`, detail: `${BUG_SEVERITY_LABEL[b.severity]}: ${b.happened.slice(0, 140)}. ${at(b.created_at)}${b.reporter ? `, ${b.reporter.name}` : ''}`, badge: { text: BUG_STATUS_LABEL[b.status], tone: tone(b.status) } })) }] };
};

// ---- guides and academy (kit learn; the staff id comes from the signed-in session)
export const guides: Builder = async ({ staff, path, query }) => {
  const list = (await learn.guides(staff.id)) as Array<{ portal: string; title: string; blurb: string; sections: Array<{ slug: string; title: string; blurb: string; html: string }> }>;
  const portal = query.get('portal');
  const one = portal ? list.find((g) => g.portal === portal) : null;
  if (one) return { path, title: one.title, purpose: one.blurb, up: '/staff/guides', blocks: one.sections.map((s): DBlock => ({ t: 'card', title: s.title, blocks: [text(plain(s.html))] })) };
  return { path, title: 'Guide', purpose: 'How each part of the staff portal works.', up: '/staff', blocks: [{ t: 'list', search: true, empty: 'No guides yet.', rows: list.map((g) => row(g.portal, g.title, { path: `/staff/guides?portal=${encodeURIComponent(g.portal)}`, detail: g.blurb })) }] };
};

export const academy: Builder = async ({ staff, path }) => {
  const h = await learn.home(staff.id);
  return { path, title: 'Academy', purpose: `Lessons and short quizzes. A pass is ${Math.round(h.pass_bps / 100)} percent.`, up: '/staff', blocks: h.paths.map((p): DBlock => ({ t: 'card', title: `${p.title}${p.mine ? ' (yours)' : ''}`, blocks: [text(p.blurb, true),
    { t: 'list', empty: '', rows: p.sections.map((s) => row(s.slug, s.title, { path: `/staff/academy/${s.slug}`, detail: `${s.blurb}. ${s.lessons} lessons, ${s.questions} questions.`, trailing: s.best_bps === null ? undefined : `${Math.round(s.best_bps / 100)}%`, badge: { text: words(String(s.status)), tone: tone(String(s.status)) } })) }] })) };
};

export const academySection: Builder = async ({ staff, path, segs }) => {
  let s;
  try { s = await learn.section(staff.id, segs[0]!); } catch { return null; }
  return { path, title: s.title, purpose: s.blurb, up: '/staff/academy', blocks: [
    ...s.lessons.map((l): DBlock => ({ t: 'card', title: `${l.title}${l.seen ? ' (seen)' : ''}`, blocks: [text(JSON.stringify(l.scenes.map((x) => (x as { text?: string; title?: string }).text ?? (x as { title?: string }).title ?? '').filter(Boolean)).replace(/^\["|"\]$/g, '').replace(/","/g, '\n\n'))] })),
    ...(s.last ? [text(`Last try: ${s.last.correct} of ${s.last.total}, ${s.last.passed ? 'passed' : 'not passed'}.`, false, s.last.passed ? 'ok' : 'warn')] : []),
    ...(s.questions.length ? [{ t: 'form' as const, title: 'Quiz', act: act('academy_quiz', 'Submit the answers', { fields: { slug: s.slug, total: String(s.questions.length) }, inputs: s.questions.map((q, n) => input(`q${n}`, q.prompt, { kind: 'select', required: true, options: q.options.map((o, i) => ({ value: String(i), label: o })) })) }) }] : [])] };
};

// ---- the sign-in problem page (src/app/staff/no-access/page.tsx): the app shows the same words at its own sign-in
const WHY: Record<string, string> = { suspended: 'Your access to Zillions is paused. Ask an administrator to restore it.', no_second_factor: 'Sign in at the Almash hub with your second step, then try again.',
  unknown_role: 'Your Almash account has no role at Zillions yet. Ask an administrator to add one.', role: 'Your Almash account has no role at Zillions yet. Ask an administrator to add one.' };
export const noAccess: Builder = async ({ path, query }) => ({ path, title: 'Sign-in did not finish', blocks: [text(WHY[query.get('why') ?? ''] ?? 'The sign-in could not be completed. Start again from the sign-in screen.')] });
