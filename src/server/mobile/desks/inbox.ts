import 'server-only';
import { CHANNEL_WORD, HISTORY_KINDS, INBOX_EMPTY, INBOX_TABS, answerSubject, inboxInAddress, newestShown, waitFor, wayFirst, type HistoryRow, type InboxList, type InboxTab, type InboxThread } from '@almash/kit/inbox';
import { door, type Staff } from '../../session';
import { INBOX_SUBJECT } from '../../inbox';
import type { Builder } from './kit';
import { act, closed, input, join, row, text, when } from './kit';

// /staff/inbox (0226): the same conversations as the site's inbox, by the same door. Who waits comes first; an answer goes out the way it came in.
const TEAM = ['admin', 'sales', 'support'];
/** who may answer may take it and may say it needs no answer (0231); the kit's own type has these from 0.123.1 */
type May = { can_take: boolean; can_done: boolean };
const ask = <T>(staff: Staff, p: Record<string, unknown>) => door<T>(staff, 'staff_read', 'inbox', p);
const KIND: Record<HistoryRow['kind'], string> = { message: 'Message', site: 'Site', update: 'Update', work: 'Work' };
const to = (c: string, more = '') => `/staff/inbox?c=${encodeURIComponent(c)}${more}`;

export const inbox: Builder = async ({ staff, path, query }) => {
  if (!TEAM.includes(staff.role)) return closed(path, 'Inbox');
  const c = inboxInAddress(`?${query}`);
  if (c && query.get('history') !== null) {
    const only = query.get('history') ?? '', h = await ask<{ rows: HistoryRow[]; more: boolean }>(staff, { what: 'history', person: c, only: only || undefined, before: query.get('before') ?? undefined });
    return { path, title: 'History', purpose: 'Messages, orders, updates and visits, newest first.', up: to(c), chips: HISTORY_KINDS.map(([k, w]) => ({ label: w, path: to(c, `&history=${k}`), on: k === only })),
      blocks: [{ t: 'list', empty: 'Nothing yet.', rows: h.rows.map((r, n) => row(`${r.at}${n}`, r.channel ? `${CHANNEL_WORD[r.channel]} ${r.note ? 'note' : r.sent ? `from ${r.who ?? 'us'}` : 'from them'}` : r.title ?? KIND[r.kind], { detail: [when(r.at), join(r.channel ? r.title : null, r.state), r.detail].filter(Boolean).join('\n'), path: r.url })) },
        ...(h.more ? [{ t: 'links' as const, items: [{ label: 'Older', path: to(c, `&history=${only}&before=${encodeURIComponent(h.rows.at(-1)!.at)}`) }] }] : [])] };
  }
  if (c) {
    const t = await ask<InboxThread & May>(staff, { what: 'thread', c }), way = t.ways.find((w) => w.channel === query.get('by')) ?? wayFirst(t), find = (query.get('find') ?? '').trim(), newest = newestShown(t.lines);
    const move = (what: string, label: string, f: Record<string, string> = {}, quiet = true) => act('inbox_do', label, { fields: { action: 'do', do: what, c: t.c, ...f }, quiet, done: 'Done.', go: true });
    const found = t.can_link && !t.person && find.length > 1 ? (await ask<Array<{ key: string; label: string; detail?: string }>>(staff, { what: 'find', q: find })).filter((f) => f.key !== t.c).slice(0, 8) : null;
    return { path, title: t.name ?? 'Visitor', kicker: t.waits ? `Waits ${waitFor(t.since)}` : 'Answered', purpose: join(t.email, t.phone) || 'No contact yet', live: ['messages', 'leads'], up: '/staff/inbox',
      chips: t.ways.length > 1 ? t.ways.map((w) => ({ label: w.channel === 'chat' ? 'Answer in the chat' : 'Answer by email', path: to(t.c, `&by=${w.channel}`), on: w === way })) : undefined, blocks: [
      ...(t.guess ? [{ t: 'card' as const, title: `Is this ${t.guess.label ?? 'the same person'}?`, blocks: [{ t: 'buttons' as const, acts: [move('link', 'Yes, link', { to: t.guess.key }, false), move('unlink', 'Not them')] }] }] : []),
      ...(t.card ? [{ t: 'links' as const, items: [...(t.card.url ? [{ label: 'Open the customer', path: t.card.url }] : []), { label: 'History', path: to(t.c, '&history=') }, ...(t.card.records ?? []).flatMap((r) => (r.url ? [{ label: join(r.label, r.status), path: r.url }] : []))] }] : []),
      ...(t.lead && !t.person ? [{ t: 'links' as const, items: [{ label: 'Open the lead', path: `/staff/leads/${t.lead}` }] }] : []),
      ...(t.can_take || t.can_done ? [{ t: 'buttons' as const, acts: [...(t.can_take ? [t.mine ? move('release', 'Give back') : move('take', t.with ? `Take from ${t.with}` : 'Take it')] : []), ...(t.can_done && t.waits && newest ? [move('done', 'No answer needed', { at: newest })] : [])] }] : []),
      { t: 'thread', lines: t.lines.map((l) => ({ who: `${l.note ? 'Staff only: ' : ''}${l.sent ? l.who ?? 'Us' : t.name ?? 'Visitor'}, ${CHANNEL_WORD[l.channel].toLowerCase()}`, text: [l.channel === 'email' ? l.subject : null, l.body, l.state].filter(Boolean).join('\n'), at: when(l.at), mine: l.sent })),
        reply: way ? act('inbox_do', 'Reply', { fields: way.channel === 'email' ? { action: 'email', id: way.id, to: way.to ?? '', c: t.c } : { action: 'do', do: 'reply', c: t.c, channel: way.channel, id: way.id }, done: 'Sent.',
          inputs: [...(way.channel === 'email' ? [input('subject', 'Subject', { required: true, max: 200, value: answerSubject(t.lines, INBOX_SUBJECT) })] : []), input('body', way.channel === 'chat' ? 'Answer in the chat' : `Email to ${way.to ?? 'them'}`, { kind: 'long', required: true, max: way.channel === 'chat' ? 2000 : 20000 })] }) : undefined },
      ...(way ? [] : [text('They left no way to write back. Call them, or find out who they are and link the conversation.', true)]),
      ...(t.can_link && !t.person ? [{ t: 'card' as const, title: 'Link to a customer', blocks: [{ t: 'search' as const, label: 'Name, email or phone', path: to(t.c), param: 'find', value: find }, ...(found ? (found.length ? [{ t: 'buttons' as const, acts: found.map((f) => move('link', join(f.label, f.detail), { to: f.key })) }] : [text('Nobody by that name.', true)]) : [])] }] : []),
      ...(t.parts.some((p) => p.link) ? [{ t: 'card' as const, title: 'Linked conversations', blocks: [{ t: 'list' as const, empty: '', rows: t.parts.filter((p) => p.link).map((p) => row(p.conv, CHANNEL_WORD[p.channel], { detail: when(p.at), acts: [move('unlink', 'Not theirs', { conv: p.conv })] })) }] }] : [])] };
  }
  const tab = (INBOX_TABS.find(([k]) => k === query.get('tab'))?.[0] ?? 'waiting') as InboxTab, q = (query.get('q') ?? '').trim(), from = Math.max(0, Number(query.get('from')) || 0);
  const l = await ask<InboxList>(staff, { what: 'list', tab, q, from }), counts: Partial<Record<InboxTab, number>> = l.counts;
  const page = (n: number) => `/staff/inbox?tab=${tab}${q ? `&q=${encodeURIComponent(q)}` : ''}&from=${n}`;
  return { path, title: 'Inbox', kicker: 'Support', purpose: 'Chats, emails and requests of one person together. Who waits comes first.', live: ['messages', 'leads'], up: '/staff',
    chips: INBOX_TABS.filter(([k]) => k !== 'link' || counts.link || tab === k).map(([k, w]) => ({ label: counts[k] ? `${w} ${counts[k]}` : w, path: `/staff/inbox?tab=${k}`, on: k === tab && !q })),
    blocks: [{ t: 'search', label: 'Name, email, phone or words', path: '/staff/inbox', param: 'q', value: q },
      { t: 'list', empty: q ? 'No conversation has that.' : INBOX_EMPTY[tab], rows: l.rows.map((r) => row(r.c, r.name ?? 'Visitor', { path: to(r.c), detail: [`${r.ours ? 'You: ' : ''}${r.words}`, join(r.channels.map((x) => CHANNEL_WORD[x]).join(', '), r.guess ? `may be ${r.guess}` : null, r.with, when(r.at))].join('\n'), badge: r.waits ? { text: `Waits ${waitFor(r.since)}`, tone: 'warn' } : undefined })) },
      ...(from > 0 || l.more ? [{ t: 'links' as const, items: [...(from > 0 ? [{ label: 'Newer', path: page(Math.max(0, from - 50)) }] : []), ...(l.more ? [{ label: 'Older', path: page(from + 50) }] : [])] }] : [])] };
};
