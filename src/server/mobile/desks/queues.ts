import 'server-only';
import { ACTION_WORDS, SOCIAL_EMPTY, SOCIAL_INTRO, STATE_WORDS, channelName, dayName, formatName, monthName, planSummary, postActions, type SocialPlan, type SocialPost } from '@almash/kit/social/model';
import { placeOf } from '@almash/kit/live-map';
import { JOB_ISSUE, PAYOUT_STATUS } from '@/features/shop/labels';
import { planState, type PlanStore } from '@/features/shop/plan-words';
import { STATUS_LABEL } from '@/features/orders/OrderSummary';
import { call } from '@/server/db';
import type { DAct, DBlock } from '@/features/mobile/desk';
import { liveMap } from '../../live-map';
import type { Builder } from './kit';
import { act, cad, closed, count, input, join, read, row, text, tone, when, whenEnd, words } from './kit';

// Staff pages that are lists with a few actions: orders, invoices, payouts, stores, blanks, social, listings, evidence,
// data checks, reports, visitors. Each cites the site page it follows (src/app/staff/<name>/page.tsx).
const STATUS_TONE = (s: string) => tone(s);

// ---- orders
interface OrderRow { id: string; number: string; status: string; customer_name: string; total_cents: number; created_at: string; paid_at: string | null; speed_tier: string; pieces: number; expected_to: string | null }
const ORDER_FILTERS = ['', 'paid', 'in_production', 'shipped', 'delivered', 'new', 'cancelled', 'refunded'];
const STEPS = [['proof', 'Proof to send'], ['customer', 'With the customer'], ['ready', 'Ready to print'], ['in_production', 'In production'], ['shipped', 'Shipped']] as const;
interface BoardRow { id: string; number: string; customer_name: string; step: string; speed_tier: string; expected_to: string | null; pieces: number; issue: string | null; late: boolean; changes: boolean; print_by: string | null; print_late: boolean }
export const orders: Builder = async ({ staff, path, query }) => {
  const board = query.get('view') === 'board', mayMove = staff.role === 'admin' || staff.role === 'production';
  const status = ORDER_FILTERS.includes(query.get('status') ?? '') ? (query.get('status') ?? '') : '';
  const chips = [{ label: 'By step', path: '/staff/orders?view=board', on: board }, ...ORDER_FILTERS.map((f) => ({ label: f ? STATUS_LABEL[f]! : 'All paid', path: f ? `/staff/orders?status=${f}` : '/staff/orders', on: !board && f === status }))];
  if (board) {
    const { rows } = (await read<{ rows: BoardRow[] }>(staff, 'staff_read', 'orders_board'))!;
    return { path, title: 'Orders', purpose: 'Each order at the step it waits on. Late and rush orders come first.', live: ['orders', 'fulfilment'], up: '/staff', chips, blocks: STEPS.map(([k, t]): DBlock => { const list = rows.filter((o) => o.step === k); return { t: 'list', title: `${t} (${list.length})`, empty: 'Nothing here.', rows: list.map((o) => row(o.id, `${o.number}${o.speed_tier === 'rush' ? ' (Rush)' : ''}`, {
      detail: join(o.customer_name, `${o.pieces} ${o.pieces === 1 ? 'piece' : 'pieces'}`, o.expected_to && k !== 'shipped' ? `due ${o.expected_to}` : null, o.print_by ? `${o.print_late ? 'printing should have started' : 'print by'} ${o.print_by}` : null, o.changes ? 'the customer asked for changes' : null, o.issue ? (JOB_ISSUE[o.issue] ?? words(o.issue)) : null), badge: o.late || o.print_late ? { text: 'Late', tone: 'bad' } : undefined, path: `/staff/orders/${o.id}`,
      acts: mayMove && k === 'ready' ? [act('order_status', 'Into production', { fields: { id: o.id, status: 'in_production' }, done: 'Order is now in production.', quiet: true })] : mayMove && k === 'shipped' ? [act('order_status', 'Delivered', { fields: { id: o.id, status: 'delivered' }, done: 'Order is now delivered.', quiet: true })] : undefined })) }; }) };
  }
  const r = (await read<{ rows: OrderRow[] }>(staff, 'staff_read', 'orders', { status }))!;
  return {
    path, title: 'Orders', purpose: 'Newest first.', live: ['orders'], up: '/staff',
    chips,
    blocks: [{ t: 'list', search: true, empty: 'No orders here yet.', rows: r.rows.map((o) => row(o.id, `${o.number}${o.speed_tier === 'rush' ? ' (Rush)' : ''}`, {
      detail: `${o.customer_name}, ${count(o.pieces ?? 0, 'piece')}, placed ${when(o.created_at)}`, trailing: cad(o.total_cents), badge: { text: STATUS_LABEL[o.status] ?? o.status, tone: STATUS_TONE(o.status) }, path: `/staff/orders/${o.id}` })) }]
  };
};

// ---- invoices
interface InvRow { id: string; number: string; name: string; email: string; status: string; date: string; total_cents: number; paid_cents: number; refunded_cents: number; balance_cents: number }
export const invoices: Builder = async ({ staff, path, query }) => {
  const show = ['all', 'owing', 'paid'].includes(query.get('show') ?? '') ? query.get('show')! : 'all';
  const q = (query.get('q') ?? '').slice(0, 80);
  const d = await read<{ owing_count: number; owing_cents: number; rows: InvRow[] }>(staff, 'staff_read', 'invoices', { show, q });
  if (!d) return { path, title: 'Invoices', blocks: [text('Invoices are for Admin, Finance, Sales and Support.', true)] };
  const keep = q ? `&q=${encodeURIComponent(q)}` : '';
  return {
    path, title: 'Invoices', purpose: 'Every invoice with what is still owed, newest first. Open the PDF, or the order to take a payment.', live: ['orders'], up: '/staff',
    chips: ['all', 'owing', 'paid'].map((f) => ({ label: f, path: `/staff/invoices?show=${f}${keep}`, on: f === show })),
    blocks: [
      { t: 'tiles', items: [{ k: 'Owing', v: String(d.owing_count), sub: cad(d.owing_cents), path: '/staff/invoices?show=owing', warn: d.owing_count > 0 }, { k: 'Showing', v: String(d.rows.length), sub: 'up to 200' }] },
      { t: 'list', search: true, empty: 'No invoices here yet.', rows: d.rows.map((r) => row(r.id, r.number, {
        detail: `${r.name}, ${r.email}. ${whenEnd(r.date)} Total ${cad(r.total_cents)}, paid ${cad(r.paid_cents)}, owing ${cad(r.balance_cents)}`, trailing: cad(r.balance_cents), badge: { text: words(r.status), tone: r.balance_cents > 0 ? 'bad' : tone(r.status) }, path: `/staff/orders/${r.id}` })) },
      { t: 'links', items: d.rows.slice(0, 20).map((r) => ({ label: `Invoice PDF ${r.number}`, file: `order_invoice`, query: { id: r.id } })) }
    ]
  };
};

// ---- payouts to print shops
interface Payout { id: string; reference: string; amount_cents: number; status: string; eligible_at: string; sent_at: string | null; transfer_id: string | null; error: string | null; hold_reason: string | null; shop_name: string; shop_id: string; account_ready: boolean }
export const payouts: Builder = async ({ staff, path }) => {
  const rows = await read<Payout[]>(staff, 'staff_read', 'shop_payouts');
  if (!rows) return { path, title: 'Shop payouts', blocks: [text('This page is for Finance and Admin.', true)] };
  return {
    path, title: 'Shop payouts', purpose: "Scheduled when a job ships, sent after the hold days to the shop's payout account. Hold one while a complaint is open.", live: ['fulfilment'], up: '/staff',
    blocks: [{ t: 'list', search: true, empty: 'No payouts yet.', rows: rows.map((p) => row(p.id, `${p.reference}, ${p.shop_name}`, {
      detail: join(p.sent_at ? `Sent ${when(p.sent_at)}` : `From ${when(p.eligible_at)}`, !p.account_ready && 'Payout account not ready', p.error, p.hold_reason), trailing: cad(p.amount_cents),
      badge: { text: PAYOUT_STATUS[p.status] ?? p.status, tone: tone(p.status) }, path: `/staff/print-shops/${p.shop_id}`,
      acts: [
        ...(['pending', 'failed'].includes(p.status) ? [act('shop_payout_hold', 'Hold', { fields: { id: p.id, hold: 'true' }, inputs: [input('reason', 'Why')], done: 'On hold.', quiet: true, money: true })] : []),
        ...(['held', 'failed'].includes(p.status) ? [act('shop_payout_hold', p.status === 'failed' ? 'Try again' : 'Release', { fields: { id: p.id, hold: 'false' }, done: 'Scheduled.', quiet: true, money: true })] : [])] })) }]
  };
};

// ---- stores
interface Store extends Pick<PlanStore, 'old_plan' | 'plans'> { id: string; slug: string; name: string; origin: string; shop_name: string | null; print_shop_id: string | null; platform_fee_pct: number; markup_pct: number; is_active: boolean; custom_domain: string | null; domain_status: string; domain_live: boolean; domain_sub_status: string | null; orders: number; sales_cents: number }
export const stores: Builder = async ({ staff, path }) => {
  const rows = (await read<Store[]>(staff, 'staff_read', 'stores'))!, price = (await call<{ domain_price_cents: number }>('setting', 'white_label')).domain_price_cents;
  const admin = staff.role === 'admin';
  return {
    path, title: 'Shop stores', purpose: "Each print shop's own branded store. Orders there go to that shop; Zillions keeps the platform fee and the blanks cost.", up: '/staff',
    blocks: [{ t: 'card', title: 'Pro plan', blocks: [
      text(`Pro opens a store on the shop's own web address, for ${cad(price)} a month. A new price is for shops that choose Pro from then on: a plan that runs keeps its price.`, true),
      ...(admin ? [{ t: 'form', act: act('shop_plan_price', 'Save the price', { inputs: [input('price', 'Price a month, in dollars', { required: true, value: (price / 100).toFixed(2) })], done: 'Saved.', quiet: true }) } satisfies DBlock] : [])] },
      { t: 'list', search: true, empty: 'No store yet. A print shop opens one from its portal.', rows: rows.map((s) => row(s.id, `${s.name}${s.is_active ? '' : ' (Off)'}`, {
      detail: join(s.shop_name ?? 'No shop', `${count(s.orders, 'order')}, ${cad(s.sales_cents)}`, `${s.platform_fee_pct}% fee, ${s.markup_pct}% markup`, s.custom_domain ? `${s.custom_domain}: ${s.domain_live ? 'served' : 'not served'}` : 'Free address only', planState(s)),
      badge: s.custom_domain ? { text: words(s.domain_status), tone: tone(s.domain_status) } : undefined, path: s.print_shop_id ? `/staff/print-shops/${s.print_shop_id}` : undefined,
      acts: admin ? [
        act('store_set', 'Set fee', { fields: { id: s.id }, inputs: [input('platform_fee_pct', 'Platform fee percent', { kind: 'number', required: true, value: String(s.platform_fee_pct) })], done: 'Saved.', quiet: true }),
        act('store_set', s.is_active ? 'Switch off' : 'Switch on', { fields: { id: s.id, is_active: String(!s.is_active) }, done: 'Saved.', quiet: true, confirm: s.is_active ? 'Switch this store off?' : undefined }),
        ...(s.custom_domain && s.domain_status !== 'verified' ? [act('store_set', 'Mark domain verified', { fields: { id: s.id, verify_domain: 'true' }, done: 'Verified.', quiet: true })] : []),
        ...(!s.old_plan && s.plans.subscription?.source !== 'granted' ? [act('store_set', 'Include Pro free', { fields: { id: s.id, include_domain: 'true' }, done: 'Included.', quiet: true, confirm: s.plans.subscription ? 'This shop pays for Pro. Its paid plan ends now and nothing more is charged. Include Pro free?' : undefined })] : []),
        ...(s.plans.subscription?.source === 'granted' ? [act('store_set', 'Stop including Pro', { fields: { id: s.id, include_domain: 'false' }, done: 'The store is on Free now.', quiet: true, confirm: 'The store goes back to its free address now. Stop including Pro?' })] : [])] : undefined })) }]
  };
};

// ---- blanks providers (the CSV import is a file upload: see uploads)
interface Provider { id: string; code: string; name: string; order_email: string; contact_name: string | null; phone: string | null; feed: string; api_kind: string | null; lead_days: number; active: boolean; skus: number; in_stock: number; stock_at: string | null }
export const blanks: Builder = async ({ staff, path }) => {
  const rows = (await read<Provider[]>(staff, 'staff_read', 'providers'))!;
  const admin = staff.role === 'admin';
  const blocks: DBlock[] = rows.length === 0 ? [text('No provider yet. Add the first one below.')] : rows.map((p): DBlock => ({ t: 'card', title: `${p.name}${p.active ? '' : ' (off)'}`, blocks: [
    text(`${count(p.skus, 'item')}, ${p.in_stock} in stock or confirmed per order. Orders go to ${p.order_email}. Ships in about ${count(p.lead_days, 'day')}.${p.stock_at ? ` Stock from ${whenEnd(p.stock_at)}` : ''}${p.api_kind ? ` Feed: ${p.api_kind}.` : ''}`),
    ...(admin ? [{ t: 'buttons' as const, acts: [
      act('provider_save', 'Save', { fields: { id: p.id }, quiet: true, done: 'Saved.', inputs: [input('order_email', 'Order email', { kind: 'email', value: p.order_email }), input('lead_days', 'Days to ship', { kind: 'number', value: String(p.lead_days) }),
        { name: 'active', label: 'In use', kind: 'select', value: String(p.active), options: [{ value: 'true', label: 'Yes' }, { value: 'false', label: 'No' }] }] }),
      act('skus_import', 'Import the catalogue file', { fields: { provider_id: p.id }, inputs: [input('file', `Catalogue file for ${p.name} (CSV)`, { kind: 'file', hint: 'csv', required: true }), input('replace', 'Turn off items not in the file', { kind: 'check' })] })] }] : [])] }));
  if (admin) blocks.push({ t: 'card', title: 'Add a provider', blocks: [{ t: 'form', act: act('provider_save', 'Add the provider', { done: 'Added.', inputs: [input('name', 'Name', { required: true }), input('code', 'Short code', { required: true, hint: 'lower case letters, digits, dashes' }), input('order_email', 'Order email', { kind: 'email', required: true }), input('lead_days', 'Days to ship', { kind: 'number', value: '3' })] }) }] });
  return { path, title: 'Blanks providers', purpose: "Each provider's catalogue: style, colour, size, cost and stock. Import their CSV after each price or stock update; a stock column left blank means they confirm each order.", up: '/staff', blocks };
};

// ---- social (almash REQ-008): the kit's words and rules (REQ-078, @almash/kit/social/model), as the site's page
export const social: Builder = async ({ staff, path, query }) => {
  const month = query.get('month') ?? '';
  const v = await read<Omit<SocialPlan, 'rows'> & { rows: Array<SocialPost & { note: string | null }> }>(staff, 'staff_read', 'social', /^\d{4}-\d{2}-01$/.test(month) ? { month } : {});
  if (!v) return closed(path, 'Content calendar');
  const drafts = v.rows.filter((r) => r.status === 'draft');
  return {
    path, title: 'Content calendar', purpose: SOCIAL_INTRO, up: '/staff',
    chips: [{ label: monthName(v.month), path: `/staff/social?month=${v.month}`, on: true }, ...v.months.filter((m) => m !== v.month).map((m) => ({ label: monthName(m), path: `/staff/social?month=${m}` }))],
    blocks: [
      text(planSummary(v), true),
      ...(v.rows.length === 0 ? [{ t: 'buttons' as const, acts: [act('social_act', "Write next month's plan", { fields: { what: 'plan' }, done: 'Plan written.' })] }, text(SOCIAL_EMPTY)] : []),
      ...(drafts.length > 1 ? [{ t: 'buttons' as const, acts: [act('social_act', `Approve all ${drafts.length} drafts`, { fields: { what: 'approve_all', id: drafts[0]!.id }, done: 'Every draft is approved.' })] }] : []),
      { t: 'list', search: true, empty: 'No posts.', rows: v.rows.map((r) => { const can = postActions(r.status); return row(r.id, `${dayName(r.day)} at ${r.time}, ${channelName(r.channel)}`, {
        detail: `${r.pillar}, ${formatName(r.format).toLowerCase()}. ${r.caption}${r.note ? ` Rejected${r.by ? ` by ${r.by}` : ''}: ${r.note}` : ''}`, badge: { text: STATE_WORDS[r.status] ?? r.status, tone: tone(r.status === 'draft' ? 'waiting' : r.status) },
        acts: [
          ...(can.includes('save') ? [act('social_act', ACTION_WORDS.save, { fields: { what: 'save', id: r.id }, inputs: [input('caption', 'Words of the post', { kind: 'long', required: true, value: r.caption, max: 2200 })], done: 'Saved as a draft: approve it again.', quiet: true })] : []),
          ...(can.includes('approve') ? [act('social_act', ACTION_WORDS.approve, { fields: { what: 'approve', id: r.id }, done: 'Approved.' })] : []),
          ...(can.includes('regenerate') ? [act('social_act', ACTION_WORDS.regenerate, { fields: { what: 'regenerate', id: r.id }, done: 'Written again.', quiet: true })] : []),
          ...(can.includes('posted') ? [act('social_act', ACTION_WORDS.posted, { fields: { what: 'posted', id: r.id }, inputs: [input('url', 'Link to the post (optional)')], done: 'Marked as posted.', quiet: true })] : []),
          ...(can.includes('reject') ? [act('social_act', 'Reject', { fields: { what: 'reject', id: r.id }, inputs: [input('note', 'Why it is rejected', { required: true })], done: 'Rejected.', quiet: true })] : [])] }); }) }]
  };
};

// ---- listings
interface Listing { id: string; code: string; kind: string; channel: string; area: string; service: string | null; title: string; body: string; status: string; posted_url: string | null; created_at: string; posted_at: string | null; by: string | null; leads: number; won: number }
const LKIND: Record<string, string> = { print_shop: 'Print shops wanted', customer: 'For customers' };
const SERVICE: Record<string, string> = { screen_print: 'Screen printing', embroidery: 'Embroidery', dtf: 'DTF', dtg: 'DTG' };
export const listings: Builder = async ({ staff, path, query }) => {
  const ask = query.get('show'), show = ask === 'posted' || ask === 'ended' ? ask : '';
  const v = await read<{ rows: Listing[]; shops: Array<{ province: string; active: number }> }>(staff, 'staff_read', 'listings');
  if (!v) return closed(path, 'Listings');
  const draft: DAct = act('listing_act', 'Write the set', { fields: { what: 'set' }, done: 'Written. Check them below.', inputs: [
    { name: 'kind', label: 'For', kind: 'select', required: true, value: 'print_shop', options: [{ value: 'print_shop', label: 'Print shops wanted' }, { value: 'customer', label: 'Customers' }] },
    { name: 'channel', label: 'Where it goes', kind: 'select', required: true, value: 'kijiji', options: [['kijiji', 'Kijiji'], ['facebook', 'Facebook Marketplace'], ['linkedin', 'LinkedIn'], ['indeed', 'Indeed'], ['nextdoor', 'Nextdoor'], ['other', 'Other']].map(([value, label]) => ({ value: value!, label: label! })) },
    input('area', 'City or area', { required: true, max: 80 })] });
  return {
    path, title: 'Listings', purpose: 'Choose an area, get one listing for each print service, copy it to the marketplace, then mark it posted. Each link counts its leads.', up: '/staff',
    chips: [['', 'To post'], ['posted', 'Posted'], ['ended', 'Ended']].map(([k, label]) => ({ label: label!, path: k ? `/staff/listings?show=${k}` : '/staff/listings', on: k === show })),
    blocks: [
      text(`Active print shops: ${v.shops.length ? v.shops.map((s) => `${s.province ?? 'no province set'} ${s.active}`).join(', ') : 'none yet'}. Recruit where there are few.`, true),
      { t: 'buttons', acts: [draft] },
      { t: 'list', search: true, empty: show ? 'None here yet.' : 'Nothing to post. Write a set above.', rows: v.rows.filter((l) => l.status === (show || 'draft')).map((l) => row(l.id, l.title, {
        detail: `${l.service ? `${SERVICE[l.service]}, ` : ''}${LKIND[l.kind]}, ${l.channel}, ${l.area}. ${when(l.posted_at ?? l.created_at)}${l.by ? `, ${l.by}` : ''}. ${count(l.leads, 'lead')}, ${l.won} won. ${l.body}`,
        badge: { text: l.status === 'posted' ? 'Posted' : l.status === 'ended' ? 'Ended' : 'Draft', tone: l.status === 'posted' ? 'ok' : 'warn' },
        acts: [
          ...(l.status === 'draft' ? [act('listing_act', 'Edit and save', { fields: { what: 'save', id: l.id }, done: 'Saved.', inputs: [input('title', 'Title', { required: true, value: l.title, max: 120 }), input('body', 'Text', { kind: 'long', required: true, value: l.body })] })] : []),
          ...(l.status !== 'ended' ? [act('listing_act', l.status === 'posted' ? 'Update the address' : 'Mark as posted', { fields: { what: 'posted', id: l.id }, done: 'Marked as posted.', inputs: [input('posted_url', 'Address of the posted listing', { value: l.posted_url ?? '', hint: 'https://' })] })] : []),
          ...(l.status === 'posted' ? [act('listing_act', 'End it', { fields: { what: 'ended', id: l.id }, done: 'Ended.', quiet: true })] : [])] })) }]
  };
};

// ---- evidence
interface Evidence { id: string; shop: string; reason: string; amount_cents: number; taken_cents: number; status: string; evidence_state: string; override_reason: string | null; created_at: string; claim_id: string | null; claim_number: string | null; photos: number; notes: Array<{ note: string; at: string; by: string | null }> }
const ESTATE: Record<string, [string, 'ok' | 'bad' | 'warn']> = { ok: ['Evidence on file', 'ok'], blocked: ['Blocked: no photo', 'bad'], override: ['Let through by an Admin', 'warn'] };
export const evidence: Builder = async ({ staff, path }) => {
  const v = await read<{ rows: Evidence[] }>(staff, 'staff_read', 'evidence');
  if (!v) return { path, title: 'Evidence', blocks: [text('This page is for Finance, Support and Admin.', true)] };
  return {
    path, title: 'Evidence', purpose: 'A charge to a print shop is taken from its next payout only when a photo proves it. Ask for photos on the problem report, then press Check again.', up: '/staff',
    blocks: [{ t: 'list', search: true, empty: 'No charge to a print shop yet.', rows: v.rows.map((c) => row(c.id, `${cad(c.amount_cents)}, ${c.shop}`, {
      detail: `${c.reason}. ${c.photos} ${c.photos === 1 ? 'photo' : 'photos'} on file${c.claim_number ? `, from problem report ${c.claim_number}` : ''}. ${c.taken_cents > 0 ? `${cad(c.taken_cents)} taken so far.` : 'Nothing taken yet.'}${c.override_reason ? ` Admin reason: ${c.override_reason}.` : ''} ${c.notes.map((n) => `${when(n.at)}${n.by ? `, ${n.by}` : ''}: ${n.note}`).join(' ')}`.trim(),
      badge: { text: ESTATE[c.evidence_state]?.[0] ?? c.evidence_state, tone: ESTATE[c.evidence_state]?.[1] ?? 'accent' }, path: c.claim_id ? `/staff/claims/${c.claim_id}` : undefined,
      acts: c.status === 'open' ? [
        ...(c.evidence_state === 'blocked' ? [act('fee_evidence_act', 'Check again', { fields: { what: 'check', id: c.id }, done: 'Checked.' })] : []),
        act('fee_evidence_act', 'Add a note', { fields: { what: 'note', id: c.id }, inputs: [input('note', 'Note on the evidence', { required: true, hint: 'What was agreed, and with whom (10 letters or more)' })], done: 'Note added.', quiet: true }),
        ...(c.evidence_state === 'blocked' && staff.role === 'admin' ? [act('fee_evidence_act', 'Let it through', { fields: { what: 'override', id: c.id }, inputs: [input('note', 'Reason to let it through without a photo', { required: true })], done: 'Let through.', quiet: true })] : [])] : undefined })) }]
  };
};

// ---- data checks (REQ-029): the same list as the web page, with Remind me later, It is correct (with the reason) and the email reminder.
export interface Issue { key: string; severity: string; message: string; fix: string }
type Subject = 'shop' | 'order' | 'customer';
// a row with one issue shows it above the buttons, so they stay short; with more, each button names its issue
const answerActs = (i: Issue, id: string, named = false): DAct[] => i.severity === 'blocking' ? [] : [
  act('data_check_answer', `Remind me later${named ? `: ${i.message}` : ''}`, { fields: { key: i.key, subject_id: id, answer: 'later' }, quiet: true, done: 'Put off for now.' }),
  act('data_check_answer', `It is correct${named ? `: ${i.message}` : ''}`, { fields: { key: i.key, subject_id: id, answer: 'correct' }, quiet: true, done: 'Marked correct.', inputs: [input('reason', 'Why it is correct', { required: true, max: 300 })] })];
const remindAct = (subject: Subject, id: string): DAct => act('data_check_remind', subject === 'shop' ? 'Email the shop' : 'Email the customer', { fields: { id, subject }, done: 'Reminder sent.', quiet: true });
/** The data check card on an order's or a print shop's screen (the web page's pop-up). Each key names its subject. */
export function dataCheckCard(issues: Issue[] | undefined, ids: Partial<Record<Subject, string>>, remind: { subject: Subject; id: string }): DBlock[] {
  if (!issues?.length) return [];
  const subjectOf = (k: string): Subject => (k.startsWith('shop_') ? 'shop' : k.startsWith('order_') ? 'order' : 'customer');
  return [{ t: 'card', title: issues.some((i) => i.severity === 'blocking') ? 'Fix before going on' : 'Please check', blocks: [{ t: 'list', empty: '', rows: issues.map((i) => row(i.key, `${i.severity === 'blocking' ? 'Must fix: ' : ''}${i.message}`, {
    detail: i.fix, badge: i.severity === 'blocking' ? { text: 'Must fix', tone: 'bad' } : { text: 'Check', tone: 'warn' }, acts: ids[subjectOf(i.key)] ? answerActs(i, ids[subjectOf(i.key)]!) : undefined })) },
    { t: 'buttons', acts: [remindAct(remind.subject, remind.id)] }] }];
}
interface CheckRow { id: string; name?: string; number?: string; issues: Issue[]; reminded_at: string | null }
export const dataChecks: Builder = async ({ staff, path }) => {
  const v = await read<{ shops: CheckRow[]; orders: CheckRow[]; customers?: CheckRow[] }>(staff, 'staff_read', 'data_checks');
  if (!v) return closed(path, 'Data checks');
  const rows = (list: CheckRow[], subject: Subject, href: (r: CheckRow) => string | undefined) => list.map((r) => row(r.id, r.number ?? r.name ?? '', {
    detail: [...r.issues.map((i) => `${i.severity === 'blocking' ? 'Must fix' : 'Check'}: ${i.message} ${i.fix}`.trim()), r.reminded_at ? `Last reminder ${whenEnd(r.reminded_at)}` : ''].filter(Boolean).join(' '),
    path: href(r), badge: r.issues.some((i) => i.severity === 'blocking') ? { text: 'Must fix', tone: 'bad' } : { text: 'Check', tone: 'warn' },
    acts: [...r.issues.flatMap((i) => answerActs(i, r.id, r.issues.length > 1)), remindAct(subject, r.id)] }));
  return {
    path, title: 'Data checks', purpose: "Details that are missing or do not match. Needed ones stop the work; the others are warnings. Fix an order's address with the customer before it ships.", up: '/staff',
    blocks: [
      { t: 'list', title: 'Orders', empty: 'Every open order checks out.', rows: rows(v.orders, 'order', (r) => `/staff/orders/${r.id}`) },
      { t: 'list', title: 'Customers', empty: 'Every customer with an open order checks out.', rows: rows(v.customers ?? [], 'customer', () => undefined) },
      { t: 'list', title: 'Print shops', empty: 'Every print shop checks out.', rows: rows(v.shops, 'shop', (r) => `/staff/print-shops/${r.id}`) }
    ]
  };
};

// ---- reports
interface Reports { money: boolean; weeks: Array<{ week: string; orders: number; paid_cents: number | null }>; statuses: Array<{ status: string; orders: number }>; sources: Array<{ source: string; leads: number; won: number }> }
export const reports: Builder = async ({ staff, path }) => {
  const r = (await read<Reports>(staff, 'staff_read', 'reports'))!;
  return {
    path, title: 'Reports', purpose: 'Paid orders by week, orders by status and where leads came from. Money totals are for Finance and Admin.', up: '/staff',
    blocks: [
      { t: 'card', title: 'Paid orders, last 8 weeks (weeks start Monday)', blocks: [{ t: 'table', head: r.money ? ['Week of', 'Orders', 'Paid'] : ['Week of', 'Orders'], rows: r.weeks.length ? r.weeks.map((w) => r.money ? [w.week, String(w.orders), cad(w.paid_cents ?? 0)] : [w.week, String(w.orders)]) : [['Nothing to show yet.']] }] },
      { t: 'card', title: 'Orders by status', blocks: [{ t: 'table', head: ['Status', 'Orders'], rows: r.statuses.length ? r.statuses.map((s) => [s.status.replace('_', ' '), String(s.orders)]) : [['Nothing to show yet.']] }] },
      { t: 'card', title: 'Leads by source, last 30 days', blocks: [{ t: 'table', head: ['Source', 'Leads', 'Won'], rows: r.sources.length ? r.sources.map((s) => [words(s.source), String(s.leads), String(s.won)]) : [['Nothing to show yet.']] }] }
    ]
  };
};

// ---- visitors
interface Visitor { visitor: string; pages: number; last_path: string; last_at: string; score: number; place: string | null; source: string | null }
export const visitors: Builder = async ({ staff, path }) => {
  const [got, d] = await Promise.all([read<Visitor[]>(staff, 'staff_read', 'visitors'), liveMap.first(staff)]), rows = got ?? [];
  const work = d?.pins.filter((x) => x.kind !== 'visitor') ?? [];
  return {
    path, title: 'Visitors', purpose: 'Who is on the site and how likely each is to order. The street map is on the website.', live: ['visitors'], up: '/staff',
    blocks: [...(d ? [{ t: 'tiles' as const, items: [{ k: 'Now', v: String(d.live_now) }, { k: 'Today', v: String(d.today) }, { k: '7 days', v: String(d.days.reduce((n, x) => n + x.n, 0)) }] }] : []),
    ...(work.length ? [{ t: 'list' as const, title: 'Leads and orders, last 7 days', empty: '', rows: work.slice(0, 20).map((x) => row(x.id, x.title ?? 'Lead', { detail: join(placeOf(x), x.at && when(x.at)), badge: x.live ? { text: 'On the site now', tone: 'ok' } : undefined, path: x.href ?? undefined })) }] : []),
    { t: 'list', search: true, title: 'Last 30 minutes', empty: 'Nobody is on the site right now.', rows: rows.map((v) => row(v.visitor, v.visitor, {
      detail: join(`Looking at ${v.last_path}`, `${v.pages} pages`, v.place, `from ${v.source ?? 'Direct'}`, `last seen ${when(v.last_at)}`), trailing: `Intent ${v.score}`, badge: v.score >= 15 ? { text: 'Likely to order', tone: 'bad' } : undefined })) }]
  };
};
