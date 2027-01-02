import 'server-only';
import { FEE_NAME, fieldsWrong, sampleBlocks, token, type AgreementPage, type AgreementRow, type ShopFees } from '@/features/staff/agreements';
import { LAW, MAIL_STATE, PROSPECT_STATUS, PROSPECT_TONE, type Prospect, type ProspectList, type ProspectStatus } from '@/features/staff/prospects';
import { CALL_STATE, DAYS, hoursWords, type MeetingOf, type MeetingsView, type StaffCall } from '@/features/meetings/words';
import { DOCUMENT_KINDS, DOCUMENT_STAFF, DOCUMENT_TONE, type ShopDocument } from '@/features/shop/documents';
import { METHOD, PROVINCES } from '@/features/shop/labels';
import type { ShopAgreement, ShopFees as MyFees } from '@/server/fulfilment';
import type { DAct, DBlock, DRow } from '@/features/mobile/desk';
import { longDay } from '@/lib/clock';
import { env } from '../../env';
import { act, closed, count, input, join, read, row, text, tone, when, whenEnd, type Builder, type Staff } from './kit';

// Agreements and fees (0234), the papers of a print shop (0235), print shops to write to (0236), calls and calendar (0237): each
// desk reads what the site's page reads.
const UUID = /^[0-9a-f-]{36}$/;
const buttons = (...acts: Array<DAct | false | null | undefined>): DBlock[] => { const a = acts.filter((x): x is DAct => !!x); return a.length ? [{ t: 'buttons', acts: a }] : []; };

// ---- agreements and fees (src/app/admin/agreements/page.tsx)
export const agreements: Builder = async ({ staff, path }) => {
  const [rows, f] = await Promise.all([read<AgreementRow[]>(staff, 'admin_read', 'agreements'), read<ShopFees>(staff, 'admin_read', 'shop_fees')]);
  if (!rows || !f) return closed(path, 'Agreements and fees');
  const plan = (what: 'platform_fee' | 'payout_days', label: string, more: DAct['inputs'], value: string) => act('shop_fee_act', label, { fields: { do: 'plan', what }, done: 'Planned. The shops are told.', confirm: 'Each shop it is about gets an email now. Go on?', quiet: true,
    inputs: [...(more ?? []), input('value', value, { kind: 'number', required: true }), input('starts_on', 'Starts on', { kind: 'date', value: f.first_day }), input('note', 'Why (they read it, optional)', { max: 400 })] });
  return { path, title: 'Agreements and fees', purpose: 'Change a text or a fee here. Print shops are told before it counts.', live: ['agreements', 'stores', 'fulfilment'], up: '/admin', blocks: [
    { t: 'list', empty: '', rows: rows.map((r) => row(r.kind, r.title, { detail: `${r.about} Version ${r.version}, ${whenEnd(r.published_at)}${r.waiting ? ` ${count(r.waiting, 'shop')} not signed yet.` : ''}`, path: `/admin/agreements/${r.kind}`, badge: r.draft ? { text: 'Draft to publish', tone: 'warn' } : undefined })) },
    { t: 'card', title: 'Change a fee', blocks: [
      text(`The platform fee is ${f.platform_fee}% for a new store. A payout is sent ${count(f.payout_days, 'day')} after a job ships. A higher fee or a longer wait starts ${f.notice_days} days later or more; a lower one may start today.`),
      text('The days to a payout are in the agreement each shop signed. With more days a shop keeps the days it signed for until it signs again.', true),
      ...buttons(plan('platform_fee', 'Plan the fee', [{ name: 'store_id', label: 'For', kind: 'select', value: '', options: [{ value: '', label: `Each store on ${f.platform_fee}%, and new stores` }, ...f.stores.map((s) => ({ value: s.id, label: `${s.name}, ${s.fee}% now` }))] }], 'New fee (%)'), plan('payout_days', 'Plan the days', [], 'New days from shipped to paid'))] },
    { t: 'list', title: 'Changes', empty: 'No change planned or made yet.', rows: f.changes.map((c) => row(c.id, `${FEE_NAME[c.what]}: ${c.was} to ${c.value}`, {
      detail: join(c.what === 'platform_fee' ? c.store ?? 'Each store on the old fee' : null, `${c.state === 'started' ? 'started' : c.state === 'planned' ? 'starts' : 'was to start'} ${longDay(c.starts_on)}`, `${count(c.told, 'shop')} told`, c.note), badge: { text: c.state === 'planned' ? 'Planned' : c.state === 'started' ? 'Started' : 'Called off', tone: c.state === 'planned' ? 'warn' : c.state === 'started' ? 'ok' : 'accent' },
      acts: c.state === 'planned' ? [act('shop_fee_act', 'Call it off', { fields: { do: 'cancel', id: c.id }, quiet: true, confirm: 'The shops are told that nothing changes. Call it off?', done: 'Called off.' })] : undefined })) }] };
};

// ---- one agreement (src/app/admin/agreements/[kind]/page.tsx)
export const agreementText: Builder = async ({ staff, path, segs }) => {
  const kind = segs[0]!;
  const a = /^[a-z_]{3,40}$/.test(kind) ? await read<AgreementPage>(staff, 'admin_read', 'agreement', { kind }) : null;
  if (!a) return null;
  const now = a.versions[0]!, d = a.draft, by = d?.sign_by ?? a.first_day, wrong = d && fieldsWrong(a.fields, d.body), sample = d && sampleBlocks(a.fields, d.body), same = d?.body === now.body && d?.title === now.title;
  const back = wrong ? [...wrong.missing.map((f) => token(f.name)), ...wrong.unknown.map((u) => `${token(u)} (no such field)`)] : [];
  return { path, title: now.title, kicker: `Version ${now.version} is in use`, purpose: `${a.about} What is signed never changes.`, up: '/admin/agreements', blocks: [
    ...(a.waiting?.length ? [{ t: 'list' as const, title: 'Not signed yet', empty: '', rows: a.waiting.map((w) => row(w.shop_id, w.name, { detail: `${w.late ? 'Was due' : 'By'} ${longDay(w.sign_by)}`, badge: w.late ? { text: 'Late', tone: 'bad' as const } : undefined, path: `/staff/print-shops/${w.shop_id}` })) }] : []),
    { t: 'card', title: d ? 'Draft' : 'Write the next version', blocks: [
      text(d ? `Saved ${when(d.saved_at)}${d.saved_by ? ` by ${d.saved_by}` : ''}. Nobody sees it until you publish it.` : 'The published text is filled in to start from.', true),
      text(`Each of these must stand in the text: ${a.fields.map((f) => `${token(f.name)} for ${f.label.toLowerCase()}`).join(', ')}.`),
      ...buttons(act('agreement_act', d ? 'Change the draft' : 'Write a draft', { fields: { kind, do: 'save' }, done: 'Saved.', quiet: !!d, inputs: [input('title', 'Title', { required: true, max: 160, value: d?.title ?? now.title }), input('body', 'Text', { kind: 'long', required: true, max: 60_000, value: d?.body ?? now.body }),
        input('summary', a.shops ? 'What changed (each shop reads it)' : 'What changed (optional)', { kind: 'long', max: 600, value: d?.summary ?? '' }), ...(a.shops ? [input('sign_by', 'Shops sign by', { kind: 'date', value: by })] : [])] }),
      d && act('agreement_act', 'Throw the draft away', { fields: { kind, do: 'discard' }, quiet: true, confirm: 'Throw this draft away? The published text stays.', done: 'Gone.' }))] },
    ...(d ? [{ t: 'card' as const, title: 'How it reads', blocks: [text('With a made-up signer.', true), ...(sample ? [{ t: 'page' as const, blocks: sample.filter((b) => b.t !== 'title').map((b) => b.t === 'h' ? { t: 'h' as const, level: 2 as const, text: b.text } : b.t === 'li' ? { t: 'list' as const, ordered: false, items: [[{ text: b.text }]] } : { t: 'p' as const, runs: [{ text: b.text }] }) }] : [])] } satisfies DBlock,
      same ? text('The draft is the same as the published text.') : back.length ? text(`Before you publish, put back: ${back.join(', ')}.`, false, 'bad') : { t: 'card' as const, title: 'Publish it', tone: 'next' as const, blocks: [
        text(a.shops ? (a.shops.length ? `${count(a.shops.length, 'shop')} signed before and ${a.shops.length === 1 ? 'is' : 'are'} asked by email to sign by ${longDay(by)}: ${a.shops.join(', ')}. What they signed holds until then, and no job stops.` : 'No shop has signed one yet, so nobody is emailed.') : 'The next one sent uses it. What is open or signed keeps its own text.'),
        ...buttons(act('agreement_act', `Publish version ${now.version + 1}`, { fields: { kind, do: 'publish', seal: d.seal }, confirm: a.shops?.length ? `Publish it and email ${count(a.shops.length, 'shop')} now?` : 'Publish this text?', done: 'Published.' }))] }] : []),
    { t: 'list', title: 'Versions', empty: '', rows: a.versions.map((v) => row(String(v.version), `Version ${v.version}`, { detail: join(when(v.published_at), v.published_by, `signed ${v.signed} ${v.signed === 1 ? 'time' : 'times'}`, v.summary) })) }] };
};

// ---- on the page of a print shop: its agreement, its fees and its papers
export function shopTerms(staff: Staff, s: { id: string; agreement: ShopAgreement; fees: MyFees }): DBlock {
  const w = s.agreement.waiting, signed = s.agreement.signed;
  return { t: 'card', title: 'Agreement and fees', blocks: [
    ...(w ? [text(`${w.late ? `Version ${w.version} was due on ${longDay(w.sign_by)}.` : `Asked to sign version ${w.version} by ${longDay(w.sign_by)}.`} ${w.reminders ? `${count(w.reminders, 'reminder')} sent. ` : ''}What they signed before holds.`, false, w.late ? 'bad' : 'warn')] : []),
    { t: 'kv', rows: [['Signed', signed ? `Version ${signed.version}, ${when(signed.at)}` : 'Not yet'], ...(signed ? [['Signed by', signed.name ?? '']] : []), ['Payout', `${count(s.fees.payout_days, 'day')} after a job ships`], ...(s.fees.platform_fee === null ? [] : [['Store fee', `${s.fees.platform_fee}%`]])] },
    ...s.fees.changes.map((c) => text(`${c.what === 'platform_fee' ? 'Store fee' : 'Payout'}: ${c.was} to ${c.value} from ${longDay(c.starts_on)}. They are told.`)),
    { t: 'links', items: [...(staff.role !== 'sales' && staff.role !== 'support' && signed?.document_id ? [{ label: 'See the signed copy', file: 'shop_agreement', query: { id: s.id } }] : []), ...(staff.role === 'admin' ? [{ label: 'Change the text or a fee', path: '/admin/agreements' }] : [])] }] };
}
export function shopPapers(shop: { id: string; status: string }, items: ShopDocument[] | null): DBlock[] {
  if (!items) return [];
  const rows = [...items].sort((a, b) => Number(b.status === 'review') - Number(a.status === 'review') || Number(a.status === 'replaced') - Number(b.status === 'replaced'));
  return [{ t: 'card', title: 'Documents', blocks: [
    { t: 'list', empty: 'None yet.', rows: rows.map((d) => row(d.id, d.title, { detail: join(d.sent_at ? `Sent ${when(d.sent_at)}` : `Asked for ${when(d.created_at)}`, d.expires_on ? `${d.status === 'ended' ? 'ended' : 'ends'} ${longDay(d.expires_on)}` : null, d.status === 'returned' ? d.reason : null, d.decided_by ? `${d.decided_by} decided` : null), badge: { text: DOCUMENT_STAFF[d.status], tone: tone(DOCUMENT_TONE[d.status]) },
      acts: d.status === 'review' ? [act('print_shop_document_act', 'Approve', { fields: { do: 'approve', id: d.id }, done: 'Approved. The shop is told.', inputs: [input('expires_on', 'It ends on (as the file says)', { kind: 'date', value: d.expires_on ?? '' })] }), act('print_shop_document_act', 'Send it back', { fields: { do: 'return', id: d.id }, quiet: true, done: 'Sent back.', inputs: [input('reason', 'What is wrong (the shop reads it)', { required: true, max: 500 })] })]
        : d.status === 'asked' ? [act('print_shop_document_act', 'Do not ask any more', { fields: { do: 'take_back', id: d.id }, quiet: true, done: 'Taken back.' })] : undefined })) },
    { t: 'links', items: rows.filter((d) => d.file).map((d) => ({ label: `Open the file: ${d.title}${d.sent_at ? `, ${when(d.sent_at)}` : ''}`, file: 'shop_document', query: { id: d.id } })) },
    ...(['approved', 'active', 'paused'].includes(shop.status) ? buttons(act('print_shop_document_act', 'Ask for a document', { fields: { do: 'ask', shop_id: shop.id }, quiet: true, done: 'Asked by email.', inputs: [{ name: 'kind', label: 'What you need', kind: 'select', required: true, value: 'insurance', options: Object.entries(DOCUMENT_KINDS).map(([value, label]) => ({ value, label })) }, input('title', 'Its name (for another document)', { max: 120 }), input('note', 'What to look for (optional)', { max: 500 })] })) : [])] }];
}

// ---- print shops to write to (src/app/staff/prospects)
const FILTERS: ProspectStatus[] = ['new', 'written', 'answered', 'applied', 'stopped'];
const prospectInputs = (x?: Prospect): DAct['inputs'] => [
  input('name', 'Print shop', { required: true, max: 120, value: x?.name }), input('city', 'City', { max: 80, value: x?.city ?? '' }), { name: 'province', label: 'Province', kind: 'select', value: x?.province ?? '', options: [{ value: '', label: 'Not known' }, ...PROVINCES.map((p) => ({ value: p, label: p }))] },
  input('email', 'Email the shop publishes', { kind: 'email', required: true, value: x?.email }), input('email_source', 'Web page where it is published', { required: true, max: 300, value: x?.email_source, hint: 'https://' }), input('relevance', 'Why our email is about their work', { required: true, max: 300, value: x?.relevance }),
  input('phone', 'Phone (optional)', { max: 40, value: x?.phone ?? '' }), ...Object.entries(METHOD).map(([k, l]) => input(`m_${k}`, l, { kind: 'check', value: x?.methods.includes(k) ? 'true' : '' })), input('notes', 'Notes (optional)', { kind: 'long', max: 2000, value: x?.notes ?? '' }),
  input('published_ok', 'I saw the address on that page. The page is for the public and does not say that they want no such email.', { kind: 'check', required: true, value: x ? 'true' : '' })];
export const prospects: Builder = async ({ staff, path, query }) => {
  const at = FILTERS.find((f) => f === query.get('status')) ?? '';
  const r = await read<ProspectList>(staff, 'staff_read', 'prospects', { status: at, q: query.get('q') ?? '' });
  if (!r) return closed(path, 'Find print shops');
  return { path, title: 'Find print shops', purpose: 'Write to one shop at a time, and follow up once. Nothing goes out by itself.', live: ['prospects'], up: '/staff',
    chips: [{ label: 'All', path: '/staff/prospects', on: at === '' }, ...FILTERS.map((f) => ({ label: `${PROSPECT_STATUS[f]} (${r.counts[f] ?? 0})`, path: `/staff/prospects?status=${f}`, on: f === at }))],
    blocks: [...buttons(act('prospect_act', 'Add a print shop', { fields: { do: 'save' }, done: 'Saved.', inputs: prospectInputs() })), text(LAW, true),
      { t: 'list', search: true, empty: at ? 'None here.' : 'No print shop on the list yet. Add the first one above.', rows: r.rows.map((x) => row(x.id, x.name, { detail: join(x.city, x.province, x.last_at ? `last email ${when(x.last_at)}` : null, x.follow && 'a follow-up is possible'), badge: { text: PROSPECT_STATUS[x.status], tone: tone(PROSPECT_TONE[x.status]) }, path: `/staff/prospects/${x.id}` })) }] };
};
export const prospect: Builder = async ({ staff, path, segs }) => {
  const x = UUID.test(segs[0]!) ? await read<Prospect>(staff, 'staff_read', 'prospect', { id: segs[0] }) : null;
  if (!x) return null;
  const draft = x.subject !== null && x.body !== null;
  return { path, title: x.name, kicker: PROSPECT_STATUS[x.status], live: ['prospects'], up: '/staff/prospects', blocks: [
    ...(x.why ? [text(x.why)] : []), ...(x.shop_id ? [{ t: 'links' as const, items: [{ label: 'Open the print shop', path: `/staff/print-shops/${x.shop_id}` }] }] : []),
    { t: 'card', title: x.next.n === 2 ? 'One follow-up' : x.next.n === 1 ? 'Write to them' : 'Email', tone: x.next.n ? 'next' : undefined, blocks: x.next.n === null ? [text(x.next.why ?? '')] : [
      text(LAW, true),
      ...(draft ? [text(`This is what ${x.name} gets.`), { t: 'kv' as const, rows: [['To', x.email], ['Subject', x.subject!]] }, ...x.body!.split(/\n+/).filter(Boolean).map((l) => text(l)), text(`${x.mailing_address}. Unsubscribe with one tap.`, true)] : []),
      ...buttons(draft && act('prospect_act', x.next.n === 2 ? 'Send the follow-up' : 'Send this email', { fields: { do: 'send', id: x.id, seal: x.seal ?? '' }, confirm: `Send this to ${x.name} now?`, done: 'On its way.' }),
        act('prospect_act', draft ? 'Change the text' : 'See how it reads', { fields: { do: 'draft', id: x.id }, quiet: draft, done: 'Read it here, then send it.', inputs: [input('subject', 'Subject', { required: true, max: 150, value: x.subject ?? x.template?.subject }), input('body', 'Email', { kind: 'long', required: true, max: 4000, value: x.body ?? x.template?.body })] }))] },
    ...(x.messages.length ? [{ t: 'thread' as const, title: 'Sent', lines: x.messages.map((m) => ({ who: join(m.by, MAIL_STATE[m.state] ?? m.state), text: `${m.subject}\n\n${m.body}`, at: when(m.at), mine: true })) }] : []),
    { t: 'card', title: 'Details', blocks: [{ t: 'kv', rows: [['Email', x.email], ['Found on', x.email_source], ['Why it is about their work', x.relevance], ['Phone', x.phone ?? ''], ['Where', join(x.city, x.province)], ['Prints with', x.methods.map((m) => METHOD[m] ?? m).join(', ')], ['Notes', x.notes ?? ''], ['Added by', x.added_by ?? '']].filter((r) => r[1]) },
      ...buttons(act('prospect_act', 'Change the details', { fields: { do: 'save', id: x.id }, quiet: true, done: 'Saved.', inputs: prospectInputs(x) }),
        ['new', 'written', 'followed_up'].includes(x.status) && act('prospect_act', 'They answered', { fields: { do: 'answered', id: x.id }, quiet: true, done: 'Saved.' }),
        x.status === 'not_a_fit' && act('prospect_act', 'Open it again', { fields: { do: 'open', id: x.id }, quiet: true, done: 'Open again.' }),
        ['new', 'written', 'followed_up', 'answered'].includes(x.status) && act('prospect_act', 'Close it', { fields: { do: 'close', id: x.id }, quiet: true, done: 'Closed.', inputs: [input('why', 'Why (optional)', { max: 300 }), input('stop', 'They asked us to stop: no email to them any more', { kind: 'check' })] }))] }] };
};

// ---- calls and calendar (src/app/staff/meetings/page.tsx)
const times = (now?: string) => { const t = Array.from({ length: 33 }, (_, i) => `${String(6 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`); return [{ value: '', label: 'No calls' }, ...(now && !t.includes(now) ? [...t, now].sort() : t).map((x) => ({ value: x, label: x }))]; };
export const meetings: Builder = async ({ staff, path }) => {
  const v = (await read<MeetingsView>(staff, 'staff_read', 'meetings'))!;
  const line = (c: StaffCall): DRow => row(c.id, c.who, { path: c.url, badge: { text: CALL_STATE[c.state], tone: c.state === 'booked' ? 'ok' : 'accent' },
    detail: join(c.when, c.topic, `call ${c.phone}`, !c.mine && `with ${c.with}`, c.note && `they wrote: ${c.note}`, c.state === 'cancelled' && `${c.by === 'visitor' ? 'they' : 'we'} cancelled${c.why ? `: ${c.why}` : ''}`, c.state === 'booked' && c.left && `${c.with} does not work here any more`),
    acts: c.state !== 'booked' ? undefined : [...(c.left ? [act('meeting_act', 'Take this call', { fields: { do: 'take', id: c.id }, done: 'It is yours.' })] : []), ...(c.mine || staff.role === 'admin' ? [act('meeting_act', 'Cancel the call', { fields: { do: 'cancel', id: c.id }, quiet: true, done: 'Cancelled.', inputs: [input('why', 'Why (they read it)', { required: true, max: 300 })] })] : [])] });
  const next = v.calls.filter((c) => c.state === 'booked'), rest = v.calls.filter((c) => c.state !== 'booked'), feed = v.feed && `${env.origin}/calendar/${v.feed}`;
  return { path, title: 'Calls and calendar', purpose: 'People pick a time from your hours. Send them the link from a lead or a print shop.', live: ['meetings'], up: '/staff', blocks: [
    { t: 'list', title: 'Next calls', empty: 'No call is booked.', rows: next.map(line) },
    { t: 'card', title: 'Your hours', blocks: [text(`${hoursWords(v)} Toronto time.`), { t: 'kv', rows: DAYS.map((d, i) => [d, v.hours[i + 1] ? `${v.hours[i + 1]!.from} to ${v.hours[i + 1]!.to}` : 'No calls']) },
      ...buttons(act('meeting_act', 'Set your hours', { fields: { do: 'hours' }, done: 'Saved.', inputs: DAYS.flatMap((d, i) => (['from', 'to'] as const).map((k) => ({ name: `${k}_${i + 1}`, label: `${d} ${k}`, kind: 'select' as const, value: v.hours[i + 1]?.[k] ?? '', options: times(v.hours[i + 1]?.[k]) }))) }), act('meeting_act', 'I am away', { fields: { do: 'off' }, quiet: true, done: 'Saved.', inputs: [input('day', 'Day', { kind: 'date', required: true })] })),
      ...(v.days_off.length ? [{ t: 'list' as const, title: 'Days you are away', empty: '', rows: v.days_off.map((d) => row(d, longDay(d), { acts: [act('meeting_act', 'Open it again', { fields: { do: 'on', day: d }, quiet: true, done: 'Open.' })] })) }] : [])] },
    { t: 'card', title: 'Your calendar', blocks: [text('One private address for the calendar of your phone, Google Calendar or Outlook. It holds your calls and the days you follow up or ship. Anyone with the address can read it, so keep it to yourself.'),
      ...(feed ? [{ t: 'links' as const, items: [{ label: 'Add it to this phone', url: feed.replace(/^https?:/, 'webcal:') }] }, text(feed, true)] : []),
      ...buttons(act('meeting_act', feed ? 'Make a new address' : 'Make my address', { fields: { do: 'feed_new' }, quiet: !!feed, confirm: feed ? 'The old address stops working. Make a new one?' : undefined, done: 'Ready.' }), feed ? act('meeting_act', 'Turn it off', { fields: { do: 'feed_off' }, quiet: true, confirm: 'Your calendar stops getting your calls. Turn it off?', done: 'Off.' }) : null)] },
    ...(rest.length ? [{ t: 'list' as const, title: 'Earlier', empty: '', rows: rest.map(line) }] : [])] };
};
/** On a lead and on a print shop: the link to pick a time, and what came of it (src/features/meetings/MeetingCard.tsx). */
export async function meetingBlocks(staff: Staff, about: { lead_id: string } | { shop_id: string }, topic: string): Promise<DBlock[]> {
  const m = await read<MeetingOf>(staff, 'staff_read', 'meeting_of', about);
  if (!m) return [];
  const call = m.link?.call;
  return [{ t: 'card', title: 'Call by appointment', blocks: [
    ...(m.link ? [text(call ? `${CALL_STATE[call.state]}: ${call.when}, with ${m.link.with}.` : m.link.open ? `${m.link.mine ? 'Your' : `${m.link.with}'s`} link went out ${whenEnd(m.link.sent_at)} They have not picked a time yet.` : 'The last link ended and no time was picked.')] : []),
    ...(call ? [{ t: 'links' as const, items: [{ label: 'Open the call', path: `/staff/meetings?on=${call.id}` }] }] : []),
    ...(call?.state === 'booked' ? [] : m.hours_set ? buttons(act('meeting_act', 'Email a link to pick a time', { fields: { do: 'invite', ...about }, quiet: true, done: 'Sent.', inputs: [input('topic', 'What the call is about (they read it)', { required: true, max: 120, value: topic })] }))
      : [text('Set your hours first, then send a link here.', true), { t: 'links' as const, items: [{ label: 'Calls and calendar', path: '/staff/meetings' }] }])] }];
}
