// The email catalogue of Zillions. Each template is a pure function of its variables; the database queues a job with the
// template code and variables (zil.email_jobs) and the minute tick renders it here in the Zillions theme.
// Ported from the platform catalogue this business copies from (see docs/handoff/BUILD_PLAN.md, "Emails"), with the nouns of a merch shop.
import type { Block, EmailContent } from './theme.ts';

type V = Record<string, unknown>;
type Ctx = { origin: string };
type Template = { trigger: string; category: 'transactional' | 'staff' | 'marketing'; build: (v: V, c: Ctx) => EmailContent };

const s = (v: unknown, fallback = ''): string => (typeof v === 'string' && v.trim() ? v.trim() : fallback);
const hi = (v: V): string => (s(v.first_name) ? `Hi ${s(v.first_name)},` : 'Hi,');
const p = (text: string): Block => ({ kind: 'p', text });
const h = (text: string): Block => ({ kind: 'h', text });
const button = (text: string, href: string): Block => ({ kind: 'button', text, href });
const note = (text: string): Block => ({ kind: 'note', text });

function orderRows(v: V): Array<[string, string]> {
  const items = Array.isArray(v.items) ? (v.items as Array<{ name?: string; detail?: string; total?: string }>) : [];
  const rows: Array<[string, string]> = items.map((i) => [`${s(i.name)} (${s(i.detail)})`, s(i.total)]);
  rows.push(['Subtotal', s(v.subtotal)]);
  if (s(v.discount)) rows.push(['Discount', `-${s(v.discount)}`]);
  rows.push(['Shipping', s(v.shipping)], ['Tax', s(v.tax)], ['Total', s(v.total)]);
  return rows;
}
const quoteLink = (v: V, c: Ctx) => `${c.origin}/q/${s(v.quote_token)}`;
function quoteRows(v: V): Array<[string, string]> {
  const items = Array.isArray(v.items) ? (v.items as Array<{ name?: string; detail?: string; total?: string }>) : [];
  const rows: Array<[string, string]> = items.map((i) => [`${s(i.name)} (${s(i.detail)})`, s(i.total)]);
  rows.push(['Subtotal', s(v.subtotal)]);
  if (s(v.discount)) rows.push(['Discount', `-${s(v.discount)}`]);
  rows.push(['Total before shipping and tax', s(v.total_before_tax)]);
  return rows;
}
const orderLink = (v: V, c: Ctx) => `${c.origin}/order/${s(v.order_token)}`;
const leadLink = (v: V, c: Ctx) => `${c.origin}/staff/leads/${s(v.lead_id)}`;

export const TEMPLATES: Record<string, Template> = {
  account_sign_in_link: {
    trigger: 'A customer asks to sign in', category: 'transactional',
    build: (v) => ({ subject: 'Your Zillions sign-in link', preheader: 'Use this link within 15 minutes to sign in.',
      blocks: [h('Sign in to Zillions'), p(hi(v)), p('Use the button below to sign in. The link works once and for 15 minutes.'), button('Sign in', s(v.link)),
        note('If you did not ask for this link, you can ignore this email. Nobody can sign in without it.')] })
  },
  account_security_notice: {
    trigger: 'A sign-in to an existing customer account', category: 'transactional',
    build: (v, c) => ({ subject: 'New sign-in to your Zillions account', preheader: 'Your account was opened with a sign-in link.',
      blocks: [h('New sign-in'), p(`Your Zillions account was opened with a sign-in link on ${s(v.when, 'today')} (Toronto time).`),
        p('If this was you, there is nothing to do.'), p('If it was not you, reply to this email and we will secure your account.'), button('View your orders', `${c.origin}/account/orders`)] })
  },
  customer_account_created: {
    trigger: 'First sign-in of a new customer', category: 'transactional',
    build: (v, c) => ({ subject: 'Welcome to Zillions', preheader: 'Your account is ready. Your orders and artwork live here.',
      blocks: [h('Your account is ready'), p('Thanks for joining Zillions. Your account keeps your orders, their status and your receipts in one place.'),
        p('You sign in with a link we send to this email address. There is no password to remember.'), button('Browse the catalogue', `${c.origin}/catalog`)] })
  },
  customer_continue_order: {
    trigger: 'A checkout was started and left unpaid for an hour', category: 'transactional',
    build: (v, c) => ({ subject: `Your Zillions order ${s(v.order_number)} is waiting`, preheader: 'Your cart is saved. Finish paying when you are ready.',
      blocks: [h('Finish your order'), p(hi(v)), p(`You started order ${s(v.order_number)} and it is saved. Your items are still in your cart on the device you used.`),
        { kind: 'table', rows: orderRows(v) }, button('Return to checkout', `${c.origin}/cart`), note('Need a hand or a custom quote? Reply to this email.')] })
  },
  customer_request_received: {
    trigger: 'A quote request, contact message or print shop application is sent', category: 'transactional',
    build: (v) => ({ subject: 'We got your request', preheader: 'A person at Zillions will reply within one business day.',
      blocks: [h('Request received'), p(hi(v)), p('Thanks for writing to Zillions. A person on our team reads every request and replies within one business day.'),
        { kind: 'table', rows: [['Your request', s(v.summary, 'Message')], ...(s(v.estimate) ? [['Estimate', s(v.estimate)] as [string, string]] : [])] },
        note(s(v.estimate) ? 'The estimate is a range. Your final price is confirmed in the quote we send.' : 'You can reply to this email to add details or artwork.')] })
  },
  customer_payment_receipt: {
    trigger: 'A payment succeeds', category: 'transactional',
    build: (v, c) => ({ subject: `Receipt for Zillions order ${s(v.order_number)}`, preheader: `We received ${s(v.total)}. Thank you.`,
      blocks: [h('Payment received'), p(hi(v)), p(`We received your payment of ${s(v.total)} (CAD) for order ${s(v.order_number)}.`), { kind: 'table', rows: orderRows(v) },
        button('View your order', orderLink(v, c)), note('Keep this email as your receipt.')] })
  },
  customer_payment_failed: {
    trigger: 'A payment fails', category: 'transactional',
    build: (v, c) => ({ subject: `Payment for order ${s(v.order_number)} did not go through`, preheader: 'No money was taken. You can try again with the same cart.',
      blocks: [h('Payment did not go through'), p(hi(v)), p(`Your payment for order ${s(v.order_number)} was not completed, so no money was taken.`),
        p('Your cart is saved. You can try again with the same card or another one.'), button('Try again', `${c.origin}/cart`), note('If it keeps happening, reply to this email and we will help.')] })
  },
  customer_order_confirmed: {
    trigger: 'An order is paid', category: 'transactional',
    build: (v, c) => ({ subject: `Order ${s(v.order_number)} is confirmed`, preheader: 'Your order is with our production team.',
      blocks: [h('Order confirmed'), p(hi(v)), p(`Order ${s(v.order_number)} is confirmed and with our production team.`),
        { kind: 'table', rows: [['Order', s(v.order_number)], ['Ships to', s(v.ship_to)], ...(s(v.expected_to) ? [['Expected delivery', `${s(v.expected_from)} to ${s(v.expected_to)}`] as [string, string]] : [])] },
        p('We check your artwork before printing. If anything needs your attention we will email you first.'), button('Follow your order', orderLink(v, c))] })
  },
  customer_order_in_production: {
    trigger: 'Staff start production on an order', category: 'transactional',
    build: (v, c) => ({ subject: `Order ${s(v.order_number)} is in production`, preheader: 'Your merch is being made now.',
      blocks: [h('Your order is in production'), p(hi(v)), p(`Order ${s(v.order_number)} is on the production floor. Your approved artwork is being printed or stitched now.`),
        ...(s(v.expected_to) ? [p(`Expected delivery: ${s(v.expected_from)} to ${s(v.expected_to)}.`)] : []), button('Follow your order', orderLink(v, c))] })
  },
  customer_order_shipped: {
    trigger: 'Staff mark an order shipped', category: 'transactional',
    build: (v, c) => ({ subject: `Order ${s(v.order_number)} has shipped`, preheader: 'Your merch is on its way.',
      blocks: [h('Your order is on its way'), p(hi(v)), p(`Order ${s(v.order_number)} has left our shop and is on its way to ${s(v.ship_to, 'you')}.`),
        { kind: 'table', rows: [['Order', s(v.order_number)], ...(s(v.tracking) ? [['Tracking', s(v.tracking)] as [string, string]] : []), ...(s(v.expected_to) ? [['Expected delivery', `${s(v.expected_from)} to ${s(v.expected_to)}`] as [string, string]] : [])] },
        button('Follow your order', orderLink(v, c)), note('Something not right when it arrives? Reply within 14 days with a photo and we will make it right.')] })
  },
  customer_order_delivered: {
    trigger: 'Staff mark an order delivered', category: 'transactional',
    build: (v, c) => ({ subject: `Order ${s(v.order_number)} was delivered`, preheader: 'We hope it looks great. Tell us how we did.',
      blocks: [h('Your order was delivered'), p(hi(v)), p(`Order ${s(v.order_number)} was delivered. We hope your merch looks as good as the proof.`),
        p('A short review helps other teams choose with confidence. Reply to this email with a line or two, and a photo if you have one.'),
        button('See your order', orderLink(v, c)), note('If anything arrived misprinted or damaged, reply within 14 days with a photo and we will reprint it.')] })
  },
  customer_order_cancelled: {
    trigger: 'Staff cancel an order', category: 'transactional',
    build: (v, c) => ({ subject: `Order ${s(v.order_number)} was cancelled`, preheader: 'Any payment is refunded to your card.',
      blocks: [h('Your order was cancelled'), p(hi(v)), p(`Order ${s(v.order_number)} was cancelled. Any payment for it is refunded to the card you used, and you get a separate email when the refund is sent.`),
        button('See your order', orderLink(v, c)), note('Did not expect this? Reply to this email and a person on the team will help.')] })
  },
  customer_order_refunded: {
    trigger: 'The payment provider records a full refund of an order', category: 'transactional',
    build: (v, c) => ({ subject: `Refund for order ${s(v.order_number)}`, preheader: 'Your refund is on its way to your card.',
      blocks: [h('Your refund is on its way'), p(hi(v)), p(`We refunded ${s(v.refunded, s(v.total))} for order ${s(v.order_number)} to the card you used. Banks usually show it within 5 to 10 business days.`),
        button('See your order', orderLink(v, c))] })
  },
  customer_game_code: {
    trigger: 'A discount game prize is claimed', category: 'transactional',
    build: (v, c) => ({ subject: 'Your Zillions discount code', preheader: `${s(v.prize)}. Valid until ${s(v.expires)}.`,
      blocks: [h('You won'), p(hi(v)), p(`Here is your code for ${s(v.prize)}.`), { kind: 'code', text: s(v.code) },
        p(`Enter it at checkout. It works once and is valid until ${s(v.expires)}.`), button('Start your order', `${c.origin}/catalog`)] })
  },
  customer_quote_ready: {
    trigger: 'Staff send a quote', category: 'transactional',
    build: (v, c) => ({ subject: `Your Zillions quote ${s(v.quote_number)}`, preheader: `${s(v.total_before_tax)} before shipping and tax. Open until ${s(v.expires)}.`,
      blocks: [h('Your quote is ready'), p(hi(v)), p(`Here is quote ${s(v.quote_number)}. It is open until ${s(v.expires)}.`), { kind: 'table', rows: quoteRows(v) }, ...(s(v.note) ? [p(s(v.note))] : []),
        button('See the quote and approve it', quoteLink(v, c)), note('Shipping and tax are added for your province when you approve. Questions? Reply to this email.')] })
  },
  customer_quote_reminder: {
    trigger: 'A sent quote is close to its last day and has no answer', category: 'transactional',
    build: (v, c) => ({ subject: `Your quote ${s(v.quote_number)} is open until ${s(v.expires)}`, preheader: `${s(v.total_before_tax)} before shipping and tax.`,
      blocks: [h('Your quote is still open'), p(hi(v)), p(`Quote ${s(v.quote_number)} for ${s(v.total_before_tax)} (before shipping and tax) is open until ${s(v.expires)}. After that day the prices may change.`),
        button('See the quote', quoteLink(v, c)), note('Want a change to the quote? Reply to this email and we will send a new one.')] })
  },
  customer_quote_expired: {
    trigger: 'A sent quote passes its last day with no answer', category: 'transactional',
    build: (v, c) => ({ subject: `Your quote ${s(v.quote_number)} has expired`, preheader: 'Ask for a new one at any time.',
      blocks: [h('Your quote has expired'), p(hi(v)), p(`Quote ${s(v.quote_number)} was open until ${s(v.expires)} and has now closed.`), p('Still planning the order? Ask for a new quote and we will send it the same business day.'),
        button('Ask for a new quote', `${c.origin}/quote`)] })
  },
  customer_quote_withdrawn: {
    trigger: 'Staff withdraw a sent quote', category: 'transactional',
    build: (v, c) => ({ subject: `Quote ${s(v.quote_number)} was withdrawn`, preheader: 'A new quote will follow, or reply to this email.',
      blocks: [h('We withdrew your quote'), p(hi(v)), p(`Quote ${s(v.quote_number)} is no longer open. If a new quote is on its way you will get it by email.`), button('Ask for a quote', `${c.origin}/quote`)] })
  },
  staff_quote_approved: {
    trigger: 'A customer approves a quote', category: 'staff',
    build: (v, c) => ({ subject: `Quote ${s(v.quote_number)} approved`, preheader: `${s(v.customer_name)}, ${s(v.total_before_tax)} before shipping and tax.`,
      blocks: [h('Quote approved'), p(`${s(v.customer_name)} approved quote ${s(v.quote_number)}. Order ${s(v.order_number)} was made and is waiting for payment.`), { kind: 'table', rows: quoteRows(v) },
        button('Open the order', `${c.origin}/staff/orders/${s(v.order_id)}`)] })
  },
  staff_quote_declined: {
    trigger: 'A customer declines a quote', category: 'staff',
    build: (v, c) => ({ subject: `Quote ${s(v.quote_number)} declined`, preheader: s(v.reason, 'No reason given.'),
      blocks: [h('Quote declined'), p(`${s(v.customer_name)} declined quote ${s(v.quote_number)} (${s(v.total_before_tax)} before shipping and tax).`), p(s(v.reason) ? `Their reason: ${s(v.reason)}` : 'They gave no reason.'),
        button('Open the quote', `${c.origin}/staff/quotes/${s(v.quote_id)}`)] })
  },
  staff_quote_request_new: {
    trigger: 'A new lead from any public form', category: 'staff',
    build: (v, c) => ({ subject: `New ${s(v.kind, 'lead')} lead`, preheader: s(v.summary),
      blocks: [h('New lead'), p(s(v.summary, 'A new lead came in.')), ...(s(v.estimate) ? [p(`Estimate shown to the customer: ${s(v.estimate)}.`)] : []), button('Open the lead', leadLink(v, c)),
        note('Take it in the portal so the rest of the team knows it has an owner.')] })
  },
  staff_request_waiting: {
    trigger: 'A lead has no owner after the set hours', category: 'staff',
    build: (v, c) => ({ subject: 'A lead is still waiting for an owner', preheader: `No one has taken it in ${s(String(v.hours ?? ''), '24')} hours.`,
      blocks: [h('Lead still waiting'), p(`A ${s(v.kind, 'new')} lead has had no owner for ${s(String(v.hours ?? ''), '24')} hours.`), button('Open the lead', leadLink(v, c))] })
  },
  customer_proof_ready: {
    trigger: 'Staff send an artwork proof', category: 'transactional',
    build: (v, c) => ({ subject: `Your proof for order ${s(v.order_number)} is ready`, preheader: 'Check it and approve it, or ask for changes.',
      blocks: [h('Your proof is ready'), p(hi(v)), p(`Proof ${s(String(v.proof_version ?? ''), '1')} for order ${s(v.order_number)} is ready. Please check every word, colour, size and placement: we print exactly what you approve.`),
        ...(s(v.proof_note) ? [p(s(v.proof_note))] : []), button('See the proof and approve it', `${c.origin}/sign/${s(v.sign_token)}`),
        note('Something to change? Open the proof and choose Ask for changes. Production starts once you approve.')] })
  },
  customer_proof_reminder: {
    trigger: 'A sent proof has no answer after the set days', category: 'transactional',
    build: (v, c) => ({ subject: `Your proof for order ${s(v.order_number)} is waiting`, preheader: 'Production starts once you approve it.',
      blocks: [h('Your proof is waiting'), p(hi(v)), p(`Proof ${s(String(v.proof_version ?? ''), '1')} for order ${s(v.order_number)} is waiting for your answer. Production starts once you approve it.`),
        button('Open your order', orderLink(v, c)), note('On the order page choose Review and approve.')] })
  },
  staff_proof_approved: {
    trigger: 'A customer signs a proof', category: 'staff',
    build: (v, c) => ({ subject: `Proof approved on order ${s(v.order_number)}`, preheader: `${s(v.customer_name)} signed proof ${s(String(v.proof_version ?? ''))}.`,
      blocks: [h('Proof approved'), p(`${s(v.customer_name)} approved and signed proof ${s(String(v.proof_version ?? ''))} of order ${s(v.order_number)}.`),
        p(v.in_production === true ? 'The order is paid and has moved to production.' : 'The order moves to production once it is paid.'), button('Open the order', `${c.origin}/staff/orders/${s(v.order_id)}#proofs`)] })
  },
  staff_proof_changes: {
    trigger: 'A customer asks for changes to a proof', category: 'staff',
    build: (v, c) => ({ subject: `Changes asked on order ${s(v.order_number)}`, preheader: s(v.changes),
      blocks: [h('Changes asked'), p(`${s(v.customer_name)} asked for changes to proof ${s(String(v.proof_version ?? ''))} of order ${s(v.order_number)}.`), p(`Their words: ${s(v.changes)}`),
        button('Open the order', `${c.origin}/staff/orders/${s(v.order_id)}#proofs`), note('Send a new proof from the order page when it is ready.')] })
  },
  staff_order_paid: {
    trigger: 'An order is paid', category: 'staff',
    build: (v, c) => ({ subject: `Order ${s(v.order_number)} paid: ${s(v.total)}`, preheader: `Ships to ${s(v.ship_to)}.`,
      blocks: [h('New paid order'), p(`Order ${s(v.order_number)} was paid in full.`), { kind: 'table', rows: orderRows(v) }, button('Open orders', `${c.origin}/staff/orders`)] })
  },
  staff_payment_failed: {
    trigger: 'A payment fails or does not match the order', category: 'staff',
    build: (v, c) => ({ subject: `Payment problem on order ${s(v.order_number)}`, preheader: s(v.reason),
      blocks: [h('Payment problem'), p(`Order ${s(v.order_number)} (${s(v.total)}): ${s(v.reason, 'the payment failed.')}`), button('Open orders', `${c.origin}/staff/orders`)] })
  },
  staff_site_alert: {
    trigger: 'The site finds a problem with its email queue or jobs', category: 'staff',
    build: (v, c) => ({ subject: 'Zillions site alert', preheader: s(v.problem),
      blocks: [h('Site alert'), p(s(v.problem, 'The site found a problem.')), p('The site keeps trying. You get one more email when it clears.'), button('Open the staff portal', `${c.origin}/staff`)] })
  },
  staff_site_recovered: {
    trigger: 'The problem of a site alert has cleared', category: 'staff',
    build: (v) => ({ subject: 'Zillions site recovered', preheader: 'The earlier problem has cleared.',
      blocks: [h('Site recovered'), p(`This has cleared: ${s(v.problem)}`), ...(s(v.since) ? [note(`It started ${s(v.since)} (Toronto time).`)] : [])] })
  },
  staff_job_failed: {
    trigger: 'A scheduled job fails (once a day per job)', category: 'staff',
    build: (v, c) => ({ subject: `Scheduled job failed: ${s(v.job)}`, preheader: 'The job runs again on its next turn.',
      blocks: [h('Job failed'), p(`The scheduled job "${s(v.job)}" failed (${s(v.error, 'error')}). It runs again on its next turn.`), button('Open the staff portal', `${c.origin}/staff`)] })
  }
};

export const TEMPLATE_CODES = Object.keys(TEMPLATES);
