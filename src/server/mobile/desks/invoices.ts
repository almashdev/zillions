import 'server-only';
import type { DBlock, DField } from '@/features/mobile/desk';
import { longDay } from '@/lib/clock';
import { invoiceLabel } from '@/features/orders/OrderSummary';
import { EVENT_WORDS, HOW_PAID, INVOICE_STATE, INVOICE_TONE, WHO_OWES, lineWords, signedCad, standWords, totalRows, type InvoiceStart, type InvoiceState, type Owing, type StaffInvoice } from '@/features/money/written-invoice';
import { act, cad, closed, count, input, join, read, row, text, tone, when, whenEnd, type Builder } from './kit';

// The invoices desks: the list (src/app/staff/invoices/page.tsx), who owes, a new one and one invoice without an order.
const mayWrite = (role: string) => role === 'admin' || role === 'finance';
const dollars = (c: number) => (c / 100).toFixed(2);

interface InvRow { id: string; kind: 'order' | 'invoice'; url: string; due_on: string | null; number: string; name: string; email: string; status: string; date: string; total_cents: number; paid_cents: number; refunded_cents: number; balance_cents: number }
const SHOW = [['all', 'All'], ['owing', 'Owing'], ['paid', 'Paid'], ['written', 'Without an order'], ['draft', 'Drafts']] as const;
export const invoices: Builder = async ({ staff, path, query }) => {
  const show = SHOW.find(([k]) => k === query.get('show'))?.[0] ?? 'all', q = (query.get('q') ?? '').slice(0, 80);
  const d = await read<{ owing_count: number; owing_cents: number; drafts: number; rows: InvRow[] }>(staff, 'staff_read', 'invoices', { show, q });
  if (!d) return { path, title: 'Invoices', blocks: [text('Invoices are for Admin, Finance, Sales and Support.', true)] };
  const keep = q ? `&q=${encodeURIComponent(q)}` : '';
  return {
    path, title: 'Invoices', purpose: 'Newest first. Open the PDF, or the order or invoice to take a payment.', live: ['orders', 'money'], up: '/staff',
    chips: SHOW.map(([f, label]) => ({ label, path: `/staff/invoices?show=${f}${keep}`, on: f === show })),
    blocks: [
      { t: 'tiles', items: [{ k: 'Owing', v: String(d.owing_count), sub: cad(d.owing_cents), path: '/staff/invoices?show=owing', warn: d.owing_count > 0 }, ...(d.drafts ? [{ k: 'Drafts', v: String(d.drafts), sub: 'not sent yet', path: '/staff/invoices?show=draft' }] : []), { k: 'Showing', v: String(d.rows.length), sub: 'up to 200' }] },
      { t: 'links', items: [...(mayWrite(staff.role) ? [{ label: 'New invoice', path: '/staff/invoices/new' }] : []), { label: 'Who owes', path: '/staff/invoices/owing' }] },
      { t: 'list', search: true, empty: 'No invoices here yet.', rows: d.rows.map((r) => row(r.id, r.number, {
        detail: `${r.name}, ${r.email}. ${whenEnd(r.date)} Total ${cad(r.total_cents)}, paid ${cad(r.paid_cents)}, owing ${cad(r.balance_cents)}${r.kind === 'invoice' && r.due_on && r.balance_cents > 0 ? `, due ${longDay(r.due_on)}` : ''}`, trailing: cad(r.balance_cents), path: r.url,
        badge: r.kind === 'invoice' ? { text: INVOICE_STATE[r.status as InvoiceState], tone: tone(INVOICE_TONE[r.status as InvoiceState]) } : { text: invoiceLabel(r), tone: r.balance_cents > 0 ? 'bad' : tone(r.status) } })) },
      { t: 'links', items: d.rows.slice(0, 20).map((r) => ({ label: `Invoice PDF ${r.number}`, file: r.kind === 'invoice' ? 'written_invoice' : 'order_invoice', query: { id: r.id } })) }
    ]
  };
};

export const invoicesOwing: Builder = async ({ staff, path }) => {
  const d = await read<Owing>(staff, 'staff_read', 'invoices_owing');
  if (!d) return closed(path, 'Who owes');
  return { path, title: 'Who owes', purpose: 'Open orders and invoices by person, the longest wait first.', live: ['orders', 'money'], up: '/staff/invoices', blocks: [
    { t: 'tiles', items: [{ k: 'Owed in all', v: cad(d.total_cents), warn: d.total_cents > 0 }, ...WHO_OWES.map(([k, label]) => ({ k: label, v: cad(d[k]), warn: k === 'older_cents' && d[k] > 0 }))] },
    ...(d.people.length ? [] : [text('Nobody owes anything now.', true)]),
    ...d.people.map((p): DBlock => ({ t: 'list', title: `${p.name}: ${cad(p.owed_cents)}`, empty: '', rows: p.items.map((i) => row(i.url, i.number, { detail: i.days > 0 ? `${count(i.days, 'day')} late` : `due ${longDay(i.due)}`, trailing: cad(i.owed_cents), path: i.url, badge: i.days > 60 ? { text: 'Over 60 days', tone: 'bad' } : i.days > 0 ? { text: 'Late', tone: 'warn' } : undefined })) })),
    { t: 'links', items: [{ label: 'CSV', file: 'invoices_owing' }] }] };
};

const lineCols: DField[] = [input('what', 'What it is for', { required: true, max: 200, hint: 'Booth set up' }), input('qty', 'How many', { kind: 'number', required: true }), input('price', 'Price each ($)', { kind: 'number', required: true }),
  input('less', 'This line', { kind: 'select', value: '', options: [{ value: '', label: 'Adds to the total' }, { value: 'on', label: 'Is a discount' }] })];
type Draft = Pick<StaffInvoice, 'name' | 'company' | 'email' | 'address' | 'province' | 'due_on' | 'po' | 'note' | 'no_tax_why'> & { lines: string };
const draftForm = (id: string, s: InvoiceStart, v: Draft): DBlock => ({ t: 'form', act: act('invoice_save', 'Save the draft', { fields: { id }, done: 'Saved.', go: true, inputs: [
  input('name', 'Name', { required: true, max: 120, value: v.name }), input('company', 'Company (optional)', { max: 120, value: v.company ?? '' }), input('email', 'Email', { kind: 'email', required: true, max: 254, value: v.email }),
  input('province', 'Province (it sets the tax)', { kind: 'select', value: v.province, options: s.provinces.map((x) => ({ value: x.code, label: x.name })) }), input('address', 'Address (optional)', { kind: 'long', max: 400, value: v.address ?? '' }),
  { name: 'lines', label: 'Lines', kind: 'rows', required: true, cols: lineCols, value: v.lines }, input('due_on', 'Pay by', { kind: 'date', required: true, value: v.due_on }), input('po', 'Their reference (optional)', { max: 60, value: v.po ?? '' }),
  input('no_tax', 'No sales tax on this one', { kind: 'check', value: v.no_tax_why ? 'on' : '' }), input('no_tax_why', 'If no tax: why, as the customer reads it', { max: 200, value: v.no_tax_why ?? '' }), input('note', 'Note the customer reads (optional)', { kind: 'long', max: 600, value: v.note ?? '' })] }) });
const EMPTY_LINE = JSON.stringify([{ what: '', qty: '1', price: '', less: '' }]);

export const invoiceNew: Builder = async ({ staff, path, query }) => {
  const s = await read<InvoiceStart>(staff, 'staff_read', 'invoice_start', { who: query.get('who') ?? '' });
  if (!s) return closed(path, 'New invoice');
  return { path, title: 'New invoice', purpose: 'For work without an order. An order has its own invoice already.', up: '/staff/invoices',
    blocks: [text('Nothing goes out until you press Send on the next page.', true), draftForm(s.new_id, s, { name: s.name ?? '', company: s.company, email: s.email ?? '', address: null, province: s.province, due_on: s.due_on, po: null, note: null, no_tax_why: null, lines: EMPTY_LINE })] };
};

export const invoice: Builder = async ({ staff, path, segs }) => {
  const id = segs[0]!, i = /^[0-9a-f-]{36}$/.test(id) ? await read<StaffInvoice>(staff, 'staff_read', 'invoice', { id }) : null;
  if (!i) return null;
  const may = mayWrite(staff.role), draft = i.status === 'draft', sent = i.status === 'sent', open = sent && i.balance_cents > 0, back = i.balance_cents < 0, held = i.paid_cents > i.refunded_cents, f = { id: i.id };
  const start = draft && may ? await read<InvoiceStart>(staff, 'staff_read', 'invoice_start') : null;
  const how = input('how', 'How', { kind: 'select', value: 'etransfer', options: HOW_PAID.map(([value, label]) => ({ value, label })) }), ref = input('reference', 'Reference the bank shows', { required: true, max: 60 }), why = (label: string) => input('reason', label, { required: true, max: 300 });
  const blocks: DBlock[] = [
    ...(i.bounced ? [text('Our emails to this address do not arrive. Send the invoice to another one.', false, 'bad')] : []),
    ...(may && draft ? [{ t: 'card' as const, title: 'Send it', tone: 'next' as const, blocks: [text(i.total_cents > 0 ? `${i.email} gets the invoice of ${cad(i.total_cents)} with a link to pay. After that it does not change any more.` : 'Add a line with a price first.'),
      { t: 'buttons' as const, acts: [...(i.total_cents > 0 ? [act('invoice_act', 'Send the invoice', { fields: { ...f, do: 'send' }, money: true, confirm: `Send this invoice of ${cad(i.total_cents)} to ${i.email}?` })] : []), act('invoice_move', 'Throw the draft away', { fields: { ...f, do: 'discard' }, quiet: true, confirm: 'Throw this draft away?', go: true })] }] }] : []),
    ...(may && back ? [{ t: 'card' as const, title: `Give back ${cad(-i.balance_cents)}`, tone: 'next' as const, blocks: [text('Send it from the bank first. Nothing is sent from here.', true),
      { t: 'form' as const, act: act('invoice_act', 'Record it', { fields: { ...f, do: 'refund' }, money: true, inputs: [input('amount', 'Amount in dollars', { kind: 'number', required: true, value: dollars(-i.balance_cents) }), how, ref, input('sent', 'The money left the bank account', { kind: 'check', required: true })] }) }] }] : []),
    { t: 'card', title: 'The invoice', blocks: [text(standWords(i)), { t: 'table', head: ['What', 'Price', 'Total'], rows: i.lines.map((l) => [l.what, lineWords(l), signedCad(l.cents)]) }, { t: 'kv', rows: totalRows(i) },
      ...(i.note ? [text(`Note to the customer: ${i.note}`, true)] : []), { t: 'links', items: [{ label: 'Invoice PDF', file: 'written_invoice', query: { id: i.id } }] }] },
    ...(start ? [{ t: 'card' as const, title: 'Change the draft', blocks: [draftForm(i.id, start, { ...i, due_on: i.due_on < start.today ? start.due_on : i.due_on, lines: i.lines.length ? JSON.stringify(i.lines.map((l) => ({ what: l.what, qty: String(l.qty), price: dollars(Math.abs(l.unit_cents)), less: l.unit_cents < 0 ? 'on' : '' }))) : EMPTY_LINE })] }] : []),
    ...(may && sent ? [{ t: 'card' as const, title: 'Record a payment', blocks: [text(open ? `${cad(i.balance_cents)} is open. Accept the e-Transfer at the bank first. The customer gets a receipt.` : 'Nothing is open. Use this only when more money came in.', true),
      { t: 'form' as const, act: act('invoice_act', 'Record the payment', { fields: { ...f, do: 'payment' }, money: true, quiet: !open, inputs: [input('amount', 'Amount in dollars', { kind: 'number', required: true, value: open ? dollars(i.balance_cents) : '' }), how, ref, input('accepted', 'The money is in the bank account', { kind: 'check', required: true }),
        input('over', 'More than is owed: the rest goes back', { kind: 'check' }), input('anyway', 'Record it anyway: it is not the one in the bank email', { kind: 'check' }), input('another', 'It is another cheque with this number', { kind: 'check' })] }) },
      ...(i.answer ? [text(`The customer was given this answer for the bank's security question: ${i.answer}`, true)] : [])] },
    { t: 'card' as const, title: 'Due day and reminders', blocks: [{ t: 'kv' as const, rows: [['Due', longDay(i.due_on)], ['Last reminder', when(i.reminded_at) || 'None yet']] as Array<[string, string]> }, { t: 'buttons' as const, acts: [
      ...(open ? [act('invoice_act', 'Send a reminder now', { fields: { ...f, do: 'remind' }, quiet: true, confirm: `Email ${i.email} that ${cad(i.balance_cents)} is still to pay?` })] : []),
      act('invoice_act', 'Move the due day', { fields: { ...f, do: 'due' }, quiet: true, inputs: [input('due_on', 'Pay by', { kind: 'date', required: true, value: i.due_on })] }),
      act('invoice_act', 'Send the invoice again', { fields: { ...f, do: 'resend' }, quiet: true, inputs: [input('email', 'To', { kind: 'email', required: true, max: 254, value: i.email })] })] }] },
    { t: 'card' as const, title: 'Credit or void', blocks: [...(held ? [text('Money is on this invoice, so it cannot be void. Credit it, then send the money back.', true)] : []), { t: 'buttons' as const, acts: [
      ...(i.total_cents > i.credited_cents ? [act('invoice_act', 'Give a credit', { fields: { ...f, do: 'credit' }, money: true, quiet: true, confirm: 'Give this credit? The customer gets an email.', inputs: [input('amount', 'Amount in dollars', { kind: 'number', required: true }), why('What for (the customer reads it)')] })] : []),
      ...(held ? [] : [act('invoice_act', 'Make it void', { fields: { ...f, do: 'void' }, money: true, quiet: true, confirm: 'Make this invoice void? The customer gets an email. This cannot be taken back.', inputs: [why('Why (the customer reads it)')] })])] }] }] : []),
    ...(i.events.length ? [{ t: 'list' as const, title: 'What happened', empty: '', rows: i.events.map((e) => row(e.id, `${EVENT_WORDS[e.kind]}${e.undone ? ' (taken off)' : ''}`, { detail: join(when(e.at), e.by, e.ref && `reference ${e.ref}`, e.bank && 'proved by the bank email', e.note), trailing: cad(e.amount_cents),
      acts: may && e.kind === 'payment' && !e.undone && !e.bank ? [act('invoice_act', 'It never arrived: take it off', { fields: { ...f, do: 'mistake', event: e.id }, money: true, quiet: true, confirm: 'Take this payment off? The customer gets an email that says so.', inputs: [why('What happened')] })] : undefined })) }] : []),
    { t: 'card', title: 'About it', blocks: [{ t: 'kv', rows: [['Made by', i.by], ['Made', when(i.created_at)], ['Sent', when(i.sent_at)], ['Void since', when(i.voided_at)], ['Their reference', i.po]].filter((r): r is [string, string] => !!r[1]) },
      ...(i.customer_id ? [{ t: 'links' as const, items: [{ label: 'Open the customer', path: `/staff/customers/${i.customer_id}` }] }] : []),
      ...(may && !draft ? [{ t: 'buttons' as const, acts: [act('invoice_move', 'Copy as a draft', { fields: { ...f, do: 'copy' }, quiet: true, go: true })] }] : [])] }
  ];
  return { path, title: i.number ? `Invoice ${i.number}` : 'Draft invoice', kicker: INVOICE_STATE[i.state], purpose: `For ${join(i.name, i.company, i.email)}`, live: ['money'], up: '/staff/invoices', blocks };
};
