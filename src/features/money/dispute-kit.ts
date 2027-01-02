import { stop } from '@almash/kit/time';
import { count } from '@/lib/count';
// The card dispute kit as plain sections of lines: the cover letter first, then what proves the order was ordered,
// approved, made, checked, shipped and delivered. The staff route prints it as a PDF; a unit test reads the sections.
export interface DisputeKit {
  dispute: { id: string; status: string; amount_cents: number; reason: string | null; evidence_due_at: string | null };
  business: { name: string; origin: string; support_email: string };
  order: null | { id: string; number: string; placed_at: string; paid_at: string | null; status: string; total_cents: number; paid_cents: number; refunded_cents: number; subtotal_cents: number; shipping_cents: number; tax_cents: number;
    discount_cents: number; customer_name: string | null; customer_email: string | null; customer_phone: string | null; shipping_address: Record<string, string> | null; tracking: string | null };
  items: Array<Record<string, unknown>>;
  timeline: Array<{ at: string; what: string; note: string | null }>;
  proofs: Array<{ version: number; status: string; sent_at: string | null; decided_at: string | null; signed_by: string | null }>;
  jobs: Array<{ number: string; status: string; carrier: string | null; tracking: string | null; shipped_at: string | null; delivered_at: string | null; qc_checked_at: string | null; qc_photos: number }>;
  emails: Array<{ template: string; queued_at: string; sent: boolean }>;
  claims: Array<{ number: string; kind: string; status: string; resolution: string | null; refund_cents: number; at: string }>;
  payments: Array<{ kind: string; amount_cents: number; method: string | null; at: string }>;
}
export interface KitSection { title: string; lines: string[] }

const cad = (c: number) => `$${(c / 100).toLocaleString('en-CA', { minimumFractionDigits: 2, maximumFractionDigits: 2 })} CAD`;
const at = (iso: string | null) => (iso ? new Date(iso).toLocaleString('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false }) + ' (Toronto)' : 'not recorded');
const words = (s: string | null | undefined) => (s ?? '').replace(/_/g, ' ');

export function disputeKitSections(k: DisputeKit): KitSection[] {
  const o = k.order;
  const out: KitSection[] = [];
  const delivered = k.jobs.filter((j) => j.delivered_at);
  const approved = k.proofs.filter((p) => p.status === 'approved');
  out.push({ title: 'Cover letter', lines: [
    `To the card issuer, about dispute ${k.dispute.id} for ${cad(k.dispute.amount_cents)}${k.dispute.reason ? ` (reason given: ${words(k.dispute.reason)})` : ''}.`,
    o ? `${k.business.name} (${k.business.origin}) makes custom printed merchandise to order. The cardholder, ${o.customer_name ?? 'the customer'}, placed order ${o.number} on ${at(o.placed_at)} and paid ${cad(o.paid_cents)} by card.`
      : `${k.business.name} (${k.business.origin}) makes custom printed merchandise to order. This dispute could not be matched to an order in our records; the payment details are below.`,
    ...(o ? [
      approved.length ? `The customer approved the artwork proof in writing before anything was printed (${approved.map((p) => `version ${p.version} on ${at(p.decided_at)}${p.signed_by ? `, signed by ${p.signed_by}` : ''}`).join('; ')}).` : 'The order did not need an artwork proof, or none was approved yet.',
      k.jobs.some((j) => j.qc_checked_at) ? `Each print job passed a quality check with photos before it shipped (${k.jobs.reduce((n, j) => n + j.qc_photos, 0)} photos on file).` : '',
      delivered.length ? `The order was delivered: ${delivered.map((j) => `${j.carrier ?? 'carrier'} ${j.tracking ?? ''} on ${at(j.delivered_at)}`).join('; ')}.` : (k.jobs.some((j) => j.shipped_at) ? 'The order has shipped; tracking is below.' : ''),
      k.claims.length ? `The customer reported ${count(k.claims.length, 'problem')}, ${k.claims.length === 1 ? 'answered' : 'each answered'} below.` : 'The customer reported no problem to us before the dispute.',
      o.refunded_cents > 0 ? `${cad(o.refunded_cents)} was already refunded to the card.` : 'No refund was owed under the terms the customer accepted at checkout.'
    ].filter(Boolean) : []),
    `We ask that the dispute be decided in our favour. Contact: ${k.business.support_email}.`
  ] });
  if (o) {
    const a = o.shipping_address ?? {};
    out.push({ title: 'Order', lines: [
      `Order ${o.number}, placed ${at(o.placed_at)}, paid ${at(o.paid_at)}, status ${words(o.status)}.`,
      `Customer: ${o.customer_name ?? ''}, ${o.customer_email ?? ''}${o.customer_phone ? `, ${o.customer_phone}` : ''}.`,
      `Ship to: ${[a.line1, a.line2, a.city, a.province, a.postal_code].filter(Boolean).join(', ')}.`,
      `Products ${cad(o.subtotal_cents)}, discount ${cad(o.discount_cents)}, shipping ${cad(o.shipping_cents)}, tax ${cad(o.tax_cents)}, total ${cad(o.total_cents)}.`,
      ...k.items.map((i) => `Item: ${String(i.quantity ?? '')} x ${String(i.product_name ?? i.name ?? 'custom product')}${i.print_method ? `, ${words(String(i.print_method))}` : ''}${i.color ? `, ${String(i.color)}` : ''}, ${cad(Number(i.line_total_cents ?? 0))}.`)
    ] });
  }
  out.push({ title: 'Payments', lines: k.payments.length ? k.payments.map((p) => `${at(p.at)}: ${words(p.kind)} ${cad(p.amount_cents)}${p.method ? ` by ${words(p.method)}` : ''}.`) : ['No payment row is recorded.'] });
  out.push({ title: 'Artwork proofs', lines: k.proofs.length ? k.proofs.map((p) => `Version ${p.version}: sent ${at(p.sent_at)}, ${words(p.status)}${p.decided_at ? ` ${at(p.decided_at)}` : ''}${p.signed_by ? `, signed by ${p.signed_by}` : ''}.`) : ['No proof on this order.'] });
  out.push({ title: 'Production, quality check and delivery', lines: k.jobs.length ? k.jobs.map((j) => `Job ${j.number}: ${words(j.status)}; quality check ${j.qc_checked_at ? at(j.qc_checked_at) : 'not recorded'} (${j.qc_photos} photos); shipped ${at(j.shipped_at)}${j.carrier ? ` by ${j.carrier}` : ''}${j.tracking ? `, tracking ${j.tracking}` : ''}; delivered ${stop(at(j.delivered_at))}`) : ['No print job is recorded.'] });
  out.push({ title: 'Order history', lines: k.timeline.map((e) => `${at(e.at)}: ${words(e.what)}${e.note ? ` (${e.note})` : ''}.`) });
  out.push({ title: 'Emails sent to the customer', lines: k.emails.length ? k.emails.map((e) => `${at(e.queued_at)}: ${words(e.template.replace(/^customer_/, ''))}${e.sent ? '' : ' (queued)'}.`) : ['None recorded.'] });
  out.push({ title: 'Problem reports', lines: k.claims.length ? k.claims.map((c) => `${c.number} on ${at(c.at)}: ${words(c.kind)}, ${words(c.status)}${c.resolution ? `. ${c.resolution}` : ''}${c.refund_cents > 0 ? `. Refunded ${cad(c.refund_cents)}` : ''}.`) : ['None.'] });
  return out.filter((s) => s.lines.length > 0);
}
