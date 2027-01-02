import { longDay } from '@/lib/clock';
import 'server-only';
import { setting } from '@/server/settings';
import { call } from '@/server/db';
import { INVOICE_STATE, INVOICE_TONE } from '@/features/money/written-invoice';
import type { StaffQuote } from '@/server/quotes';
import { HEAT_WORD } from '@/features/staff/today';
import { ANSWER, askedLine, askedRows, canAnswer, EMAIL_LABEL, KIND, kindWords, LEAD_FILTERS, leadFilter, OUTCOMES, phoneWords, scriptsFor, unfinishedWords, callFirst, wasCalled, turnWords, answeringWords, type Lead, type Replies } from '@/features/staff/leads';
import { customerTotals, MAIL_BACK, REMOVAL, removalWords, type CustomerPage, alsoOpens, MERGE, twinWords, VIEW_AS, waitsFor } from '@/features/customers/page-data';
import { orderLabel } from '@/features/orders/OrderSummary';
import { CLAIM_KIND, CLAIM_STATUS } from '@/features/shop/claims';
import { callLines, type PhoneOf } from '@/server/calls';
import { callActs, replyActs } from './replies';
import type { DAct, DBlock, Desk, DField } from '@/features/mobile/desk';
import type { Builder, Staff } from './kit';
import { meetingBlocks } from './terms';
import { act, cad, closed, count, input, TELL, join, read, row, text, tone, when, whenEnd, words } from './kit';

// Sales and Support pages: leads, quotes, customers, reviews, disputes, and the person's own pages (agreement, work chats,
// notifications). Each cites the site page it follows.

// ---- calls and texts of the shared line (src/features/staff/Calls.tsx): a page of its own, so that no record waits for the hub
async function callsDesk(staff: Staff, up: string, of: PhoneOf, name: string): Promise<Desk> {
  const r = await callLines(staff, of);
  return { path: up, title: 'Calls and texts', purpose: name, up, blocks: 'message' in r ? [text(r.message)] : r.lines.length ? [{ t: 'thread', lines: r.lines.map((l) => ({ who: l.what, text: l.words, at: l.at, mine: l.ours })) }] : [text('No call or text on the shared line yet.', true)] };
}

// ---- leads (src/app/staff/leads/page.tsx)
export const leads: Builder = async ({ staff, path, query }) => {
  const status = leadFilter(query.get('status'));
  const r = (await read<{ rows: Lead[] }>(staff, 'staff_read', 'leads', { status: status === 'all' ? '' : status }))!;
  return {
    path, title: 'Leads', purpose: status === 'open' ? 'Hottest first, with the reason. Start at the top.' : 'Newest first.', live: ['leads'], up: '/staff',
    chips: LEAD_FILTERS.map(([f, label]) => ({ label, path: f === 'open' ? '/staff/leads' : `/staff/leads?status=${f}`, on: f === status })),
    blocks: [{ t: 'list', search: true, empty: status === 'open' ? 'Every lead is dealt with.' : 'No leads here yet.', rows: r.rows.map((l) => { const hot = status === 'open' && l.heat.level !== 'closed'; return row(l.id, l.name ?? 'No name', {
      detail: join(turnWords(l, staff.id) ?? answeringWords(l), ...l.heat.why, kindWords(l), l.owner_name ?? 'No owner', when(l.created_at)), trailing: l.value_cents ? cad(l.value_cents) : undefined,
      badge: hot ? { text: HEAT_WORD[l.heat.level], tone: l.heat.level === 'hot' ? 'bad' : l.heat.level === 'warm' ? 'warn' : 'accent' } : { text: l.status, tone: l.owner_name ? tone(l.status) : 'bad' }, path: `/staff/leads/${l.id}`,
      acts: hot && !l.owner_id && staff.role !== 'finance' && (!l.held || l.held.mine) ? [act('lead_assign', 'Take', { fields: { id: l.id, owner: 'me' }, done: 'The lead is yours.', quiet: true })] : undefined }); }) }]
  };
};

// ---- one lead (src/app/staff/leads/[id]/page.tsx)
export const lead: Builder = async ({ staff, path, segs, query }) => {
  const id = segs[0]!;
  if (!/^[0-9a-f-]{36}$/.test(id)) return null;
  const [l, team, replies] = await Promise.all([read<Lead>(staff, 'staff_read', 'lead', { id }), read<Array<{ id: string; name: string; active: boolean }>>(staff, 'staff_read', 'staff'), read<Replies>(staff, 'staff_read', 'replies')]);
  if (!l) return null;
  if (query.get('calls')) return callsDesk(staff, path, { id: l.id }, l.name ?? 'Lead');
  const quotes = (await read<{ rows: StaffQuote[] }>(staff, 'staff_read', 'quotes', { lead: l.id }))?.rows ?? [];
  const texts = (await read<Array<{ id: string; body: string; signer: string; status: string; error: string | null; created_at: string }>>(staff, 'staff_read', 'texts', { kind: 'lead', id })) ?? [];
  const openQuote = quotes.find((q) => q.status === 'draft' || q.status === 'sent');
  const mayQuote = ['admin', 'sales', 'support'].includes(staff.role);
  const d = askedRows(l.detail), open = l.status === 'new' || l.status === 'contacted', mine = l.owner_id === staff.id;
  const sd = l.source_detail;
  const blocks: DBlock[] = [
    ...(open ? [text(`${HEAT_WORD[l.heat.level]}. ${l.heat.why.length ? `${l.heat.why.join('. ')}.` : 'Nothing waits on this lead today.'}${l.next_on ? ` Follow up on ${longDay(l.next_on)}.` : ''}`, false, l.heat.level === 'hot' ? 'bad' as const : undefined)] : []),
    text(`${[l.email, phoneWords(l.phone)].filter(Boolean).join(', ')}. Received ${whenEnd(l.created_at)} Owner: ${l.owner_name ?? 'nobody yet'}.`),
    text(`Came from: ${l.source_label ?? 'Not recorded'}${sd?.campaign ? `, ${sd.campaign}` : ''}${sd?.term ? `, searched "${sd.term}"` : ''}${sd?.landing ? `. First page: ${sd.landing}` : ''}`, true)
  ];
  const turn = turnWords(l, staff.id), busy = answeringWords(l), mayCall = !!l.phone && (staff.role !== 'sales' || mine);
  if (turn && open) blocks.push(text(turn, false, 'warn'));
  if (busy && open) blocks.push(text(busy, false, 'bad'));
  const now: DAct[] = open && mayQuote ? [...(l.held?.mine ? [act('lead_pass', 'Pass it on', { fields: { id: l.id }, quiet: true, done: 'Passed on.' })] : []),
    ...(busy ? (staff.role === 'sales' ? [] : [act('lead_answering', 'Answer it myself', { fields: { id: l.id, take: 'yes' }, quiet: true, done: 'You answer it now.' })]) : l.held && !l.held.mine ? [] : [act('lead_answering', 'I am answering this', { fields: { id: l.id }, quiet: true, done: 'Your colleagues see that you answer it.' })])] : [];
  if (now.length) blocks.push({ t: 'buttons', acts: now });
  if (l.unfinished && open) blocks.push(text(unfinishedWords(l.unfinished, l.typed?.[0]?.about), false, 'warn'));
  if (l.repeat_of && l.status !== 'merged') blocks.push({ t: 'card', title: 'Repeat request', tone: 'next', blocks: [text(`This person already has an open lead: ${l.repeat_of_name ?? 'the first lead'}. Merge this request into it so one person follows up.`), { t: 'buttons', acts: [act('lead_merge', 'Merge into the first lead', { fields: { id: l.id }, done: 'Merged. Open the first lead to carry on.' })] }, { t: 'links', items: [{ label: 'Open the first lead', path: `/staff/leads/${l.repeat_of}` }] }] });
  if (l.status === 'merged' && l.repeat_of) blocks.push(text(`This request was merged into ${l.repeat_of_name ?? 'another lead'}.`, false, 'ok'), { t: 'links', items: [{ label: 'Open it', path: `/staff/leads/${l.repeat_of}` }] });
  if ((l.repeats?.length ?? 0) > 0) blocks.push({ t: 'links', items: l.repeats!.map((r) => ({ label: `Repeat request waiting to be merged: ${when(r.at)}`, path: `/staff/leads/${r.id}` })) });
  if (l.message) blocks.push({ t: 'card', title: 'Message', blocks: [text(l.message)] });
  if (d.length) blocks.push({ t: 'kv', rows: d });
  const owner: DAct[] = [
    ...(l.owner_id === staff.id ? [] : [act('lead_assign', 'Take this lead', { fields: { id: l.id, owner: 'me' }, done: 'The lead is yours.' })]),
    ...(mayCall ? callActs({ id: l.id }, l.phone) : []),
    ...(staff.role === 'sales' ? [] : [act('lead_assign', 'Assign', { fields: { id: l.id }, quiet: true, done: 'Owner changed.', inputs: [{ name: 'owner', label: 'Assign to', kind: 'select', value: l.owner_id ?? '', options: [{ value: '', label: 'Nobody' }, ...(team ?? []).filter((t) => t.active).map((t) => ({ value: t.id, label: t.name }))] }] })]),
    act('lead_status', 'Set status', { fields: { id: l.id }, quiet: true, done: 'Status changed.', inputs: [{ name: 'status', label: 'Status', kind: 'select', value: l.status, options: ['new', 'contacted', 'won', 'lost', 'spam'].map((s) => ({ value: s, label: s[0].toUpperCase() + s.slice(1) })) }] })
  ];
  blocks.push({ t: 'card', title: 'Owner and status', blocks: [text(l.owner_id === staff.id ? 'The lead is yours.' : `Owner: ${l.owner_name ?? 'nobody yet'}`, true), { t: 'buttons', acts: owner }] });
  if (mayCall) blocks.push({ t: 'links', items: [{ label: 'Calls and texts', path: `${path}?calls=1` }] });
  if (l.phone && open && replies) {
    const { talk, answers } = scriptsFor(replies.scripts, l.kind);
    blocks.push({ t: 'card', title: 'Call helper', blocks: [
      ...talk.slice(0, 1).flatMap((x): DBlock[] => [text(x.title), ...(x.body.steps ?? []).map((t, i) => text(`${i + 1}. ${t}`, true))]),
      { t: 'buttons', acts: [act('lead_call_log', 'Log a call', { fields: { id: l.id }, done: 'Call saved.', inputs: [{ name: 'outcome', label: 'How it went', kind: 'select', required: true, value: '', options: [{ value: '', label: 'Choose' }, ...OUTCOMES.map(([value, label]) => ({ value, label }))] }, input('next_on', 'Follow up on (optional)', { kind: 'date' }), input('note', 'What was said', { kind: 'long', max: 1800 })] })] },
      ...(answers.length ? [{ t: 'kv' as const, rows: answers.map((x): [string, string] => [x.title, x.body.answer ?? '']) }] : [])] });
  }
  blocks.push({ t: 'card', title: 'Quotes', blocks: [
    ...(quotes.length === 0 ? [text('No quote yet.', true)] : [{ t: 'list' as const, empty: '', rows: quotes.map((q) => row(q.id, q.number, { detail: cad(q.subtotal_cents - q.discount_cents), badge: { text: q.status, tone: tone(q.status) }, path: `/staff/quotes/${q.id}` })) }]),
    ...(mayQuote && !openQuote && l.email ? [{ t: 'links' as const, items: [{ label: 'Make a quote', path: `/staff/quotes/new?lead=${l.id}` }] }] : []),
    ...(mayQuote && !l.email ? [text('A quote goes by email.', true), { t: 'buttons' as const, acts: [act('lead_email_add', 'Save email address', { fields: { id: l.id }, done: 'Saved.', inputs: [input('email', 'Their email address', { kind: 'email', required: true, max: 254 })] })] }] : [])] });
  if (l.phone && open && !wasCalled(l.notes)) blocks.push(text(callFirst(l.phone), true));
  if (mayQuote && open && l.email) blocks.push(...await meetingBlocks(staff, { lead_id: l.id }, l.kind === 'quote' ? 'Your quote' : 'Your question'));
  blocks.push({ t: 'thread', title: 'Text', lines: texts.map((t) => ({ who: `${t.signer}, ${t.status}`, text: t.body, at: when(t.created_at), mine: true })),
    reply: l.phone && open ? act('text_send', 'Send text', { fields: { lead: l.id }, done: 'The text is on its way.', inputs: [input('body', 'Message (signed with your first name)', { kind: 'long', required: true, max: 480 })] }) : undefined });
  if (!l.phone) blocks.push(text('There is no mobile number on this record.', true));
  else if (!open) blocks.push(text('This lead is closed, so no text can be sent about it. Set the status to contacted to open it again.', true));
  else blocks.push(...replyActs(replies, 'lead', l.id, l.name));
  if (mayQuote && canAnswer(l)) blocks.push({ t: 'card', title: 'Answer the request', blocks: [{ t: 'buttons', acts: [
    act('lead_answer', 'Ask for details', { fields: { id: l.id, do: 'needs_info' }, done: 'Sent. Their reply comes in as an email.', inputs: [input('words', ANSWER.ask, { kind: 'long', required: true, max: 1000 }), input('reply_by', ANSWER.by, { kind: 'date' })] }),
    act('lead_answer', 'Decline', { fields: { id: l.id, do: 'decline' }, quiet: true, confirm: ANSWER.sure, done: 'Declined. They have the reason by email.', inputs: [input('words', ANSWER.why, { kind: 'long', required: true, max: 1000 })] })] }] });
  blocks.push({ t: 'card', title: 'Notes', blocks: [{ t: 'buttons', acts: [act('lead_note', 'Add note', { fields: { id: l.id }, done: 'Note added.', inputs: [input('note', 'Note', { kind: 'long', required: true, max: 2000 })] })] },
    { t: 'table', head: ['When', 'Note'], rows: (l.notes ?? []).map((n) => [`${when(n.at)}${n.by ? `, ${n.by}` : ''}`, n.note]) }] });
  return { path, title: l.name ?? 'Lead', kicker: `${kindWords(l)}, ${l.status}`, live: ['leads'], up: '/staff/leads', blocks };
};

// ---- quotes (src/app/staff/quotes/**)
const QUOTE_FILTERS = ['', 'draft', 'sent', 'ending', 'approved', 'declined', 'expired', 'withdrawn'];
export const quotes: Builder = async ({ staff, path, query }) => {
  const status = QUOTE_FILTERS.includes(query.get('status') ?? '') ? (query.get('status') ?? '') : '';
  const r = (await read<{ rows: StaffQuote[] }>(staff, 'staff_read', 'quotes', { status }))!;
  const may = ['admin', 'sales', 'support'].includes(staff.role);
  return {
    path, title: 'Quotes', purpose: 'Newest first. An unanswered quote expires and its lead comes back to the list.', live: ['quotes'], up: '/staff',
    chips: QUOTE_FILTERS.map((f) => ({ label: f === 'ending' ? 'ending soon' : f || 'All', path: f ? `/staff/quotes?status=${f}` : '/staff/quotes', on: f === status })),
    blocks: [
      ...(may ? [{ t: 'links' as const, items: [{ label: 'New quote', path: '/staff/quotes/new' }] }] : []),
      { t: 'list', search: true, empty: 'No quotes here yet.', rows: r.rows.map((q) => row(q.id, q.number, {
        detail: join(q.customer_name, q.sent_at ? `sent ${when(q.sent_at)}` : null, q.expires_at ? `open until ${when(q.expires_at)}` : null, q.created_by_name), trailing: cad(q.subtotal_cents - q.discount_cents), badge: { text: q.status, tone: tone(q.status) }, path: `/staff/quotes/${q.id}` })) }]
  };
};

const METHODS = [{ value: 'screen_print', label: 'Screen printing' }, { value: 'embroidery', label: 'Embroidery' }, { value: 'dtf', label: 'DTF transfer' }, { value: 'dtg', label: 'DTG print' }];
const lineCols: DField[] = [input('description', 'Item', { required: true, max: 200, hint: 'Heavy hoodie, left chest logo' }), { name: 'print_method', label: 'Print method', kind: 'select', value: 'screen_print', options: METHODS },
  input('quantity', 'Pieces', { kind: 'number', required: true }), input('unit', 'Price each ($), 2XL extra counted in', { kind: 'number', required: true }), input('setup', 'Setup fee ($)', { kind: 'number' })];
const quoteInputs = (o: { lines?: string; discount?: string; valid_days: number; note?: string | null; speed?: string; tell?: boolean; who?: boolean; name?: string | null; email?: string; phone?: string | null }): DField[] => [
  ...(o.who ? [input('customer_name', 'Name', { required: true, max: 120, value: o.name ?? '' }), input('customer_email', 'Email', { kind: 'email', required: true, max: 200, value: o.email ?? '' }), input('customer_phone', 'Mobile', { max: 40, value: o.phone ?? '' })] : []),
  { name: 'lines', label: 'Lines', kind: 'rows', required: true, cols: lineCols, value: o.lines ?? JSON.stringify([Object.fromEntries(lineCols.map((c) => [c.name, c.value ?? '']))]) }, input('discount', 'Discount ($)', { kind: 'number', value: o.discount ?? '' }), input('valid_days', 'Open for (days)', { kind: 'number', value: String(o.valid_days) }),
  { name: 'speed_tier', label: 'Production speed', kind: 'select', value: o.speed ?? 'standard', options: [{ value: 'economy', label: 'Economy' }, { value: 'standard', label: 'Standard' }, { value: 'rush', label: 'Rush' }] }, input('note', o.tell ? 'Note the customer reads, also in the email' : 'Note the customer reads', { kind: 'long', max: 2000, value: o.note ?? '' }),
  ...(o.tell ? [TELL] : [])];

export const quoteNew: Builder = async ({ staff, path, query }) => {
  const id = query.get('lead') ?? '';
  const days = Number((await setting<{ valid_days?: number }>('quote')).valid_days ?? 14);
  const cid = query.get('customer') ?? '', who = !id && /^[0-9a-f-]{36}$/.test(cid) ? await read<CustomerPage>(staff, 'staff_read', 'customer', { id: cid }) : null;
  if (!id) return { path, title: 'New quote', kicker: 'For someone who has not asked through the site', purpose: 'Save a draft first. The customer sees it only when you press Send.', up: '/staff/quotes',
    blocks: [{ t: 'form', act: act('quote_save', 'Save the draft', { inputs: quoteInputs({ valid_days: days, who: true, name: who?.name, email: who?.email, phone: who?.phone }), done: 'Saved.', go: true }) }] };
  const l = /^[0-9a-f-]{36}$/.test(id) ? await read<Lead>(staff, 'staff_read', 'lead', { id }) : null;
  if (!l) return null;
  const asked = askedRows(l.detail).map(([k, v]) => `${k}: ${v}`).join(', '), first = askedLine(l.detail);
  return { path, title: `Quote for ${l.name ?? 'this lead'}`, kicker: 'New quote', purpose: 'Save a draft first. Nothing reaches the customer until you press Send.', up: `/staff/leads/${l.id}`, blocks: [
    ...(asked || l.message ? [text(`They asked for: ${[asked, l.message].filter(Boolean).join('. ')}`, true)] : []),
    ...(!l.email ? [text('This lead has no email address, so a quote cannot be sent to it.')] : [{ t: 'form' as const, act: act('quote_save', 'Save the draft', { fields: { lead: l.id }, inputs: quoteInputs({ valid_days: days, lines: first ? JSON.stringify([{ ...first, unit: '', setup: '' }]) : undefined }), done: 'Saved.', go: true }) }])] };
};

export const quote: Builder = async ({ staff, path, segs }) => {
  const id = segs[0]!;
  const q = /^[0-9a-f-]{36}$/.test(id) ? await read<StaffQuote>(staff, 'staff_read', 'quote', { id }) : null;
  if (!q) return null;
  const open = q.status === 'draft' || q.status === 'sent', closed = !open && (q.status !== 'approved' || q.order_status === 'cancelled'), draft = q.status === 'draft';
  const save = draft ? 'Save the draft' : q.order_open ? 'Save and change the order' : closed ? 'Open it again' : 'Save the change';
  // Sales open only their own leads and the ones nobody has
  const leadSeen = !!q.lead_id && (staff.role !== 'sales' || !!(await read<Lead>(staff, 'staff_read', 'lead', { id: q.lead_id })));
  const kv: Array<[string, string | null]> = [['Subtotal', cad(q.subtotal_cents)], ['Discount', q.discount_cents ? `-${cad(q.discount_cents)}` : null], ['Before shipping and tax', cad(q.subtotal_cents - q.discount_cents)],
    ['Version', q.version > 1 ? String(q.version) : null], ['Made by', q.created_by_name], ['Made', when(q.created_at)], ['Sent', q.sent_at ? when(q.sent_at) : null], ['Opened by the customer', q.viewed_at ? when(q.viewed_at) : q.status === 'sent' ? 'Not yet' : null],
    ['Open until', q.expires_at ? when(q.expires_at) : null], ['Reminder sent', q.reminded_at ? when(q.reminded_at) : null], ['Closed', q.decided_at ? when(q.decided_at) : null], ['Reason', q.decline_reason],
    ['Order', q.order_number ? `${q.order_number}${q.order_status === 'cancelled' ? ' (cancelled)' : q.order_paid ? ' (paid)' : ' (waiting for payment)'}` : null]];
  const blocks: DBlock[] = [
    ...(open ? [{ t: 'buttons' as const, acts: [act('quote_send', q.status === 'draft' ? 'Send to the customer' : 'Send the email again', { fields: { id: q.id }, quiet: q.status !== 'draft', done: q.status === 'draft' ? 'Sent. The customer has the link by email.' : 'Sent again.' })] }] : []),
    ...(closed ? [{ t: 'buttons' as const, acts: [act('quote_send', 'Send it again', { fields: { id: q.id }, done: 'Sent. The customer can approve it again.' })] }] : []),
    ...(q.untold ? [text('The customer was not emailed about the last change. Press Send the email again to send it.', false, 'warn')] : []),
    ...(q.asked_again ? [text('The customer asks for this quote again. Send it as it is, or change it first.', false, 'warn')] : []),
    ...(open || closed || q.order_open ? [{ t: 'card' as const, title: draft ? 'Change the draft' : 'Change the quote', blocks: [...(draft ? [] : [text(q.order_open ? 'The customer approved this quote and has not paid. Its order takes the new price; the other lines keep theirs.' : 'The customer keeps the same link. It shows the new price at once, and the old price can no longer be approved.', true)]),
      { t: 'form' as const, act: act('quote_save', save, { fields: { id: q.id }, ...(draft ? { done: 'Saved.' } : {}), inputs: quoteInputs({ tell: !draft, valid_days: q.valid_days, discount: q.discount_cents ? (q.discount_cents / 100).toFixed(2) : '', note: q.note, speed: q.speed_tier,
      lines: JSON.stringify(q.lines.map((l, i) => ({ was: String(i), description: l.description, print_method: l.print_method, quantity: String(l.quantity), unit: (l.unit_cents / 100).toFixed(2), setup: l.setup_cents ? (l.setup_cents / 100).toFixed(2) : '' }))) }) }) }] }]
      : [{ t: 'card' as const, title: 'Lines', blocks: [{ t: 'table' as const, head: ['Item', 'Method', 'Pieces', 'Each', 'Setup', 'Total'], rows: q.lines.map((l) => [l.description, METHODS.find((m) => m.value === l.print_method)?.label ?? l.print_method, String(l.quantity), cad(l.unit_cents), cad(l.setup_cents), cad(l.line_total_cents)]) }, text('Money came in for this quote. Change the price on its order.', true), ...(q.note ? [text(`Note to the customer: ${q.note}`, true)] : [])] }]),
    { t: 'card', title: 'State', blocks: [{ t: 'kv', rows: kv.filter((r): r is [string, string] => r[1] !== null) }, ...(q.order_id ? [{ t: 'links' as const, items: [{ label: 'Open the order', path: `/staff/orders/${q.order_id}` }] }] : [])] },
    ...(open ? [{ t: 'card' as const, title: 'Withdraw', blocks: [{ t: 'buttons' as const, acts: [act('quote_withdraw', 'Withdraw the quote', { fields: { id: q.id }, quiet: true, confirm: 'Withdraw this quote? The customer can no longer approve it.', done: 'Withdrawn.', inputs: [input('reason', 'Reason (kept on the lead)', { max: 300 })] })] }] }] : []),
    ...(leadSeen ? [{ t: 'links' as const, items: [{ label: 'The lead', path: `/staff/leads/${q.lead_id}` }] }] : [])
  ];
  return { path, title: `Quote ${q.number}`, kicker: q.status, purpose: `${q.customer_name}, ${q.email}${q.phone ? `, ${q.phone}` : ''}`, live: ['quotes', 'orders'], up: '/staff/quotes', blocks };
};

// ---- customers (src/app/staff/customers/page.tsx)
export const customers: Builder = async ({ staff, path, query }) => {
  const q = (query.get('q') ?? '').slice(0, 100);
  const r = (await read<{ total: number; rows: Array<{ id: string; email: string; name: string | null; phone: string | null; created_at: string; imported: boolean; notes: string | null; orders: number; paid_cents: number; last_order_at: string | null }> }>(staff, 'staff_read', 'customers', { q }))!;
  return { path, title: 'Customers', purpose: `${r.total} in all, newest first.`, up: '/staff', blocks: [
    { t: 'search', label: 'Search by name, email or phone', path: '/staff/customers', param: 'q', value: q },
    { t: 'list', search: true, empty: q ? 'Nobody matches that search.' : 'No customers yet.', rows: r.rows.map((c) => row(c.id, c.name ?? c.email, {
      detail: join(c.email, phoneWords(c.phone), `${count(c.orders, 'order')}, ${cad(c.paid_cents)} paid`, c.last_order_at ? `last order ${when(c.last_order_at)}` : null, `since ${when(c.created_at)}`, c.notes), badge: c.imported ? { text: 'Imported', tone: 'accent' } : undefined, path: `/staff/customers/${c.id}` })) },
    ...(staff.role === 'admin' ? [{ t: 'card' as const, title: 'Import customers', blocks: [text('Columns: email (needed), name, phone, notes. At most 2,000 people a time. Importing does not add anyone to marketing.', true),
      { t: 'form' as const, act: act('customers_import', 'Import customers', { inputs: [input('file', 'CSV file', { kind: 'file', hint: 'csv' }), input('rows', 'Or paste the rows (the first row is the header)', { kind: 'long' })] }) }] }] : [])] };
};

// ---- one customer (src/app/staff/customers/[id]/page.tsx)
export const customer: Builder = async ({ staff, path, segs, query }) => {
  const c = /^[0-9a-f-]{36}$/.test(segs[0]!) ? await read<CustomerPage>(staff, 'staff_read', 'customer', { id: segs[0]! }) : null;
  if (!c) return null;
  const team = ['admin', 'sales', 'support'].includes(staff.role);
  if (query.get('calls') && team) return callsDesk(staff, path, { customer: c.id }, c.name ?? c.email);
  const t = customerTotals(c);
  return { path, title: c.name ?? c.email, purpose: join(c.email, phoneWords(c.phone), `customer since ${when(c.created_at)}`), live: ['orders', 'leads', 'quotes', 'claims'], up: '/staff/customers', blocks: [
    text(`${t.paidOrders} paid ${t.paidOrders === 1 ? 'order' : 'orders'}, ${cad(t.paidCents)} after refunds.${t.openClaims ? ` ${t.openClaims} open ${t.openClaims === 1 ? 'problem' : 'problems'}.` : ''}`),
    ...(['admin', 'sales', 'support'].includes(staff.role) ? [{ t: 'links' as const, items: [{ label: 'New quote', path: `/staff/quotes/new?customer=${c.id}` }, { label: 'Conversation and history', path: `/staff/inbox?c=customer:${c.id}` }, ...(c.phone ? [{ label: 'Calls and texts', path: `${path}?calls=1` }] : [])] }] : []),
    ...(team && c.phone ? [{ t: 'buttons' as const, acts: callActs({ customer: c.id }, c.phone) }] : []),
    ...(['admin', 'finance'].includes(staff.role) ? [{ t: 'links' as const, items: [{ label: 'New invoice', path: `/staff/invoices/new?who=${c.id}` }] }] : []),
    ...(c.mail_back ? [{ t: 'text' as const, tone: 'bad' as const, text: MAIL_BACK }] : []),
    ...(c.removal ? [{ t: 'card' as const, title: REMOVAL.title, tone: 'next' as const, blocks: [text(removalWords(c.removal)),
      ...(!['admin', 'support'].includes(staff.role) ? [text('Support or an Admin removes it.', true)] : c.removal.waits.length ? [] : [{ t: 'buttons' as const, acts: [act('customer_remove', 'Remove the account', { fields: { id: c.id }, confirm: REMOVAL.ask, go: true })] }])] }] : []),
    { t: 'list', title: 'Orders', empty: 'No order yet.', rows: c.orders.map((o) => row(o.id, o.number, { detail: join(o.items, when(o.created_at)), trailing: cad(o.total_cents), badge: { text: orderLabel(o), tone: tone(o.held ? 'new' : o.status) }, path: `/staff/orders/${o.id}` })) },
    ...(c.claims.length ? [{ t: 'list' as const, title: 'Problems', empty: '', rows: c.claims.map((k) => row(k.id, k.number, { detail: CLAIM_KIND[k.kind] ?? k.kind, badge: { text: CLAIM_STATUS[k.status] ?? k.status, tone: tone(k.status === 'open' ? 'waiting' : k.status) }, path: `/staff/claims/${k.id}` })) }] : []),
    ...(c.invoices.length ? [{ t: 'list' as const, title: 'Invoices', empty: '', rows: c.invoices.map((v) => row(v.id, v.number ?? 'Draft', { detail: join(when(v.at), v.balance_cents > 0 && `due ${longDay(v.due_on)}`), trailing: cad(v.total_cents), badge: { text: INVOICE_STATE[v.state], tone: tone(INVOICE_TONE[v.state]) }, path: `/staff/invoices/${v.id}` })) }] : []),
    { t: 'list', title: 'Quotes', empty: 'No quote yet.', rows: c.quotes.map((q) => row(q.id, q.number, { detail: when(q.created_at), trailing: cad(q.total_cents), badge: { text: q.status, tone: tone(q.status) }, path: `/staff/quotes/${q.id}` })) },
    { t: 'list', title: 'Requests', empty: 'No request yet.', rows: c.leads.map((l) => row(l.id, KIND[l.kind] ?? l.kind, { detail: join(l.message, when(l.created_at)), badge: { text: l.status, tone: tone(l.status) }, path: `/staff/leads/${l.id}` })) },
    ...(c.reviews.length ? [{ t: 'kv' as const, rows: c.reviews.map((r): [string, string] => [`${r.rating} of 5`, r.comment ?? '']) }] : []),
    ...(['admin', 'sales', 'support'].includes(staff.role) ? [{ t: 'card' as const, title: 'Email', blocks: [...(c.phone ? [text(callFirst(c.phone), true)] : []), { t: 'buttons' as const, acts: [act('record_email', 'Send email', { fields: { customer: c.id }, done: 'Sent.', inputs: [input('body', EMAIL_LABEL, { kind: 'long', required: true, max: 4000 })] })] }] }] : []),
    { t: 'form', title: 'Notes (only staff see this)', act: act('customer_note', 'Save', { fields: { id: c.id }, done: 'Saved.', inputs: [input('notes', 'Notes', { kind: 'long', max: 2000, value: c.notes ?? '' }),
      input('person_only', 'Who writes to them', { kind: 'select', value: String(c.person_only), options: [{ value: 'false', label: 'The team and automatic messages' }, { value: 'true', label: 'Only a person on the team' }] })] }) },
    ...(['admin', 'support'].includes(staff.role) && !c.removal ? [{ t: 'card' as const, title: MERGE.title, blocks: [
      ...c.emails.flatMap((e) => [text(`${alsoOpens(e)}.`), { t: 'buttons' as const, acts: [act('customer_merge', MERGE.drop, { fields: { id: c.id, do: 'drop_email', email: e.email }, quiet: true, confirm: MERGE.dropAsk })] }]),
      ...c.joins.flatMap((j) => [text(`${waitsFor(j)}.`), { t: 'buttons' as const, acts: [act('customer_merge', MERGE.stop, { fields: { id: c.id, do: 'drop_email', email: j.email }, quiet: true })] }]),
      ...(c.twins.length ? [{ t: 'list' as const, empty: '', rows: c.twins.map((x) => row(x.id, x.name ?? x.email, { detail: twinWords(x), path: `/staff/customers/${x.id}` })) }] : []), text(MERGE.what, true),
      { t: 'buttons' as const, acts: [act('customer_merge', 'Join another account', { fields: { id: c.id }, quiet: true, inputs: [input('email', MERGE.email, { kind: 'email', required: true, max: 200, value: c.twins.length === 1 ? c.twins[0]!.email : '' }),
        input('do', 'What to do', { kind: 'select', required: true, value: 'look', options: MERGE.ways.map(([value, label]) => ({ value, label })) }), input('sure', MERGE.sure, { kind: 'check' })] })] }] }] : []),
    ...(staff.role === 'admin' ? [{ t: 'card' as const, title: VIEW_AS.title, blocks: [text(VIEW_AS.what, true), { t: 'buttons' as const, acts: [act('view_as', VIEW_AS.button, { fields: { id: c.id }, quiet: true })] }] }] : []),
    text('With only a person: no news, no reminders and no agent. What they must know about an order still goes.', true)] };
};

// ---- reviews (src/app/staff/reviews/page.tsx)
const REVIEW_FILTERS = ['', 'new', 'published', 'hidden'];
export const reviews: Builder = async ({ staff, path, query }) => {
  const status = REVIEW_FILTERS.includes(query.get('status') ?? '') ? (query.get('status') ?? '') : '';
  const d = (await read<{ new: number; average: number | null; rows: Array<{ id: string; rating: number; comment: string | null; name: string; status: string; created_at: string; order_id: string; order_number: string }> }>(staff, 'staff_read', 'reviews', { status }))!;
  return { path, title: 'Reviews', purpose: 'Newest first. Publish the good ones.', live: ['reviews'], up: '/staff',
    chips: REVIEW_FILTERS.map((f) => ({ label: f || 'all', path: f ? `/staff/reviews?status=${f}` : '/staff/reviews', on: f === status })),
    blocks: [
      { t: 'tiles', items: [{ k: 'Waiting for a decision', v: String(d.new), path: '/staff/reviews?status=new', warn: d.new > 0 }, { k: 'Average of published', v: d.average ? String(d.average) : 'None yet', path: '/staff/reviews?status=published' }] },
      { t: 'list', search: true, empty: 'No reviews here yet.', rows: d.rows.map((r) => row(r.id, `${r.rating} of 5 stars, order ${r.order_number}`, { detail: join(r.comment, `${r.name}, ${when(r.created_at)}`), badge: { text: r.status, tone: tone(r.status) }, path: `/staff/orders/${r.order_id}`,
        acts: [...(r.status !== 'published' ? [act('review_set', 'Publish', { fields: { id: r.id, status: 'published' }, done: 'Published.' })] : []), ...(r.status !== 'hidden' ? [act('review_set', 'Hide', { fields: { id: r.id, status: 'hidden' }, done: 'Hidden.', quiet: true })] : [])] })) }] };
};

// ---- disputes (src/app/staff/disputes/page.tsx; the kit is a PDF download)
const DISPUTE: Record<string, string> = { needs_response: 'Answer needed', warning_needs_response: 'Answer needed', challenged: 'With the card provider', under_review: 'With the card provider', warning_under_review: 'With the card provider', won: 'Won', lost: 'Lost', warning_closed: 'Closed' };
export const disputes: Builder = async ({ staff, path }) => {
  const v = await read<{ rows: Array<{ id: string; status: string; amount_cents: number; reason: string | null; evidence_due_at: string | null; updated_at: string; order_number: string | null; order_id: string | null }> }>(staff, 'staff_read', 'disputes');
  if (!v) return closed(path, 'Card disputes');
  return { path, title: 'Card disputes', purpose: 'Send the kit to the card provider before the answer is due.', up: '/staff', blocks: [
    { t: 'list', search: true, empty: 'No card dispute. Good news.', rows: v.rows.map((d) => row(d.id, d.order_number ?? 'Not matched to an order', { detail: join((d.reason ?? '').replace(/_/g, ' ').toLowerCase().replace(/^./, (x) => x.toUpperCase()), d.evidence_due_at ? `answer due ${when(d.evidence_due_at)}` : null), trailing: cad(d.amount_cents),
      badge: { text: DISPUTE[d.status] ?? words(d.status), tone: d.status.includes('needs_response') ? 'bad' : d.status === 'won' ? 'ok' : 'accent' }, path: d.order_id ? `/staff/orders/${d.order_id}` : undefined })) },
    { t: 'links', items: v.rows.map((d) => ({ label: `Dispute kit (PDF) ${d.order_number ?? ''}`.trim(), file: 'dispute_kit', query: { id: d.id } })) }] };
};

// ---- the person's own pages
interface Agreement { version: number; contractor: boolean; body: string; signed_at: string | null; signed_name: string | null; name: string }
export const agreement: Builder = async ({ staff, path }) => {
  const a = await call<Agreement>('staff_agreement_view', staff.id);
  const paras = a.body.split(/\n\n+/);
  return { path, title: 'Staff agreement', purpose: 'Read it and sign with your full name. The academy and your work chats then open.', up: '/staff', blocks: [
    { t: 'card', title: paras[0] ?? 'Staff agreement', blocks: [...paras.slice(1).map((p) => text(p)), text(`Version ${a.version}${a.contractor ? ', contractor' : ''}.`, true)] },
    ...(a.signed_at ? [text(`Signed by ${a.signed_name} on ${whenEnd(a.signed_at)} A copy is in your email.`, false, 'ok' as const)] : [{ t: 'form' as const, act: act('staff_agreement_sign', 'I agree', { done: 'Signed. A copy is on its way to your email.', inputs: [input('name', `Your full name, as on your account (${a.name})`, { required: true }), { name: 'agree', label: 'I have read the agreement and I agree to it.', kind: 'check' as const, required: true }] }) }])] };
};

interface WorkChats { signed: boolean; tag: string; groups: Array<{ key: string; name: string; link: string | null; joined_at: string | null; tagged_at: string | null }> }
export const workChats: Builder = async ({ staff, path }) => {
  const v = await call<WorkChats>('staff_work_chats', staff.id);
  return { path, title: 'Work chats', purpose: 'Join each group, then set your member tag. Customer details stay on the order.', up: '/staff', blocks: [
    ...(!v.signed ? [{ t: 'links' as const, items: [{ label: 'Sign your staff agreement first. The group links show after it.', path: '/staff/agreement' }] }] : []),
    text(`Your member tag: ${v.tag}. In WhatsApp: open the group, tap its name, then your own name, and set the tag.`),
    ...(v.groups.length === 0 ? [text('No group is set up for your role yet. An Admin adds them in Settings, work chats.')] : v.groups.map((g): DBlock => ({ t: 'card', title: g.name, blocks: [
      ...(g.link ? [{ t: 'links' as const, items: [{ label: 'Open the group invite', url: g.link }] }] : [text('The link shows after the agreement is signed.', true)]),
      ...(g.joined_at ? [text(`Joined ${whenEnd(g.joined_at)}`)] : g.link ? [{ t: 'buttons' as const, acts: [act('chat_confirm', 'I joined', { fields: { key: g.key, what: 'joined' }, done: 'Noted.', quiet: true })] }] : []),
      ...(g.joined_at ? (g.tagged_at ? [text(`Tag set ${whenEnd(g.tagged_at)}`)] : [{ t: 'buttons' as const, acts: [act('chat_confirm', 'My tag is set', { fields: { key: g.key, what: 'tagged' }, done: 'Thank you.' })] }]) : [])] })))] };
};

interface NotifyView { audience: string; profile: { cadence: 'instant' | 'daily' | 'weekly'; quiet_on: boolean; quiet_from: number; quiet_until: number }; topics: Array<{ topic: string; label: string; hint: string; locked: boolean; channels: string[]; on: Record<string, boolean> }> }
const hhmm = (m: number) => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const CH: Record<string, string> = { email: 'Email', push: 'Phone alert', text: 'Text' };
export const notifications: Builder = async ({ staff, path }) => {
  const v = await call<NotifyView>('staff_notify', staff.id);
  const inputs: DField[] = [
    ...v.topics.filter((t) => !t.locked).flatMap((t) => t.channels.map((c): DField => ({ name: `t_${t.topic}_${c}`, label: `${t.label}: ${CH[c] ?? c}`, kind: 'check', value: String(!!t.on[c]), hint: t.hint }))),
    { name: 'cadence', label: 'How often', kind: 'select', value: v.profile.cadence, options: [{ value: 'instant', label: 'At once' }, { value: 'daily', label: 'Daily digest' }, { value: 'weekly', label: 'Weekly digest' }] },
    { name: 'quiet_on', label: 'Quiet hours', kind: 'check', value: String(v.profile.quiet_on) }, input('quiet_from', 'Quiet from (HH:MM)', { value: hhmm(v.profile.quiet_from) }), input('quiet_until', 'Quiet until (HH:MM)', { value: hhmm(v.profile.quiet_until) })];
  return { path, title: 'Notifications', purpose: 'The emails to your own address. Alerts in the portal always come.', up: '/staff', blocks: [
    { t: 'card', title: 'Your staff account', blocks: [
      ...(v.topics.some((t) => t.locked) ? [text(`Always on: ${v.topics.filter((t) => t.locked).map((t) => t.label).join(', ')}.`, true)] : []),
      { t: 'form', act: act('staff_notify_save', 'Save my choices', { inputs, done: 'Saved.' }) }] }] };
};
