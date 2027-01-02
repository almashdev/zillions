import 'server-only';
import { lineFiles } from '@/lib/editor/sides';
import { CLAIM_FAULT, CLAIM_KIND, CLAIM_STATUS } from '@/features/shop/claims';
import { jobEvent, JOB_ISSUE, JOB_STATUS, METHOD, PAYOUT_STATUS, PO_STATUS } from '@/features/shop/labels';
import { orderLabel, STATUS_LABEL } from '@/features/orders/OrderSummary';
import { backWords, EXTRA, extraLeft, extraUndo, extraWords, fixable, fixWords, GIFT_BACK, HELD_WORDS, PAY_WORDS, payWhat, refundWarning, type ExtraPayment, type StaffPayment } from '@/features/orders/payment-words';
import type { Qc } from '@/server/fulfilment';
import type { Order } from '@/types/database';
import type { DAct, DBlock } from '@/features/mobile/desk';
import type { Builder, Staff } from './kit';
import { act, cad, input, join, read, row, sentences, TELL, text, tone, when, whenEnd } from './kit';
import { callFirst, EMAIL_LABEL, phoneWords, type Replies } from '@/features/staff/leads';
import { replyActs, callActs } from './replies';
import { mailCard } from './mail';
import { dataCheckCard, type Issue } from './queues';
import { ASK_WAYS, changeBy, changePrice, CHANGE_RUSH, lastWords, type ChangeView } from '@/features/orders/change-words';
import { jobSteps, orderSteps, STEP_FIX } from '@/features/orders/step-fix';
import { staffChangeLines } from '@/server/order-change';
import { longDay } from '@/lib/clock';

// Production and Support pages: one order, fulfilment jobs, problem reports. Each cites the site page it follows.
const UUID = /^[0-9a-f-]{36}$/;

/** A change to a confirmed order (src/features/staff/OrderChangeCard.tsx). */
async function changeCard(staff: Staff, o: Detail, may: boolean): Promise<DBlock> {
  const v = o.change, c = v.open, a = o.shipping_address;
  const lines = may && !c && !v.stop ? await staffChangeLines(staff, o.id) : [];
  const pieces = v.pieces_stop ? [] : lines.flatMap((l, i) => (l.offered.length ? l.offered.map((s) => input(`s_${i}_${s}`, `${l.name}, ${s}`, { kind: 'number', value: String(l.sizes[s] ?? ''), max: 5 })) : [input(`q_${i}`, `${l.name}, pieces`, { kind: 'number', value: String(l.quantity), max: 5 })]));
  return { t: 'card', title: 'Changes', blocks: c ? [text(changeBy(c)), ...c.lines.map((l) => text(l)), ...(c.note ? [text(c.note, true)] : []), text(changePrice(c)), text(`It ends on ${longDay(c.until)} when nobody answers.`, true),
    ...(may ? [{ t: 'buttons' as const, acts: c.asked_by === 'customer' ? [act('order_change', 'Accept the change', { fields: { id: o.id, change: c.id, do: 'accept' }, confirm: 'Change the order like this? The customer gets an email.' }),
      act('order_change', 'Decline the change', { fields: { id: o.id, change: c.id, do: 'decline' }, quiet: true, inputs: [input('reason', 'Why not (the customer reads it)', { required: true, max: 500 })] })] : [act('order_change', 'Take it back', { fields: { id: o.id, change: c.id, do: 'withdraw' }, quiet: true })] }] : [])]
    : [...(v.last ? [text(lastWords(v.last))] : []), ...(v.stop ? [text(v.stop, true)] : !may ? [text('No change waits for an answer. Sales, Support and Admin ask for one.', true)] : [...(v.pieces_stop ? [text(v.pieces_stop, true)] : []), { t: 'buttons' as const, acts: [act('order_change', 'Ask the customer for a change', { fields: { id: o.id }, quiet: true, inputs: [
      input('do', 'What to do', { kind: 'select', required: true, value: 'price', options: ASK_WAYS.map(([value, label]) => ({ value, label })) }), ...pieces, input('line1', 'Street address', { value: a.line1, max: 200 }), input('line2', 'Unit or suite', { value: a.line2 ?? '', max: 200 }), input('city', 'City', { value: a.city, max: 100 }),
      input('province', 'Province (two letters)', { value: a.province, max: 2 }), input('postal_code', 'Postal code', { value: a.postal_code, max: 10 }), input('needed_by', 'Delivered by', { kind: 'date' }), input('note', 'Message (the customer reads it)', { kind: 'long', max: 1000 })] })] }, text(CHANGE_RUSH, true)])] };
}

/** Take a step back, set one in silence, or correct its day (src/features/staff/StepFix.tsx). */
const stepFix = (of: 'order' | 'job', id: string, steps: Array<[string, string]>): DBlock[] => (steps.length === 0 ? [] : [text(STEP_FIX.hint, true), { t: 'buttons', acts: [act('step_fix', STEP_FIX.title, { fields: { [of]: id }, quiet: true, inputs: [
  input('to', 'Step', { kind: 'select', required: true, options: steps.map(([value, label]) => ({ value, label })) }), input('on', STEP_FIX.day, { kind: 'date' }),
  ...(of === 'job' ? [input('carrier', 'Carrier, when it shipped', { max: 40 }), input('tracking', 'Tracking, when it shipped', { max: 80 })] : []), input('reason', STEP_FIX.why, { required: true, max: 500 })] })] }]);

// ---- one order (src/app/staff/orders/[id]/page.tsx)
interface Proof { id: string; version: number; status: string; note: string | null; changes_note: string | null; created_at: string; sent_at: string | null; decided_at: string | null; document_id: string; filename: string | null;
  signed_document_id: string | null; signed_at: string | null; signed_name: string | null; created_by_name: string | null; opened_at: string | null; link_status: string | null }
type Detail = Order & { change: ChangeView; data_checks?: Issue[]; customer_id: string;
  customer_phone: string | null; next: string[]; events: Array<{ at: string; kind: string; to: string | null; note: string | null; by: string | null }>;
  proofs: Proof[]; proof_required: boolean; untold: boolean; price_open: boolean; print_by?: string | null; documents: Array<{ id: string; kind: string; filename: string | null; created_at: string }>;
  payments: StaffPayment[]; etransfer_cents: number; gift_cents: number; etransfer_answer?: string | null; extra_payments: ExtraPayment[]; refund_suggestion: { stage: string; pct: number; cents: number } | null; designs: Array<{ item_id: string; product_name: string; design_key: string | null; render_key: string | null }>;
};
const PROOF: Record<string, string> = { draft: 'Not sent', sent: 'Waiting for the customer', approved: 'Approved', changes: 'Changes asked', replaced: 'Replaced' };
interface Job { id: string; number: string; status: string; issue: string | null; item: string; shop_name: string | null; provider_name: string | null; ship_due: string | null; tracking: string | null; carrier: string | null; late: boolean }
export const order: Builder = async ({ staff, path, segs }) => {
  const id = segs[0]!;
  if (!UUID.test(id)) return null;
  const [o, jobs, replies] = await Promise.all([read<Detail>(staff, 'staff_read', 'order', { id }), read<Job[]>(staff, 'staff_read', 'order_fulfilment', { id }), read<Replies>(staff, 'staff_read', 'replies')]);
  if (!o) return null;
  const mayMove = staff.role === 'admin' || staff.role === 'production', mayPay = staff.role === 'admin' || staff.role === 'finance', mayPrice = ['admin', 'sales', 'support'].includes(staff.role), mayText = !!o.customer_phone && !['delivered', 'cancelled', 'refunded'].includes(o.status);
  const mayProof = staff.role !== 'finance' && ['new', 'paid', 'in_production'].includes(o.status);
  const texts = (await read<Array<{ id: string; body: string; signer: string; status: string; created_at: string }>>(staff, 'staff_read', 'texts', { kind: 'order', id })) ?? [];
  const waitingProof = o.proof_required && o.next.includes('in_production') && !o.proofs.some((p) => p.status === 'approved');
  const a = o.shipping_address;
  const moves: DAct[] = o.next.map((s) => act('order_status', `Mark ${STATUS_LABEL[s]?.toLowerCase() ?? s}`, { fields: { id: o.id, status: s }, quiet: s === 'cancelled', done: `Order is now ${STATUS_LABEL[s]?.toLowerCase() ?? s}.`, confirm: s === 'cancelled' ? 'Cancel this order?' : undefined, inputs: s === 'shipped' ? [input('tracking', 'Tracking number')] : undefined }));
  const blocks: DBlock[] = [
    text(`${o.customer_name}, ${o.customer_email}${o.customer_phone ? `, ${phoneWords(o.customer_phone)}` : ''}. Placed ${whenEnd(o.created_at)}`),
    ...dataCheckCard(o.data_checks, { order: o.id, customer: o.customer_id }, { subject: 'order', id: o.id }),
    { t: 'card', title: 'Items and artwork', blocks: [
      { t: 'table', head: ['Item', 'Detail', 'Pieces', 'Total'], rows: o.items.map((i) => [i.product_name, `${join(i.color, METHOD[i.print_method] ?? i.print_method, ...i.locations.map((l) => l.replace('_', ' ')))}. ${Object.entries(i.sizes).map(([s, n]) => `${s} x ${n}`).join(', ')}`, String(i.quantity), cad(i.line_total_cents)]) },
      { t: 'kv', rows: [['Subtotal', cad(o.subtotal_cents)], ...(o.discount_cents > 0 ? [[`Discount${o.promo_code ? ` (${o.promo_code})` : o.member_discount ? ' (Zillions Rewards)' : ''}`, `-${cad(o.discount_cents)}`] as [string, string]] : []), ['Shipping', o.shipping_cents === 0 ? 'Free' : cad(o.shipping_cents)], ['Tax', cad(o.tax_cents)], ['Total (CAD)', cad(o.total_cents)], ...(o.refunded_cents > 0 ? [['Refunded', cad(o.refunded_cents)] as [string, string]] : [])] },
      ...(o.status !== 'new' ? [{ t: 'links' as const, items: [{ label: "Download the customer's invoice (PDF)", file: 'order_invoice', query: { id: o.id } }] }] : []),
      ...(o.notes ? [text(`Customer note: ${o.notes}`)] : []),
      ...(o.designs.length ? [{ t: 'links' as const, items: o.designs.flatMap((d) => lineFiles(o.items.find((x) => x.id === d.item_id)?.specs, d.design_key, d.render_key).map((f) => ({ label: `${d.product_name}: ${f.label.toLowerCase()}`, file: 'design', query: { key: f.key } }))) }] : [])] },
    { t: 'card', title: 'Proofs', blocks: [
      ...(waitingProof ? [text(`Production starts when the customer approves a proof.${o.print_by ? ` To keep the delivery date, printing must start by ${o.print_by}.` : ''}`, true)] : []),
      ...(o.proofs.length === 0 ? [text('No proof sent yet.', true)] : o.proofs.map((p): DBlock => ({ t: 'list', empty: '', rows: [row(p.id, `Proof ${p.version}: ${PROOF[p.status] ?? p.status}`, {
        detail: sentences(join(`Sent ${when(p.sent_at ?? p.created_at)}${p.created_by_name ? ` by ${p.created_by_name}` : ''}`, p.opened_at && p.status === 'sent' ? `opened ${when(p.opened_at)}` : null, p.signed_at ? `signed ${when(p.signed_at)} by ${p.signed_name}` : null), p.note, p.changes_note ? `Changes asked: ${p.changes_note}` : null), badge: { text: p.status, tone: tone(p.status) } })] }))),
      { t: 'links', items: o.proofs.flatMap((p) => [{ label: `Proof ${p.version} file`, file: 'order_document', query: { order_id: o.id, id: p.document_id } }, ...(p.signed_document_id ? [{ label: `Proof ${p.version} signed approval`, file: 'order_document', query: { order_id: o.id, id: p.signed_document_id } }] : [])]) },
      ...(mayProof ? [{ t: 'buttons' as const, acts: [act('proof_upload', 'Send a proof', { fields: { order_id: o.id }, inputs: [{ name: 'file', label: 'Proof file (PDF or image)', kind: 'file', required: true }, input('note', 'Note to the customer', { kind: 'long' })], done: 'Proof sent to the customer.' })] }] : [text(staff.role === 'finance' ? 'Production, Sales, Support and Admin send proofs.' : 'Proofs are sent before an order ships.', true)])] },
    { t: 'card', title: 'Print shops', blocks: [!jobs || jobs.length === 0 ? text(o.status === 'new' ? 'Each line goes to a print shop once the order is paid.' : 'No job yet.', true)
      : { t: 'list', empty: '', rows: jobs.map((j) => row(j.id, `Job ${j.number}: ${JOB_STATUS[j.status] ?? j.status}`, { detail: join(j.item, j.shop_name ?? 'No shop yet', j.provider_name ? `blanks from ${j.provider_name}` : null, j.ship_due ? `ship by ${j.ship_due}` : null, j.tracking ? `${j.carrier ?? ''} ${j.tracking}` : null, j.issue ? (JOB_ISSUE[j.issue] ?? j.issue) : null), badge: { text: j.late ? 'Late' : (JOB_STATUS[j.status] ?? j.status), tone: j.late ? 'bad' : tone(j.status) }, path: `/staff/fulfilment/${j.id}` })) }] },
    await changeCard(staff, o, mayPrice),
    { t: 'card', title: 'Price', blocks: [
      ...(o.charges.length === 0 ? [text('Nothing was added or taken off after the order was made.', true)] : [{ t: 'list' as const, empty: '', rows: o.charges.map((c) => row(c.id, c.what, { detail: `${when(c.at)}, before tax`, trailing: `${c.amount_cents < 0 ? '-' : ''}${cad(Math.abs(c.amount_cents))}`,
        acts: mayPrice && o.price_open ? [act('order_charge', 'Take it back', { fields: { id: o.id, do: 'remove', charge: c.id }, quiet: true, inputs: [TELL], done: 'Taken back. The order has its old price for this again.' })] : undefined })) }]),
      ...(o.untold ? [text('The customer was not emailed about the last change of price.', false, 'warn')] : []),
      ...(mayPrice && !['cancelled', 'refunded'].includes(o.status) && (o.price_open || o.untold) ? [{ t: 'buttons' as const, acts: [
        ...(o.price_open ? [act('order_charge', 'Change the price', { fields: { id: o.id }, done: 'The order has its new price.', inputs: [
          input('do', 'What changes', { kind: 'select', required: true, value: 'add', options: [{ value: 'add', label: 'Add a charge' }, { value: 'less', label: 'Take money off' }] }), input('amount', 'Amount before tax ($)', { kind: 'number', required: true, max: 12 }),
          input('what', 'What it is for (the customer reads it)', { required: true, max: 200 }), input('message', 'Message in the email', { kind: 'long', max: 1000 }), TELL] })] : []),
        ...(o.untold ? [act('order_charge', 'Email the new price now', { fields: { id: o.id, do: 'tell' }, quiet: true, done: 'Sent. The customer has the new price by email.' })] : [])] }] : []),
      ...(mayPrice && !o.price_open && !['cancelled', 'refunded'].includes(o.status) ? [text("A print shop's own store sold this order. Change its quote while it is not paid, or make a new quote.", true)] : [])] },
    { t: 'card', title: 'Payment', blocks: [
      text(`Total ${cad(o.total_cents)}. Paid ${cad(o.paid_cents)}${o.refunded_cents > 0 ? `. Refunded ${cad(o.refunded_cents)}` : ''}.${o.status === 'new' ? ' Waiting for payment.' : ''}${o.status !== 'new' && o.owed_cents > 0 ? ` Still to pay: ${cad(o.owed_cents)}.` : ''}${o.held ? ` ${HELD_WORDS}` : ''}${o.credit_cents > 0 ? ` ${cad(o.credit_cents)} goes back to the customer: it waits as a To do for Finance.` : ''}`),
      ...(o.refund_suggestion && o.paid_cents > o.refunded_cents && !['cancelled', 'refunded'].includes(o.status) ? [text(`If the customer cancels now (${o.refund_suggestion.stage.replace('_', ' ')}), the refund settings suggest giving back ${o.refund_suggestion.pct}%: ${cad(o.refund_suggestion.cents)}. A printing fault is a problem report instead (a reprint or a full refund).`, true)] : []),
      ...(o.payments.length === 0 ? [text('No payment yet.', true)] : [{ t: 'table' as const, head: ['When', 'What', 'Amount'], rows: o.payments.map((p) => [when(p.at), `${payWhat(p)}${p.back_at ? `. ${backWords(p, when(p.back_at))}` : ''}`, p.back_at ? cad(0) : `${p.kind === 'refund' ? '-' : ''}${cad(p.amount_cents)}`]) }]),
      ...o.extra_payments.flatMap((x): DBlock[] => [text(extraWords(x), false, extraLeft(x) > 0 ? 'bad' : undefined), ...(mayPay && x.method === 'etransfer' && extraLeft(x) > 0 ? [{ t: 'buttons' as const, acts: [
        act('extra_payment_act', EXTRA.back, { fields: { id: o.id, extra: x.id, do: 'back' }, done: 'Recorded.', inputs: [input('amount', `Amount sent back ($), at most ${cad(extraLeft(x))}`, { kind: 'number', required: true }), input('reference', 'e-Transfer reference', { required: true }), input('sent', EXTRA.sent, { kind: 'check', required: true })] }),
        act('extra_payment_act', EXTRA.credit, { fields: { id: o.id, extra: x.id, do: 'credit' }, quiet: true, done: 'Credited.', inputs: [input('to', 'Order of the same customer', { required: true, max: 12, hint: 'Z-10001' })] })] }] : []),
        ...(mayPay && extraUndo(x) ? [{ t: 'buttons' as const, acts: [act('extra_payment_act', EXTRA.mistake, { fields: { id: o.id, extra: x.id, do: 'mistake' }, quiet: true, confirm: EXTRA.mistakeAsk, done: 'Taken off.', inputs: [input('reason', EXTRA.mistakeWhy, { required: true, max: 300 })] })] }] : [])]),
      ...(mayPay && o.owed_cents > 0 && o.etransfer_answer ? [text(`Security answer to accept the e-Transfer: ${o.etransfer_answer}`)] : []),
      ...(mayPay && o.owed_cents > 0 ? [{ t: 'buttons' as const, acts: [act('order_payment', 'Record an e-Transfer', { fields: { id: o.id, do: 'payment' }, done: 'Payment recorded.',
        inputs: [input('amount', `Amount received ($), ${cad(o.owed_cents)} is owed`, { kind: 'number', required: true }), input('reference', 'e-Transfer reference', { required: true }), input('accepted', 'I accepted it and the money is in the bank account', { kind: 'check', required: true }), input('anyway', 'Record it anyway: another e-Transfer of the same amount', { kind: 'check' }), input('over', EXTRA.overTick, { kind: 'check' })] }),
        ...(o.etransfer_answer ? [act('order_etransfer_declined', 'The e-Transfer did not work', { fields: { id: o.id }, quiet: true, done: 'Sent. The customer reads why and what is still to pay.', inputs: [input('reason', 'What went wrong (the customer reads it)', { required: true, max: 300 })] })] : [])] }] : []),
      ...(mayPay && o.status !== 'new' && o.owed_cents <= 0 ? [{ t: 'buttons' as const, acts: [act('order_payment', EXTRA.again, { fields: { id: o.id, do: 'payment' }, quiet: true, done: 'Recorded. A To do for Finance waits until it went back.',
        inputs: [input('amount', 'Amount received ($)', { kind: 'number', required: true }), input('reference', 'e-Transfer reference', { required: true }), input('accepted', 'I accepted it and the money is in the bank account', { kind: 'check', required: true }), input('over', EXTRA.againTick, { kind: 'check', required: true })] })] }] : []),
      ...(mayPay && fixable(o).length ? [{ t: 'buttons' as const, acts: [act('order_payment_fix', 'Put an e-Transfer right', { fields: { id: o.id }, quiet: true, confirm: 'Take this payment off the order as it is written now? No money moves. The customer gets an email. With no order and no amount, the payment comes off this order.', done: 'Put right.', inputs: [
        input('payment_id', 'Payment', { kind: 'select', required: true, value: fixable(o)[0]!.id, options: fixable(o).map((p) => ({ value: p.id, label: fixWords(p, o.extra_payments) })) }),
        input('to', 'Move it to order (number)', { max: 12 }), input('amount', 'Right amount in dollars', { kind: 'number', max: 12 }), input('reason', 'Why (staff read it)', { required: true, max: 300 })] })] }] : []),
      ...(mayPay && o.etransfer_cents > 0 && o.status !== 'new' ? [...(refundWarning(o) ? [text(refundWarning(o)!, false, 'warn')] : []), { t: 'buttons' as const, acts: [act('order_payment', 'Record a refund sent', { fields: { id: o.id, do: 'refund' }, quiet: true, done: 'Refund recorded.',
        inputs: [input('amount', `Amount sent back ($), at most ${cad(o.etransfer_cents)}`, { kind: 'number', required: true }), input('reference', 'e-Transfer reference', { required: true })] })] }] : []),
      ...(mayPay && o.status !== 'new' && o.gift_cents > 0 ? [text(GIFT_BACK.what(o.gift_cents)), { t: 'buttons' as const, acts: [act('gift_card_back', GIFT_BACK.label, { fields: { id: o.id, was: String(o.gift_cents) }, quiet: true, confirm: GIFT_BACK.ask, done: 'Given back.', inputs: [input('amount', GIFT_BACK.amount(o.gift_cents), { kind: 'number', required: true })] })] }] : []),
      text(PAY_WORDS, true)] },
    { t: 'card', title: 'Shipping', blocks: [text([a.line1, a.line2, a.city, a.province, a.postal_code].filter(Boolean).join(', ')), ...(o.tracking ? [text(`Tracking: ${o.tracking}`)] : []),
      ...(o.documents.length ? [{ t: 'links' as const, items: o.documents.map((d) => ({ label: `${d.filename ?? d.kind} ${when(d.created_at)}`, file: 'order_document', query: { order_id: o.id, id: d.id } })) }] : [])] },
    { t: 'card', title: 'Move the order', blocks: !mayMove ? [text('Production and Admin move orders along. You can add notes.', true)] : [o.next.length === 0 ? text('This order is at the end of its flow.', true) : { t: 'buttons', acts: moves }, ...stepFix('order', o.id, orderSteps(o.status, jobs ?? [])), ...(['shipped', 'delivered'].includes(o.status) && orderSteps(o.status, jobs ?? []).length === 0 ? [text(STEP_FIX.jobs, true)] : [])] },
    ...(o.customer_phone ? [{ t: 'buttons' as const, acts: callActs({ order: o.id }, o.customer_phone) }] : []),
    { t: 'card', title: 'Email', blocks: [...(mayText ? [text(callFirst(o.customer_phone!), true)] : []), { t: 'buttons', acts: [act('record_email', 'Send email', { fields: { order: o.id }, done: 'Sent.', inputs: [input('body', EMAIL_LABEL, { kind: 'long', required: true, max: 4000 })] })] }] },
    ...(await mailCard(staff, o.id)),
    { t: 'thread', title: 'Text', lines: texts.map((t) => ({ who: `${t.signer}, ${t.status}`, text: t.body, at: when(t.created_at), mine: true })), reply: mayText ? act('text_send', 'Send text', { fields: { order: o.id }, done: 'The text is on its way.', inputs: [input('body', 'Message (signed with your first name)', { kind: 'long', required: true, max: 480 })] }) : undefined },
    ...(mayText ? replyActs(replies, 'order', o.id, o.customer_name, o.number) : o.customer_phone ? [text('This order is closed, so no text can be sent about it.', true)] : []),
    { t: 'card', title: 'Notes and history', blocks: [{ t: 'buttons', acts: [act('order_note', 'Add note', { fields: { id: o.id }, done: 'Note added.', inputs: [input('note', 'Note', { kind: 'long', required: true, max: 2000 })] })] },
      { t: 'table', head: ['When', 'What'], rows: o.events.map((e) => [`${when(e.at)}${e.by ? `, ${e.by}` : ''}`, e.kind === 'note' ? (e.note ?? '') : `${e.kind.replace(/_/g, ' ')}${e.to ? `: ${STATUS_LABEL[e.to] ?? e.to}` : ''}${e.note ? ` (${e.note})` : ''}`]) }] }
  ];
  return { path, title: `Order ${o.number}`, kicker: orderLabel(o), live: ['orders', 'leads'], up: '/staff/orders', blocks };
};

// ---- fulfilment (src/app/staff/fulfilment/page.tsx)
const FFILTERS: Array<[string, string]> = [['', 'Open'], ['issues', 'Problems'], ['late', 'Late'], ['unrouted', 'Needs a shop'], ['blanks_ordered', 'Blanks ordered'], ['printing', 'Printing'], ['shipped', 'Shipped'], ['delivered', 'Delivered'], ['cancelled', 'Cancelled']];
export const fulfilment: Builder = async ({ staff, path, query }) => {
  const f = query.get('filter') ?? '';
  const filter = FFILTERS.some(([k]) => k === f) ? f : '';
  const r = (await read<{ rows: Array<{ id: string; number: string; status: string; issue: string | null; item: string; order_number: string; order_id: string; shop_name: string | null; provider_name: string | null; ship_due: string | null; late: boolean; created_at: string; quantity: number }>; counts: { issues: number; open: number; late: number } }>(staff, 'staff_read', 'fulfilment', { filter }))!;
  return { path, title: 'Fulfilment', purpose: 'Each paid order line, at the print shop that makes it.', live: ['fulfilment'], up: '/staff',
    chips: FFILTERS.map(([k, t]) => ({ label: t, path: k ? `/staff/fulfilment?filter=${k}` : '/staff/fulfilment', on: k === filter })),
    blocks: [
      { t: 'tiles', items: [{ k: 'Open jobs', v: String(r.counts.open), path: '/staff/fulfilment' }, { k: 'Problems', v: String(r.counts.issues), path: '/staff/fulfilment?filter=issues', warn: r.counts.issues > 0 }, { k: 'Late', v: String(r.counts.late), path: '/staff/fulfilment?filter=late', warn: r.counts.late > 0 }] },
      { t: 'links', items: [{ label: 'Print shops', path: '/staff/print-shops' }, { label: 'Blanks providers', path: '/staff/blanks' }] },
      { t: 'list', search: true, empty: 'No jobs here.', rows: r.rows.map((j) => row(j.id, `${j.number}, order ${j.order_number}`, { detail: join(j.item, j.shop_name ?? 'No shop', j.ship_due ? `ship by ${j.ship_due}` : null, j.issue ? (JOB_ISSUE[j.issue] ?? j.issue) : null, when(j.created_at)),
        badge: { text: j.late ? 'Late' : (JOB_STATUS[j.status] ?? j.status), tone: j.late || j.issue ? 'bad' : tone(j.status) }, path: `/staff/fulfilment/${j.id}` })) }] };
};

// ---- one job (src/app/staff/fulfilment/[id]/page.tsx)
interface JobFull {
  id: string; number: string; status: string; issue: string | null; issue_note: string | null; item: string; order_id: string; order_number: string; order_status: string; customer_name: string; province: string;
  shop_id: string | null; shop_name: string | null; provider_name: string | null; quantity: number; revenue_cents: number; shipping_cents: number; blanks_cost_cents: number; print_cost_cents: number;
  platform_fee_cents: number; payout_cents: number; margin_cents: number; white_label: boolean; print_due: string | null; ship_due: string | null; carrier: string | null; tracking: string | null; late: boolean;
  pos: Array<{ id: string; number: string; status: string; total_cents: number; sent_at: string | null; confirmed_at: string | null; expected_on: string | null; carrier: string | null; tracking: string | null; provider_ref: string | null; problem_note: string | null; lines: Array<{ style: string; color: string; size: string; qty: number }> }>;
  events: Array<{ at: string; kind: string; actor: string; note: string | null; by: string | null }>;
  shops: Array<{ id: string; name: string; price_cents: number | null; open_pieces: number }>;
  payout: { status: string; eligible_at: string; transfer_id: string | null } | null;
  qc: Qc; reprint_of_number: string | null; claims: Array<{ id: string; number: string; kind: string; status: string }>;
}
const stepInputs = (s: string) => {
  const f = [...(s === 'printed' || s === 'shipped' ? [input('waive', 'If quality check photos are missing, the reason', { hint: 'For example: the shop emailed the photos' })] : []), ...(s === 'shipped' ? [input('carrier', 'Carrier'), input('tracking', 'Tracking')] : [])];
  return f.length ? f : undefined;
};
const STEPS = ['blanks_shipped', 'blanks_received', 'printing', 'printed', 'shipped', 'delivered'];
export const job: Builder = async ({ staff, path, segs }) => {
  const id = segs[0]!;
  const j = UUID.test(id) ? await read<JobFull>(staff, 'staff_read', 'fulfilment_job', { id }) : null;
  if (!j) return null;
  const may = staff.role === 'admin' || staff.role === 'production';
  const open = !['shipped', 'delivered', 'cancelled'].includes(j.status);
  const next = STEPS.filter((s) => STEPS.indexOf(s) > STEPS.indexOf(j.status) || ['routed', 'blanks_ordered', 'unrouted'].includes(j.status));
  const blocks: DBlock[] = [
    ...(j.reprint_of_number ? [text(`Reprint of job ${j.reprint_of_number}.`, true)] : []),
    text(`${j.item}. Order ${j.order_number} for ${j.customer_name}, ships to ${j.province}.`),
    { t: 'links', items: [{ label: `Open order ${j.order_number}`, path: `/staff/orders/${j.order_id}` }] },
    ...(j.issue ? [{ t: 'card' as const, title: JOB_ISSUE[j.issue] ?? 'Problem', tone: 'next' as const, blocks: [text(j.issue_note ?? ''), ...(may ? [{ t: 'buttons' as const, acts: [act('fulfilment_act', 'Problem solved', { fields: { id: j.id, do: 'clear' }, inputs: [input('note', 'What was done')], done: 'Cleared.', quiet: true })] }] : [])] }] : []),
    { t: 'card', title: 'Route', blocks: [
      { t: 'kv', rows: [['Print shop', j.shop_name ?? 'None yet'], ['Blanks from', j.provider_name ?? 'None yet'], ['Print by', j.print_due ?? ''], ['Ship by', j.ship_due ?? ''], ['Tracking', j.tracking ? `${j.carrier ?? ''} ${j.tracking}` : '']] },
      ...(j.shop_id ? [{ t: 'links' as const, items: [{ label: `Open ${j.shop_name}`, path: `/staff/print-shops/${j.shop_id}` }] }] : []),
      ...(may && open && ['unrouted', 'routed', 'blanks_ordered'].includes(j.status) ? [{ t: 'buttons' as const, acts: [
        act('fulfilment_act', 'Route again (best shop)', { fields: { id: j.id, do: 'route' }, done: 'Routed.' }),
        ...(j.shop_id ? [act('fulfilment_act', 'Route to another shop', { fields: { id: j.id, do: 'route', skip: 'true' }, done: 'Routed.', quiet: true })] : []),
        ...(j.shops.length ? [act('fulfilment_act', 'Send to this shop', { fields: { id: j.id, do: 'route' }, done: 'Routed.', quiet: true, inputs: [{ name: 'shop_id', label: 'Shop', kind: 'select' as const, required: true, options: j.shops.map((s) => ({ value: s.id, label: `${s.name}${s.price_cents !== null ? `, ${cad(s.price_cents)}` : ''}, ${s.open_pieces} pieces open` })) }] })] : [])] }] : [])] },
    { t: 'card', title: 'Blanks purchase orders', blocks: [
      ...(j.pos.length === 0 ? [text('None. A purchase order is made when a provider has every size in stock.', true)] : [{ t: 'list' as const, empty: '', rows: j.pos.map((p) => row(p.id, `${p.number}, ${cad(p.total_cents)}`, { detail: join(p.lines.map((l) => `${l.qty} x ${l.style} ${l.color} ${l.size}`).join(', '), p.sent_at ? `Sent ${when(p.sent_at)}` : 'Not sent', p.confirmed_at ? `confirmed ${when(p.confirmed_at)}` : null, p.expected_on ? `arriving ${p.expected_on}` : null, p.provider_ref ? `their ref ${p.provider_ref}` : null, p.tracking ? `${p.carrier ?? ''} ${p.tracking}` : null, p.problem_note), badge: { text: PO_STATUS[p.status] ?? p.status, tone: tone(p.status) } })) }]),
      ...(may && j.pos.some((p) => p.status === 'draft' || p.status === 'sent') ? [{ t: 'buttons' as const, acts: [act('fulfilment_act', 'Send the purchase order now', { fields: { id: j.id, do: 'po_send' }, done: 'Sent to the provider.', quiet: true })] }] : [])] },
    ...(j.status !== 'cancelled' && j.qc.enabled ? [{ t: 'card' as const, title: 'Quality check', blocks: [
      { t: 'list' as const, empty: '', rows: j.qc.shots.map((s) => row(s.code, `${s.label.charAt(0).toUpperCase() + s.label.slice(1)}, before ${(JOB_STATUS[s.before] ?? s.before).toLowerCase()}`, { detail: s.photo_id ? 'Photo added.' : 'Not added yet.', badge: s.photo_id ? { text: 'Added', tone: 'ok' as const } : { text: 'Missing', tone: 'bad' as const } })) },
      { t: 'links' as const, items: j.qc.shots.filter((s) => s.photo_id).map((s) => ({ label: `See the photo: ${s.label}`, file: 'qc_photo', query: { id: s.photo_id! } })) },
      text(j.qc.checked_at ? 'Checks ticked when the job was printed.' : `When it is marked printed, tick: ${j.qc.checks.map((c) => c.label).join('; ')}.`, true)] }] : []),
    ...(j.claims.length ? [{ t: 'card' as const, title: 'Problems the customer reported', blocks: [{ t: 'list' as const, empty: '', rows: j.claims.map((c) => row(c.id, c.number, { detail: `${c.kind.replace(/_/g, ' ')}, ${c.status.replace(/_/g, ' ')}`, path: `/staff/claims/${c.id}` })) }] }] : []),
    { t: 'card', title: 'Money', blocks: [{ t: 'kv', rows: [['Line as sold', cad(j.revenue_cents)], ['Shipping share', cad(j.shipping_cents)], ['Blanks', cad(j.blanks_cost_cents)], j.white_label ? ['Platform fee', cad(j.platform_fee_cents)] : ['Shop price', cad(j.print_cost_cents)],
      ['Paid to the shop', cad(j.payout_cents)], ['Zillions keeps', cad(j.margin_cents)], ['Payout', j.payout ? `${PAYOUT_STATUS[j.payout.status] ?? j.payout.status}, ${when(j.payout.eligible_at)}` : 'When it ships']] }] },
    ...(may && !open && j.status !== 'cancelled' ? [{ t: 'card' as const, title: 'Steps', blocks: [text(`This job is ${(JOB_STATUS[j.status] ?? j.status).toLowerCase()}.`), ...stepFix('job', j.id, jobSteps(j.status))] }] : []),
    ...(may && open && j.status !== 'unrouted' ? [{ t: 'card' as const, title: 'Move it on', blocks: [text('The shop does this in its portal. Use it when the shop asks you to.', true), { t: 'buttons' as const, acts: next.map((s) => act('fulfilment_act', `Mark ${(JOB_STATUS[s] ?? s).toLowerCase()}`, { fields: { id: j.id, do: 'step', to: s }, quiet: true, done: 'Saved.',
      inputs: stepInputs(s) })) }, ...stepFix('job', j.id, jobSteps(j.status))] }] : []),
    ...(may && open ? [{ t: 'card' as const, title: 'Problem or cancel', blocks: [{ t: 'buttons' as const, acts: [
      act('fulfilment_act', 'Flag a problem', { fields: { id: j.id, do: 'issue' }, quiet: true, done: 'Flagged. A To-do is open.', inputs: [{ name: 'kind', label: 'Kind', kind: 'select' as const, required: true, options: Object.entries(JOB_ISSUE).map(([value, label]) => ({ value, label })) }, input('note', 'What happened', { kind: 'long', max: 2000 })] }),
      act('fulfilment_act', 'Cancel this job', { fields: { id: j.id, do: 'cancel' }, quiet: true, done: 'Cancelled.', confirm: 'Cancel this job?' })] }] }] : []),
    { t: 'card', title: 'History', blocks: [{ t: 'table', head: ['When', 'What'], rows: j.events.map((e) => [`${when(e.at)}, ${e.by ?? e.actor}`, jobEvent(e)]) }] }
  ];
  return { path, title: `Job ${j.number}`, kicker: `${JOB_STATUS[j.status] ?? j.status}${j.late ? ', late' : ''}`, live: ['fulfilment'], up: '/staff/fulfilment', blocks };
};

// ---- problems (src/app/staff/claims/page.tsx)
const CFILTERS: Array<[string, string]> = [['', 'Open and in hand'], ['open', 'Waiting'], ['reprinting', 'Reprinting'], ['refund_pending', 'Refund on its way'], ['resolved', 'Resolved'], ['declined', 'Closed'], ['all', 'All']];
export const claims: Builder = async ({ staff, path, query }) => {
  const f = query.get('filter') ?? '';
  const filter = CFILTERS.some(([k]) => k === f) ? f : '';
  const r = (await read<{ rows: Array<{ id: string; number: string; kind: string; status: string; order_number: string; order_id: string; customer_name: string; pieces: number; shop_name: string | null; created_at: string }>; counts: { open: number; working: number } }>(staff, 'staff_read', 'claims', { filter }))!;
  return { path, title: 'Problems', purpose: 'Decide each one within a business day.', live: ['claims'], up: '/staff',
    chips: CFILTERS.map(([k, t]) => ({ label: t, path: k ? `/staff/claims?filter=${k}` : '/staff/claims', on: k === filter })),
    blocks: [
      { t: 'tiles', items: [{ k: 'Waiting for a decision', v: String(r.counts.open), path: '/staff/claims?filter=open', warn: r.counts.open > 0 }, { k: 'Being made right', v: String(r.counts.working), path: '/staff/claims' }] },
      { t: 'list', search: true, empty: 'No problems here.', rows: r.rows.map((c) => row(c.id, `${c.number}, order ${c.order_number}`, { detail: join(c.customer_name, `${CLAIM_KIND[c.kind] ?? c.kind}${c.pieces > 0 ? `, ${c.pieces} pieces` : ''}`, c.shop_name ?? 'No shop', when(c.created_at)), badge: { text: CLAIM_STATUS[c.status] ?? c.status, tone: tone(c.status === 'open' ? 'waiting' : c.status) }, path: `/staff/claims/${c.id}` })) }] };
};

// ---- one problem report (src/app/staff/claims/[id]/page.tsx)
interface Claim {
  id: string; number: string; kind: string; status: string; note: string; sizes: Record<string, number>; pieces: number; fault: string | null; resolution: string | null; refund_cents: number;
  shop_charge_cents: number; order_id: string; order_number: string; order_status: string; customer_name: string; left_to_refund_cents: number; job_id: string | null; job_number: string | null;
  shop_id: string | null; shop_name: string | null; reprint_job_id: string | null; reprint_number: string | null; decided_by_name: string | null; decided_at: string | null; created_at: string;
  photos: Array<{ id: string }>; shops: Array<{ id: string; name: string }>; sizes_ordered: Record<string, number>;
}
export const claim: Builder = async ({ staff, path, segs }) => {
  const id = segs[0]!;
  const c = UUID.test(id) ? await read<Claim>(staff, 'staff_read', 'claim', { id }) : null;
  if (!c) return null;
  const may = ['admin', 'support', 'production'].includes(staff.role);
  const fault = { name: 'fault', label: 'Whose fault', kind: 'select' as const, required: true, options: Object.entries(CLAIM_FAULT).map(([value, label]) => ({ value, label })) };
  const blocks: DBlock[] = [
    text(`${CLAIM_KIND[c.kind] ?? c.kind} on order ${c.order_number} for ${c.customer_name}, sent ${whenEnd(c.created_at)}`),
    { t: 'links', items: [{ label: `Open order ${c.order_number}`, path: `/staff/orders/${c.order_id}` }, ...(c.job_id ? [{ label: `Open job ${c.job_number}: compare with the shop's quality check photos`, path: `/staff/fulfilment/${c.job_id}` }] : [])] },
    { t: 'card', title: 'What the customer says', blocks: [text(c.note), { t: 'kv', rows: [['Pieces', c.pieces > 0 ? Object.entries(c.sizes).map(([s, q]) => `${s} ${q}`).join(', ') : 'Not given (the whole line)'], ['Ordered', Object.entries(c.sizes_ordered).map(([s, q]) => `${s} ${q}`).join(', ')], ['Job', c.job_number ?? 'None'], ['Print shop', c.shop_name ?? 'None']] },
      c.photos.length ? { t: 'links', items: c.photos.map((p, i) => ({ label: `Photo ${i + 1}`, file: 'claim_photo', query: { id: p.id } })) } : text('No photos.', true)] },
    ...(c.status !== 'open' ? [{ t: 'card' as const, title: 'Decision', blocks: [{ t: 'kv' as const, rows: [['Outcome', CLAIM_STATUS[c.status] ?? c.status], ['Fault', c.fault ? CLAIM_FAULT[c.fault] ?? c.fault : ''], ['Answer to the customer', c.resolution ?? ''], ...(c.reprint_number ? [['Reprint', c.reprint_number] as [string, string]] : []), ...(c.refund_cents > 0 ? [['Refund', cad(c.refund_cents)] as [string, string]] : []), ...(c.shop_charge_cents > 0 ? [['Charged to the shop', cad(c.shop_charge_cents)] as [string, string]] : []), ['By', `${c.decided_by_name ?? ''}${c.decided_at ? `, ${when(c.decided_at)}` : ''}`]] }, ...(c.reprint_job_id ? [{ t: 'links' as const, items: [{ label: 'Open the reprint job', path: `/staff/fulfilment/${c.reprint_job_id}` }] }] : [])] }] : []),
    ...(may && c.status === 'open' ? [
      { t: 'card' as const, title: 'Reprint', tone: 'next' as const, blocks: [text('The pieces reported are reprinted and shipped to the customer at no cost to them. When the shop is at fault, it reprints at no charge and pays the blanks at cost.', true),
        { t: 'form' as const, act: act('claim_act', 'Reprint', { fields: { id: c.id, do: 'reprint' }, done: 'Reprint sent to the shop.', inputs: [fault, { name: 'shop_id', label: 'Shop', kind: 'select', value: '', options: [{ value: '', label: 'Same shop if active' }, ...c.shops.map((s) => ({ value: s.id, label: s.name }))] }, input('note', 'Note to the customer (optional)', { max: 2000 })] }) }] },
      { t: 'card' as const, title: 'Refund', blocks: [text(`Up to ${cad(c.left_to_refund_cents)}. Finance gets a To-do to send it; the report closes when the refund is recorded.`, true),
        { t: 'form' as const, act: act('claim_act', 'Approve refund', { fields: { id: c.id, do: 'refund' }, quiet: true, done: 'Approved. Finance has the To-do.', inputs: [fault, input('amount', 'Amount ($)', { kind: 'number', required: true }), input('note', 'Note to the customer (optional)', { max: 2000 })] }) }] },
      { t: 'card' as const, title: 'Answer without a change', blocks: [{ t: 'form' as const, act: act('claim_act', 'Send the answer', { fields: { id: c.id, do: 'decline' }, quiet: true, done: 'Sent to the customer.', inputs: [input('note', 'The reason, in a kind sentence the customer reads', { kind: 'long', required: true, max: 2000 })] }) }] }] : []),
    ...(may && ['reprinting', 'reprint_shipped', 'refund_pending'].includes(c.status) ? [{ t: 'card' as const, title: 'Close it', blocks: [{ t: 'form' as const, act: act('claim_act', 'Mark resolved', { fields: { id: c.id, do: 'resolve' }, quiet: true, done: 'Resolved.', inputs: [input('note', 'What was done')] }) }] }] : []),
    ...(may ? [{ t: 'card' as const, title: 'Note on the order', blocks: [{ t: 'form' as const, act: act('claim_act', 'Add note', { fields: { id: c.id, do: 'note' }, quiet: true, done: 'Noted.', inputs: [input('note', 'Note', { required: true, max: 1000 })] }) }] }] : [])
  ];
  return { path, title: `Report ${c.number}`, kicker: CLAIM_STATUS[c.status] ?? c.status, live: ['claims'], up: '/staff/claims', blocks };
};
