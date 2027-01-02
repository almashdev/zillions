import 'server-only';
import { fillReply, phoneHidden, type Replies, type Reply } from '@/features/staff/leads';
import type { PhoneOf } from '@/server/calls';
import type { DAct, DBlock, DField } from '@/features/mobile/desk';
import type { Builder } from './kit';
import { act, closed, input, read, row } from './kit';

/** The saved replies of a lead or an order: each opens the text with its words filled in, ready to change and send. */
export function replyActs(v: Replies | null, kind: 'lead' | 'order', id: string, name: string | null, number?: string): DBlock[] {
  const list = (v?.replies ?? []).filter((r) => r.about === 'any' || r.about === kind);
  return list.length ? [{ t: 'card', title: 'Saved replies', blocks: [{ t: 'buttons', acts: list.map((r) => act('text_send', r.title, { fields: { [kind]: id }, quiet: true, done: 'The text is on its way.', inputs: [input('body', 'Message (signed with your first name)', { kind: 'long', required: true, max: 480, value: fillReply(r.body, name, number) })] })) }] }] : [];
}

/** Call on the shared line, and the number itself where this role sees it in part only (0236). */
export const callActs = (of: PhoneOf, phone: string | null): DAct[] => [act('lead_call', 'Call on the shared line', { fields: { ...of }, done: 'The call is ready.', quiet: true }),
  ...(phoneHidden(phone) ? [act('phone_show', 'Show the number', { fields: { ...of }, quiet: true })] : [])];

// ---- saved replies (src/app/staff/replies/page.tsx)
const ABOUT: Record<string, string> = { any: 'Leads and orders', lead: 'Leads', order: 'Orders' };
const inputs = (r?: Reply): DField[] => [input('title', 'Short name', { required: true, max: 80, value: r?.title ?? '' }), { name: 'about', label: 'Offered on', kind: 'select', value: r?.about ?? 'any', options: Object.entries(ABOUT).map(([value, label]) => ({ value, label })) }, input('body', 'Text', { kind: 'long', required: true, max: 480, value: r?.body ?? '' })];
export const replies: Builder = async ({ staff, path }) => {
  const v = ['admin', 'sales', 'support', 'production'].includes(staff.role) ? await read<Replies>(staff, 'staff_read', 'replies') : null;
  if (!v) return closed(path, 'Saved replies');
  return { path, title: 'Saved replies', purpose: 'Shown above the message box. {name} is the first name, {number} the order number.', up: '/staff', blocks: [
    { t: 'buttons', acts: [act('reply_do', 'Add a reply', { fields: { do: 'save' }, done: 'Saved.', inputs: inputs() })] },
    { t: 'list', search: true, empty: 'No saved reply yet.', rows: v.replies.map((r) => row(r.id, r.title, { detail: r.body, badge: { text: ABOUT[r.about] ?? r.about, tone: 'accent' },
      acts: [act('reply_do', 'Change', { fields: { do: 'save', id: r.id }, done: 'Saved.', quiet: true, inputs: inputs(r) }), act('reply_do', 'Remove', { fields: { do: 'remove', id: r.id }, done: 'Removed.', quiet: true, confirm: 'Remove this reply?' })] })) }] };
};
