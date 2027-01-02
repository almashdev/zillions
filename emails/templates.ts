// The email catalogue of Zillions. Each template is a pure function of its variables; the database queues a job with the
// template code and variables (zil.email_jobs) and the minute tick renders it here in the Zillions theme.
// Ported from the platform catalogue this business copies from (see docs/handoff/BUILD_PLAN.md, "Emails"), with the nouns of a merch shop.
import { newProductLine } from '../src/lib/product-news.ts';
import { markTogether } from '@almash/kit/email';
import { greetingWords, type GreetingRow } from '@almash/kit/greetings/model';
import type { Block, EmailContent, Rendered } from './theme.ts';

type V = Record<string, unknown>;
type Ctx = { origin: string };
type Template = { trigger: string; category: 'transactional' | 'staff' | 'marketing'; build: (v: V, c: Ctx) => EmailContent };

const s = (v: unknown, fallback = ''): string => (typeof v === 'string' && v.trim() ? v.trim() : fallback);
/** A web address as people say it, without https. */
const bare = (v: unknown): string => s(v).replace(/^https:\/\//, '');
const hi = (v: V): string => (s(v.first_name) ? `Hi ${s(v.first_name)},` : 'Hi,');
const p = (text: string): Block => ({ kind: 'p', text });
const h = (text: string): Block => ({ kind: 'h', text });
/** What the team wrote, one paragraph for each line. */
const paras = (message: unknown): Block[] => s(message).split(/\n+/).map((x) => x.trim()).filter(Boolean).map(p);
const button = (text: string, href: string): Block => ({ kind: 'button', text, href });
const note = (text: string): Block => ({ kind: 'note', text });
const doc = (v: V, more: Array<[string, string]> = []): Block[] => [{ kind: 'table', rows: [['Document', s(v.document_title)], ['Number', s(v.document_number)], ...more] }];
const steps = (...items: string[]): Block => ({ kind: 'steps', items });
/** The open details of a data check, one line each. */
const details = (v: V): Block[] => (Array.isArray(v.items) && v.items.length > 0 ? [{ kind: 'list', items: (v.items as unknown[]).map((i) => s(i)).filter(Boolean) }] : []);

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
const invoiceLink = (v: V, c: Ctx) => `${c.origin}/invoice/${s(v.token)}`;
function invoiceRows(v: V): Array<[string, string]> {
  const lines = Array.isArray(v.lines) ? (v.lines as Array<{ name?: string; detail?: string; total?: string }>) : [];
  return [...lines.map((l): [string, string] => [`${s(l.name)} (${s(l.detail)})`, s(l.total)]), ...(s(v.tax) ? [[s(v.tax_label, 'Tax'), s(v.tax)] as [string, string]] : []), ['Total', s(v.total)], ['Pay by', s(v.due)]];
}
/** How to pay an invoice: the amount, the address and the number that matches it. The answer for the bank's question is on the page only. */
const invoicePay = (v: V): Block[] => s(v.etransfer_email)
  ? [p(`Send an Interac e-Transfer of ${s(v.left)} to ${s(v.etransfer_email)} and put ${s(v.number)} in the message. If your bank asks for a security question, its answer is on the invoice page.`)]
  : [p(`Reply to this email and we tell you how to pay. Put ${s(v.number)} in the message of your payment.`)];
const orderLink = (v: V, c: Ctx) => `${c.origin}/order/${s(v.order_token)}`;
const changeLink = (v: V, c: Ctx) => `${orderLink(v, c)}#change`;
/** A change to a confirmed order: what would be different and what it does to the total. */
const changed = (v: V, price = true): Block[] => [{ kind: 'list', items: (Array.isArray(v.changes) ? v.changes : []).map((i) => s(i)).filter(Boolean) }, ...(price && s(v.note) ? [p(s(v.note))] : []),
  ...(price ? [{ kind: 'table', rows: [['Total now', s(v.old_total)], ['New total, tax and shipping included', s(v.new_total)], ...(s(v.more) ? [['More to pay', s(v.more)]] : s(v.less) ? [['Comes back to you', s(v.less)]] : [])] as Array<[string, string]> } as Block] : [])];
const CHANGE_END: Record<string, [string, string]> = { accepted: ['Your order is changed', 'Your order has this change now. The price stays the same.'], declined: ['The change was not possible', 'We could not make this change. Your order stays as it was.'],
  withdrawn: ['The change was taken back', 'We took this change back. You do not have to do anything, and your order stays as it was.'], expired: ['The change ended', 'This change ended before it was accepted. Your order stays as it was.'] };
/** How to pay by Interac e-Transfer: the same facts as the order page. A partner store has no address of ours, so it says who to write to. */
const etransferBlocks = (v: V): Block[] => s(v.etransfer_email)
  ? [{ kind: 'table', rows: [['Amount', s(v.amount)], ['Send to', s(v.etransfer_email)], ['Message', s(v.order_number)]] },
    steps('Open your bank app and choose Interac e-Transfer.', 'Send the exact amount to the address above.', 'Put the order number in the message, so we match it to you.', 'If your bank asks for a security question, use the question and answer on your order page. Keep the answer out of the message.', 'Press I sent the e-Transfer on your order page.'), p('We accept it by hand and then email your receipt.')]
  : [p(`Write to ${s(v.contact, 'us')} with order ${s(v.order_number)} and we will tell you how to pay. Nothing has been charged.`)];
/** Where a form left unfinished opens again: the page it was begun on, else the form's own page. */
const FORM_PAGE: Record<string, string> = { quote: '/quote', contact: '/contact', checkout: '/checkout', partner: '/partners', print_shop: '/for-print-shops' };
const finishPath = (form: string, about: string) => /^\/[a-z0-9]/i.test(about) ? about : FORM_PAGE[form] ?? '/contact';
const leadLink = (v: V, c: Ctx) => `${c.origin}/staff/leads/${s(v.lead_id)}`;

export const TEMPLATES: Record<string, Template> = {
  account_sign_in_link: {
    trigger: 'A customer asks to sign in', category: 'transactional',
    build: (v) => ({ subject: 'Your Zillions sign-in link', preheader: 'Use this link within 15 minutes to sign in.',
      blocks: [h('Sign in to Zillions'), p(hi(v)), p('Use the button below to sign in. The link works once and for 15 minutes.'), button('Sign in', s(v.link)),
        note('If you did not ask for this link, you can ignore this email. Nobody can sign in without it.')] })
  },
  account_email_confirm: {
    trigger: 'A customer asks to change the sign-in email of the account', category: 'transactional',
    build: (v) => (v.taken === true ? { subject: 'This address has a Zillions account already', preheader: 'Nothing was changed.',
      blocks: [h('This address has an account already'), p(hi(v)), p(`Somebody asked to use this address for another Zillions account, ${s(v.account)}. It has an account of its own, so nothing was changed.`), p('Are both accounts yours? Reply to this email and we join them.')] }
      : { subject: 'Confirm your new email', preheader: 'Use this link within an hour.',
        blocks: [h('Confirm your new email'), p(hi(v)), p('Somebody asked to sign in to a Zillions account with this address from now on.'), { kind: 'table', rows: [['The account', s(v.account)]] }, p('Is that your account? Use the button below. The link works once and for an hour.'), button('Confirm this address', s(v.link)),
          note('You do not know that account, or you did not ask for this? Ignore this email. Nothing changes without it.')] })
  },
  account_email_changed: {
    trigger: 'A customer confirmed a new sign-in email. It goes to the old address', category: 'transactional',
    build: (v) => ({ subject: 'Your Zillions sign-in email changed', preheader: 'You sign in with your new address now.',
      blocks: [h('Your sign-in email changed'), p(hi(v)), p('Your Zillions account has a new email. Sign in with the new address from now on. This address does not open the account any more.'), p('If this was not you, reply to this email at once and we will secure your account.')] })
  },
  account_merge_confirm: {
    trigger: 'Support or an Admin ask to join two accounts of one person. It goes to the address of the account that closes', category: 'transactional',
    build: (v, c) => ({ subject: 'Are both of these Zillions accounts yours?', preheader: 'We join them only when you confirm it here.',
      blocks: [h('Join your two accounts'), p(hi(v)), p('We were asked to join your account with another one.'), { kind: 'table', rows: [['This account', s(v.other)], ['Goes into', s(v.email)], ...(Array.isArray(v.what) && v.what.length ? [['What moves', v.what.join(', ')] as [string, string]] : [])] },
        p('Are both yours? Use the button below. Whoever signs in to the second account then sees your orders, quotes and messages. The link works once and for three days.'), button('Look and confirm', `${c.origin}/account/email?t=${s(v.token)}&join=1`),
        note('You do not know the second address? Do not press the button. Nothing is joined without it. Reply to this email and tell us.')] })
  },
  account_merged: {
    trigger: 'Support or an Admin join two accounts of one person. It goes to both addresses', category: 'transactional',
    build: (v, c) => ({ subject: 'Your two Zillions accounts are one now', preheader: 'Your orders are in one place.',
      blocks: [h('Your accounts are joined'), p(hi(v)), p('You had two accounts with us. Your orders, quotes and points are in one place now.'), { kind: 'table', rows: [['We write to', s(v.email)], ['You can also sign in with', s(v.other)]] },
        p('To sign in, ask for a link with either address.'), button('View your orders', `${c.origin}/account/orders`), note('Is one of these addresses not yours? Reply to this email and we put it right.')] })
  },
  account_security_notice: {
    trigger: 'A sign-in to an existing customer account', category: 'transactional',
    build: (v, c) => ({ subject: 'New sign-in to your Zillions account', preheader: 'Your account was opened with a sign-in link.',
      blocks: [h('New sign-in'), p(`Your Zillions account was opened with a sign-in link on ${s(v.when, 'today')} (Toronto time).`),
        p('If this was you, there is nothing to do.'), p('If it was not you, reply to this email and we will secure your account.'), button('View your orders', `${c.origin}/account/orders`)] })
  },
  applicant_application_received: {
    trigger: 'Someone applies for a Zillions role in the app', category: 'transactional',
    build: (v, c) => ({ subject: `Your application: ${s(v.role, 'Zillions')}`.slice(0, 78), preheader: 'We have your application. Here is what happens next.',
      blocks: [h('We have your application'), p(hi(v)), p(`Thanks for applying for ${s(v.role, 'a role')} at Zillions.`),
        h('What happens next'), steps('We read your application.', 'You record a short video interview at any time that suits you.', 'You have a short conversation with a person.', 'We make an offer.'),
        button('See our open roles', `${c.origin}/careers`), note('There are no tests of any kind. If we need anything else we will write to this address.')] })
  },
  customer_account_created: {
    trigger: 'First sign-in of a new customer', category: 'transactional',
    build: (v, c) => ({ subject: 'Welcome to Zillions', preheader: 'Your account is ready. Your orders and artwork live here.',
      blocks: [h('Your account is ready'), p('Thanks for joining Zillions. Your account keeps your orders, their status and your receipts in one place.'),
        p('You sign in with a link we send to this email address. There is no password to remember.'), button('Browse the catalogue', `${c.origin}/catalog`)] })
  },
  customer_continue_order: {
    trigger: 'A checkout was started and left unpaid for an hour', category: 'transactional',
    build: (v, c) => ({ subject: `Your Zillions order ${s(v.order_number)} is waiting`, preheader: 'Your order is saved. Finish paying when you are ready.',
      blocks: [h('Finish your order'), p(hi(v)), p(`You started order ${s(v.order_number)} and it is saved. Open it on any device to see how to pay.`),
        { kind: 'table', rows: orderRows(v) }, button('Finish paying', orderLink(v, c)), note('Need a hand or a custom quote? Reply to this email.')] })
  },
  customer_etransfer_steps: {
    trigger: 'An order is placed while cards are off: how to pay by Interac e-Transfer', category: 'transactional',
    build: (v, c) => ({ subject: `How to pay for order ${s(v.order_number)}`, preheader: `Send ${s(v.amount)} by Interac e-Transfer. Your order starts when it arrives.`,
      blocks: [h('One step left: pay'), p(hi(v)), p(`Order ${s(v.order_number)} is saved. It starts as soon as your payment of ${s(v.amount)} arrives.`), ...etransferBlocks(v),
        button('Open your order', orderLink(v, c)), { kind: 'table', rows: orderRows(v) }, note('Your order page has buttons to copy each detail, and your invoice as a PDF.')] })
  },
  customer_etransfer_reminder: {
    trigger: 'An e-Transfer order is still unpaid after the set days and the customer has not said it was sent', category: 'transactional',
    build: (v, c) => ({ subject: `Order ${s(v.order_number)} is waiting for your e-Transfer`, preheader: `We have not seen ${s(v.amount)} yet. Here are the details again.`,
      blocks: [h('Your order is waiting'), p(hi(v)), p(s(v.part_paid) ? `We received ${s(v.part_paid)} for order ${s(v.order_number)}. It starts when the rest, ${s(v.amount)}, arrives. Here is how to pay it:` : `We have not seen a payment for order ${s(v.order_number)} yet, so it has not started. Here is how to pay:`), ...etransferBlocks(v),
        button('Open your order', orderLink(v, c)), note(`Already sent it? Press I sent the e-Transfer on your order page and we will look for it.${s(v.part_paid) ? '' : ' Changed your mind? You can cancel there too. Nothing was charged.'}`)] })
  },
  customer_cart_approved: {
    trigger: 'The person a cart was shared with approves it', category: 'transactional',
    build: (v, c) => ({ subject: 'Your shared cart is approved', preheader: 'Open the cart to place the order.',
      blocks: [h('Your cart is approved'), p('The person you sent your cart to approved it. Open the cart to see their answer and place the order.'), button('Open the cart', `${c.origin}/cart/shared/${s(v.cart_token)}`),
        note('Prices are worked out again when you open the cart. Did you not share a cart? Then you can ignore this email.')] })
  },
  customer_cart_changes: {
    trigger: 'The person a cart was shared with asks for a change', category: 'transactional',
    build: (v, c) => ({ subject: 'A change is asked for your shared cart', preheader: 'Open the cart to read what to change.',
      blocks: [h('A change to your cart'), p('The person you sent your cart to asked for a change. Open the cart to read it, put it in your own cart, make the change and share a new link.'), button('Open the cart', `${c.origin}/cart/shared/${s(v.cart_token)}`),
        note('Did you not share a cart? Then you can ignore this email.')] })
  },
  customer_message_received: {
    trigger: 'A new email arrives at our address, or a visitor leaves an email address in the chat', category: 'transactional',
    build: (v) => s(v.via) === 'chat'
      ? { subject: 'We have your email from the chat', preheader: 'If you leave the chat, our answer comes here.',
          blocks: [h('We can reach you here'), p(hi(v)), p('You left this address in the chat on our site. If you leave before a person on our team answers, the answer comes to this email.'), note('You did not chat with us? Somebody typed your address by mistake. You can ignore this email.')] }
      : { subject: 'We got your email', preheader: 'A person at Zillions will reply within one business day.',
          blocks: [h('Your email arrived'), p(hi(v)), p('Thanks for writing to Zillions. A person on our team reads every email and replies within one business day.'), note('You can reply to this email to add details or artwork.')] }
  },
  customer_finish_request: {
    trigger: 'An hour after a form was left unfinished, once, to a person who agreed to news and offers', category: 'marketing',
    build: (v, c) => ({ subject: `Your ${s(v.form_name, 'form')} is not sent yet`, preheader: 'Pick up where you left off. It takes a few minutes.',
      blocks: [h('Finish what you started'), p(hi(v)), p(`You began a ${s(v.form_name, 'form')} on our site and it was not sent, so we do not have the details yet. Open it again when you are ready.`),
        button(s(v.form) === 'checkout' ? 'Go back to checkout' : 'Finish and send it', `${c.origin}${finishPath(s(v.form), s(v.about))}`), note('Rather tell us in your own words? Reply to this email and a person will help.')] })
  },
  customer_request_declined: {
    trigger: 'Staff press Decline on a request', category: 'transactional',
    build: (v) => ({ subject: 'About your request to Zillions', preheader: 'We cannot take this one on. Here is why.',
      blocks: [h('We cannot take this one on'), p(hi(v)), p('Thank you for asking us. We looked at your request and we cannot do this one:'), ...paras(v.words), note('Could it work another way? Reply to this email and tell us what can change.')] })
  },
  customer_request_needs_info: {
    trigger: 'Staff press Ask for details on a request', category: 'transactional',
    build: (v) => ({ subject: 'We need one more thing for your request', preheader: s(v.reply_by) ? `Please answer by ${s(v.reply_by)}.` : 'Reply to this email with the answer.',
      blocks: [h('One more thing'), p(hi(v)), p('We are working on your request and need to know:'), ...paras(v.words), p(s(v.reply_by) ? `Reply to this email by ${s(v.reply_by)} and we carry on right away.` : 'Reply to this email and we carry on right away.')] })
  },
  customer_payment_due: {
    trigger: 'On the set days (5, 10, 20 and 30 to start with) while money is owed; an order never paid gets the first one only', category: 'transactional',
    build: (v, c) => ({ subject: `${s(v.amount)} is still to pay on order ${s(v.order_number)}`, preheader: 'The ways to pay are on your order page.',
      blocks: [h('A payment is still open'), p(hi(v)), p(`${s(v.part_paid) ? `We received ${s(v.part_paid)} for order ${s(v.order_number)}. ` : ''}${s(v.amount)} is still to pay${s(v.part_paid) ? '' : ` for order ${s(v.order_number)}`}.${v.started === true ? '' : ' Your order starts when it arrives.'}`),
        { kind: 'table', rows: orderRows(v) }, button('See how to pay', orderLink(v, c)), ...(s(v.cancel) ? [p(s(v.cancel) === 'page' ? 'Changed your mind? You can cancel on the same page.' : 'Changed your mind? Reply to this email and we cancel it.')] : []),
        note('Paid in the last day or two? Then you can ignore this email. Something not right with the amount? Reply and a person will look at it.')] })
  },
  customer_invoice: {
    trigger: 'Finance presses Send on an invoice without an order', category: 'transactional',
    build: (v, c) => ({ subject: `Invoice ${s(v.number)} from Zillions: ${s(v.total)}`, preheader: `To pay by ${s(v.due)}.`,
      blocks: [h(`Invoice ${s(v.number)}`), p(hi(v)), p(`Here is your invoice. ${s(v.left)} is to pay by ${s(v.due)}.`), { kind: 'table', rows: invoiceRows(v) }, ...paras(v.note), ...invoicePay(v), button('Open the invoice', invoiceLink(v, c)),
        note('The page has a PDF for your records. Something not right? Reply to this email and a person will look at it.')] })
  },
  customer_invoice_reminder: {
    trigger: 'Before the due day of an open invoice and on the set days after it, or Finance presses Send a reminder now', category: 'transactional',
    build: (v, c) => ({ subject: v.late === true ? `Invoice ${s(v.number)} is past its due day` : `Invoice ${s(v.number)} is due ${s(v.due)}`, preheader: `${s(v.left)} is still to pay.`,
      blocks: [h(v.late === true ? 'A payment is late' : 'A payment is due soon'), p(hi(v)), p(v.late === true ? `${s(v.left)} of invoice ${s(v.number)} is still open. It was due ${s(v.due)}.` : `${s(v.left)} of invoice ${s(v.number)} is due ${s(v.due)}.`), ...invoicePay(v), button('Open the invoice', invoiceLink(v, c)),
        note('Paid in the last day or two? Then you can ignore this email. Need more time? Reply and tell us.')] })
  },
  customer_invoice_payment: {
    trigger: 'Finance records a payment on an invoice without an order', category: 'transactional',
    build: (v, c) => ({ subject: v.done === true ? `Invoice ${s(v.number)} is paid` : `We received ${s(v.amount)} for invoice ${s(v.number)}`, preheader: v.done === true ? 'Thank you.' : `${s(v.left)} is still to pay.`,
      blocks: [h('Payment received'), p(hi(v)), p(`Your payment of ${s(v.amount)} for invoice ${s(v.number)} arrived. ${s(v.back) ? `That is ${s(v.back)} more than the invoice asks, and we send it back to you.` : v.done === true ? 'The invoice is paid in full. Thank you.' : `${s(v.left)} is still to pay by ${s(v.due)}.`}`), button('Open the invoice', invoiceLink(v, c))] })
  },
  customer_invoice_changed: {
    trigger: 'An invoice without an order is made void or credited, money goes back on it, or a payment is taken off', category: 'transactional',
    build: (v, c) => {
      const n = s(v.number), a = s(v.amount), why = s(v.why), open = s(v.left) && s(v.left) !== '$0.00' ? `${s(v.left)} is still to pay by ${s(v.due)}.` : 'You owe nothing on it.';
      const say: Record<string, [string, string, string]> = {
        void: [`Invoice ${n} is void`, 'This invoice is void', `Invoice ${n} does not count any more. Please do not pay it.`],
        credit: [`A credit of ${a} on invoice ${n}`, 'We gave you a credit', `We took ${a} off invoice ${n}. ${s(v.back) ? `${s(v.back)} comes back to you.` : open}`],
        refund: [`We sent ${a} back to you`, 'Money is on its way back', `We sent back ${a} of invoice ${n}. A bank can take a day to show it.`],
        mistake: [`A change on invoice ${n}`, 'We put a payment right', `We took a payment of ${a} off invoice ${n}: it was written down by mistake or it did not arrive. This change takes no money from you. ${open}`]
      };
      const [subject, head, text] = say[s(v.what)] ?? say.void!;
      return { subject, preheader: why || 'What changed, and what it means for you.', blocks: [h(head), p(hi(v)), p(text), ...(why ? [p(`Why: ${why}`)] : []), button('Open the invoice', invoiceLink(v, c)), note('A question about this? Reply to this email and a person will look at it.')] };
    }
  },
  customer_order_again: {
    trigger: 'The set number of days after a delivery (60 to start with), once, to a person who agreed to news and offers', category: 'marketing',
    build: (v, c) => ({ subject: 'Time for another order?', preheader: 'Your design is saved. Order it again in a minute.',
      blocks: [h('Need more of the same?'), p(hi(v)), p(`We hope order ${s(v.order_number)} is getting plenty of wear. Your design is saved with us${typeof v.items === 'string' ? `: ${v.items}` : ''}.`), p('Press Order again on your order page, change the sizes or the number of pieces, and check out.'),
        button('Order again', orderLink(v, c)), note('Want something new? Reply to this email and tell us what you have in mind.')] })
  },
  staff_owed_digest: {
    trigger: 'Every morning while money is owed on orders for more than two days', category: 'staff',
    build: (v, c) => {
      const rows = (Array.isArray(v.orders) ? v.orders as V[] : []).map((o): [string, string] => [`${s(o.number)}, ${s(o.name)}`, `${s(o.amount)}, ${s(String(o.days ?? ''))} days${o.said === true ? ', says it was sent' : ''}`]);
      return { subject: `${s(v.total)} is owed on ${s(String(v.count ?? ''))} ${Number(v.count) === 1 ? 'order' : 'orders'}`, preheader: 'The oldest first.',
        blocks: [h('Money still owed'), p('These orders are not fully paid. The customer gets a reminder on the set days. An order that says it was sent waits for you to check the bank.'), { kind: 'table', rows }, button('Open the unpaid orders', `${c.origin}/staff/orders?status=unpaid`),
          ...(Number(v.count) > rows.length ? [note(`The ${rows.length} oldest are shown.`)] : [])] };
    }
  },
  shop_job_week: {
    trigger: 'Monday morning, to a print shop with open jobs or jobs shipped in the last week', category: 'transactional',
    build: (v, c) => {
      const rows = (Array.isArray(v.jobs_open) ? v.jobs_open as V[] : []).map((j): [string, string] => [`${s(j.number)}: ${s(j.item)}`, `${s(j.ship_due) ? `Ship by ${s(j.ship_due)}` : 'No date yet'}${j.late === true ? ', late' : ''}`]);
      const open = Number(v.open ?? 0), late = Number(v.late ?? 0), sent = Number(v.sent ?? 0);
      return { subject: open ? `Your week: ${open} open ${open === 1 ? 'job' : 'jobs'}${late ? `, ${late} late` : ''}` : `Last week you shipped ${sent} ${sent === 1 ? 'job' : 'jobs'}`, preheader: 'Your open jobs, the next to ship first.',
        blocks: [h('Your week'), p(`Hi ${s(v.shop_name, 'there')},`), p(sent ? `In the last seven days you shipped ${sent} ${sent === 1 ? 'job' : 'jobs'}, worth ${s(v.earned)} to you. Thank you.` : 'Here is what is open at your shop.'),
          ...(rows.length ? [{ kind: 'table', rows } as Block] : []), ...(late ? [p('A late job: add the tracking number if it shipped, or report the delay with a new date.')] : []), button('Open your jobs', `${c.origin}/shop`)] };
    }
  },
  customer_request_received: {
    trigger: 'A quote request, contact message, print shop application or partner application is sent', category: 'transactional',
    build: (v) => ({ subject: 'We got your request', preheader: 'A person at Zillions will reply within one business day.',
      blocks: [h('Request received'), p(hi(v)), p('Thanks for writing to Zillions. A person on our team reads every request and replies within one business day.'),
        { kind: 'table', rows: [['Your request', s(v.summary, 'Message')], ...(s(v.estimate) ? [['Estimate', s(v.estimate)] as [string, string]] : [])] },
        note(s(v.estimate) ? 'The estimate is a range. Your final price is confirmed in the quote we send.' : 'You can reply to this email to add details or artwork.')] })
  },
  customer_payment_receipt: {
    trigger: 'A payment succeeds', category: 'transactional',
    build: (v, c) => ({ subject: `Receipt for Zillions order ${s(v.order_number)}`, preheader: `We received ${s(v.received, s(v.total))}. Thank you.`,
      blocks: [h('Payment received'), p(hi(v)), p(`We received your payment of ${s(v.received, s(v.total))} (CAD) for order ${s(v.order_number)}.${s(v.left) ? ` ${s(v.left)} is still to pay. You can pay it on your order page.` : ''}`), { kind: 'table', rows: [...orderRows(v), ...(s(v.method) ? [['Paid by', s(v.method)] as [string, string]] : [])] },
        button('View your order', orderLink(v, c)), p('Need an invoice for your records?'), button('Download the invoice (PDF)', `${orderLink(v, c)}/invoice`), note('Keep this email as your receipt.')] })
  },
  customer_etransfer_declined: {
    trigger: 'Finance press The e-Transfer did not work on an order', category: 'transactional',
    build: (v, c) => ({ subject: `Your e-Transfer for order ${s(v.order_number)} did not work`, preheader: `${s(v.amount)} is still to pay. Here is why.`,
      blocks: [h('Your e-Transfer did not work'), p(hi(v)), p(`We could not take the e-Transfer for order ${s(v.order_number)}:`), ...paras(v.reason), p(`${s(v.amount)} is still to pay. The steps are on your order page: the address, the message to write and the security answer.`),
        { kind: 'table', rows: orderRows(v) }, button('See how to send it again', `${orderLink(v, c)}?pay=etransfer`), note('Did the money leave your account? Your bank gives it back when an e-Transfer is not taken. Reply to this email if something is not clear.')] })
  },
  customer_payment_extra: {
    trigger: 'Money arrived that the order did not owe: paid twice, too much, or on a cancelled order', category: 'transactional',
    build: (v, c) => ({ subject: `${s(v.extra)} more than order ${s(v.order_number)} needed`, preheader: 'We keep it apart from the order. You do not need to do anything.',
      blocks: [h('More came in than your order needed'), p(hi(v)), p(s(v.on_order) ? `${s(v.arrived)} arrived for order ${s(v.order_number)}. ${s(v.on_order)} of it is on the order. The other ${s(v.extra)} is more than the order needed.`
        : `${s(v.arrived)} arrived for order ${s(v.order_number)}, ${v.why === 'cancelled' ? 'but the order is cancelled' : v.why === 'double' ? 'but the order was paid already' : 'but that is not the amount the order needs'}.`),
        p(v.method === 'etransfer' ? `A person on the team looks at the ${s(v.extra)} and gives it back, or credits it to another order of yours. You get an email when that is done.` : `A person on the team looks at the ${s(v.extra)} and gives it back to the card you paid with. You get an email when that is done.`),
        button('See your order', orderLink(v, c)), note('Was this money for another order? Reply to this email with its number.')] })
  },
  customer_payment_refunded: {
    trigger: 'A part of a payment, or money paid above the order, went back to the customer', category: 'transactional',
    build: (v, c) => ({ subject: `We sent back ${s(v.refunded)} for order ${s(v.order_number)}`, preheader: v.method === 'etransfer' ? 'It went to you by Interac e-Transfer.' : v.method === 'gift_card' ? 'It is back on your gift card.' : 'It goes back to the card you paid with.',
      blocks: [h('Your refund was sent'), p(hi(v)), p(v.over === true ? `You paid ${s(v.refunded)} more than order ${s(v.order_number)} needed. We sent it back. Your order stays as it is.` : `We sent back ${s(v.refunded)} of what you paid for order ${s(v.order_number)}.`),
        p(v.method === 'etransfer' ? 'It went by Interac e-Transfer. Look for the email of your bank and accept it there, unless your bank puts it in your account by itself.' : v.method === 'gift_card' ? 'It is back on the gift card you paid with. The same code works again, on any order.' : 'It goes back to the card you paid with. Banks usually show a card refund within 5 to 10 business days.'),
        ...(s(v.left) ? [p(`${s(v.left)} is still to pay on this order.`)] : []),
        button('See your order', orderLink(v, c)), note('Did it not arrive? Reply to this email and a person on the team looks into it.')] })
  },
  customer_payment_corrected: {
    trigger: 'Finance put an e-Transfer on an order right: taken back, moved, another amount, or money above the order that never arrived', category: 'transactional',
    build: (v, c) => ({ subject: `We put a payment right on order ${s(v.order_number)}`, preheader: s(v.left) ? `This change takes no money from you. ${s(v.left)} is to pay.` : 'This change takes no money from you.',
      blocks: [h('We put a payment right'), p(hi(v)), p(v.extra === true ? `We told you that ${s(v.removed)} more than order ${s(v.order_number)} needed had arrived. That was not right: it did not arrive, so nothing goes back. Your order stays as it is.` : s(v.right_amount) ? `We wrote an e-Transfer of ${s(v.removed)} on order ${s(v.order_number)}. The right amount is ${s(v.right_amount)}, and the order says so now.`
        : s(v.moved_to) ? `We wrote an e-Transfer of ${s(v.removed)} on order ${s(v.order_number)}. It was for your order ${s(v.moved_to)}, so it is there now.` : `We took an e-Transfer of ${s(v.removed)} off order ${s(v.order_number)}. It does not belong to this order, or it did not reach us.`),
        p(`This change takes no money from you.${s(v.left) ? ` ${s(v.left)} is to pay on this order.${v.waits === true ? ' It goes on as soon as that arrives.' : ''}` : ''}`), { kind: 'table', rows: [...orderRows(v), ['Received', s(v.received)]] },
        button(s(v.left) ? 'See how to pay' : 'View your order', orderLink(v, c)), note('Did you pay this amount for this order? Reply to this email with the date, and we will look again.')] })
  },
  customer_order_price_changed: {
    trigger: 'Staff change the price of an order (or its quote) after the customer approved or paid it, with Tell the customer by email on', category: 'transactional',
    build: (v, c) => ({ subject: `The price of order ${s(v.order_number)} changed`, preheader: s(v.left) ? `${s(v.left)} is left to pay.` : s(v.credit) ? `${s(v.credit)} comes back to you.` : `The new total is ${s(v.total)}.`,
      blocks: [h('The price of your order changed'), p(hi(v)), p(`${s(v.what)}.`), ...(s(v.note) ? [p(s(v.note))] : []),
        { kind: 'table', rows: ([['It was', s(v.old_total)], ['New total, tax and shipping included', s(v.total)], ['You paid', s(v.paid)], ['Left to pay', s(v.left)], ['Comes back to you', s(v.credit)]] as Array<[string, string]>).filter(([, x]) => x) },
        ...(s(v.left) ? [p('You can pay what is left on your order page. An older payment page or amount no longer works.')] : s(v.credit) ? [p('Our team checks the refund and sends it the way you paid. You do not have to do anything.')] : [p('There is nothing more to pay.')]),
        button(s(v.left) ? 'See your order and pay' : 'See your order', orderLink(v, c)), note('Is something not right? Reply to this email.')] })
  },
  customer_order_change_asked: {
    trigger: 'Sales, Support or an Admin suggest a change to a confirmed order', category: 'transactional',
    build: (v, c) => ({ subject: `We suggest a change to order ${s(v.order_number)}`, preheader: `Accept or decline it by ${s(v.until)}.`,
      blocks: [h('We suggest a change to your order'), p(hi(v)), ...changed(v), p(`Accept or decline it on your order page by ${s(v.until)}. Until then your order stays as it is.`), button('See the change', changeLink(v, c)), note('Is something not clear? Reply to this email.')] })
  },
  customer_order_change_reminder: {
    trigger: 'A change we suggested waits for the customer for a day (Settings, order, change_remind_days). Once', category: 'transactional',
    build: (v, c) => ({ subject: `A change to order ${s(v.order_number)} waits for you`, preheader: `Accept or decline it by ${s(v.until)}.`,
      blocks: [h('Your answer is needed'), p(hi(v)), p('We suggested this change to your order. It waits for your answer.'), ...changed(v), p(`Without an answer by ${s(v.until)} the order stays as it was.`), button('Answer now', changeLink(v, c))] })
  },
  customer_order_change_result: {
    trigger: 'A change to a confirmed order is accepted at the same price, declined, taken back, or ends without an answer', category: 'transactional',
    build: (v, c) => { const done = v.outcome === 'accepted', [title, line] = CHANGE_END[s(v.outcome)] ?? CHANGE_END.expired!;
      return { subject: `Order ${s(v.order_number)}: ${title.toLowerCase()}`, preheader: done ? 'Your order has the change now.' : 'Your order stays as it was.',
        blocks: [h(title), p(hi(v)), p(line), ...changed(v, done), ...(s(v.reason) ? [p(s(v.reason))] : []), button('See your order', orderLink(v, c)), note('Is something not right? Reply to this email.')] }; }
  },
  customer_payment_failed: {
    trigger: 'A payment fails', category: 'transactional',
    build: (v, c) => ({ subject: `Payment for order ${s(v.order_number)} did not go through`, preheader: 'No money was taken. Your order is saved, so you can try again.',
      blocks: [h('Payment did not go through'), p(hi(v)), p(`Your payment for order ${s(v.order_number)} was not completed, so no money was taken.`),
        p('Your order is saved. You can try again with the same card or another one.'), button('Try again', orderLink(v, c)), note('If it keeps happening, reply to this email and we will help.')] })
  },
  customer_order_confirmed: {
    trigger: 'An order is paid', category: 'transactional',
    build: (v, c) => ({ subject: `Order ${s(v.order_number)} is confirmed`, preheader: 'Your payment is in and your order is confirmed.',
      blocks: [h('Order confirmed'), p(hi(v)), p(`Order ${s(v.order_number)} is confirmed. Thank you.`),
        { kind: 'table', rows: [['Order', s(v.order_number)], ['Ships to', s(v.ship_to)], ...(s(v.expected_to) ? [['Expected delivery', `${s(v.expected_from)} to ${s(v.expected_to)}`] as [string, string]] : [])] },
        p('We check your artwork before printing. If anything needs your attention we will email you first.'), button('Follow your order', orderLink(v, c))] })
  },
  customer_order_in_production: {
    trigger: 'Staff start production on an order', category: 'transactional',
    build: (v, c) => ({ subject: `Order ${s(v.order_number)} is in production`, preheader: 'Your merch is being made now.',
      blocks: [h('Your order is in production'), p(hi(v)), p(`Order ${s(v.order_number)} is being made now, with the artwork you approved.`),
        ...(s(v.expected_to) ? [p(`Expected delivery: ${s(v.expected_from)} to ${s(v.expected_to)}.`)] : []), button('Follow your order', orderLink(v, c))] })
  },
  customer_order_shipped: {
    trigger: 'Staff mark an order shipped', category: 'transactional',
    build: (v, c) => ({ subject: `Order ${s(v.order_number)} has shipped`, preheader: 'Your merch is on its way.',
      blocks: [h('Your order is on its way'), p(hi(v)), p(`Order ${s(v.order_number)} has shipped and is on its way to ${s(v.ship_to, 'you')}.`),
        { kind: 'table', rows: [['Order', s(v.order_number)], ...(s(v.tracking) ? [['Tracking', s(v.tracking)] as [string, string]] : []), ...(s(v.expected_to) ? [['Expected delivery', `${s(v.expected_from)} to ${s(v.expected_to)}`] as [string, string]] : [])] },
        button('Follow your order', orderLink(v, c)), note('Something not right when it arrives? Reply within 14 days with a photo and we will make it right.')] })
  },
  customer_message: {
    trigger: 'The team writes to a customer about an order or a request', category: 'transactional',
    build: (v, c) => ({ subject: `About ${s(v.about, 'your request')}`, preheader: 'A message from the Zillions team.',
      blocks: [h('A message from Zillions'), p(hi(v)), ...paras(v.message), ...(s(v.order_token) ? [button('View your order', orderLink(v, c))] : []), note('Reply to this email to answer us. A person reads every reply.')] })
  },
  customer_chat_reply: {
    trigger: 'Staff answer a live chat after the visitor left the page', category: 'transactional',
    build: (v, c) => ({ subject: 'A reply to your chat with Zillions', preheader: 'We answered the message you left in the chat.',
      blocks: [h('We replied to your chat'), p(hi(v)), p('You left the chat before we could answer. Here is our reply:'), p(s(v.message)),
        button('Open the chat', c.origin), note('Reply to this email, or open the site in the same browser to keep talking in the chat.')] })
  },
  customer_chat_waiting: {
    trigger: 'A live chat waited two hours for a person: once, to a visitor who left the page', category: 'transactional',
    build: (v, c) => ({ subject: 'We still have your question', preheader: 'A person on our team will answer you.',
      blocks: [h('We still have your question'), p(hi(v)), p('You wrote to us in the chat on our site, and a person on our team has not answered you yet. They will, and you do not need to ask again.'),
        p('Want to add something, or is there a date you need it by? Reply to this email.'), button('Open the chat', c.origin), note('Our answer comes to this address if you are no longer on the site.')] })
  },
  customer_order_delivered: {
    trigger: 'Staff mark an order delivered', category: 'transactional',
    build: (v, c) => ({ subject: `Order ${s(v.order_number)} was delivered`, preheader: 'We hope it looks great. Tell us how we did.',
      blocks: [h('Your order was delivered'), p(hi(v)), p(`Order ${s(v.order_number)} was delivered. We hope your merch looks as good as the proof.`),
        p('A short review helps other teams choose with confidence. It takes a minute, and our team reads every one.'),
        button('Review your order', `${c.origin}/review/${s(v.order_token)}`), note('If anything arrived misprinted or damaged, reply within 14 days with a photo and we will reprint it.')] })
  },
  customer_order_cancelled: {
    trigger: 'Staff cancel an order', category: 'transactional',
    build: (v, c) => ({ subject: `Order ${s(v.order_number)} was cancelled`, preheader: v.was_paid === false ? 'Nothing was charged.' : 'Your payment goes back the way you paid.',
      blocks: [h('Your order was cancelled'), p(hi(v)), p(v.was_paid === false ? `Order ${s(v.order_number)} was cancelled. Nothing was charged for it.` : `Order ${s(v.order_number)} was cancelled. Your payment goes back the way you paid, and you get a separate email when the refund is sent.`),
        button('See your order', orderLink(v, c)), note('Did not expect this? Reply to this email and a person on the team will help.')] })
  },
  customer_order_refunded: {
    trigger: 'The payment provider records a full refund of an order', category: 'transactional',
    build: (v, c) => ({ subject: `Refund for order ${s(v.order_number)}`, preheader: 'Your refund is on its way.',
      blocks: [h('Your refund is on its way'), p(hi(v)), p(`We refunded ${s(v.refunded, s(v.total))} for order ${s(v.order_number)} the way you paid. Banks usually show a card refund within 5 to 10 business days.`),
        button('See your order', orderLink(v, c))] })
  },
  customer_game_code: {
    trigger: 'A discount game prize is claimed', category: 'transactional',
    build: (v, c) => ({ subject: 'Your Zillions discount code', preheader: `${s(v.prize)}. Valid until ${s(v.expires)}.`,
      blocks: [h('You won'), p(hi(v)), p(`Here is your code for ${s(v.prize)}.`), { kind: 'code', text: s(v.code) },
        p(`Enter it at checkout. It works once and is valid until ${s(v.expires)}.`), button('Start your order', `${c.origin}/catalog`)] })
  },
  customer_new_products: {
    trigger: 'An Admin presses Send on the New products page, once for each batch, to customers who agreed to news and offers', category: 'marketing',
    build: (v, c) => {
      const all = (Array.isArray(v.products) ? v.products as V[] : []), n = all.length;
      return { subject: n === 1 ? `New at Zillions: ${s(all[0]!.name)}` : `${n} new products at Zillions`, preheader: n > 1 ? all.slice(0, 3).map((x) => s(x.name)).join(', ') : 'See it, put your design on it and watch the price.',
        blocks: [h(n === 1 ? 'Something new to print on' : 'New things to print on'), p(hi(v)), ...(s(v.intro) ? paras(v.intro) : [p(n === 1 ? 'We added a product to the catalogue.' : 'We added these to the catalogue.')]),
          { kind: 'products', products: all.map((x) => ({ title: s(x.name), detail: newProductLine(x), href: `${c.origin}/product/${s(x.slug)}`, src: s(x.photo) ? `${c.origin}${s(x.photo)}` : null })) },
          button('See the catalogue', `${c.origin}/catalog`), note('Put your design on any of them and the price shows as you go.')] };
    }
  },
  // Gift cards (0244)
  customer_gift_card_pay: {
    trigger: 'A person asks for a gift card: how to pay it', category: 'transactional',
    build: (v, c) => ({ subject: `Pay for your Zillions gift card ${s(v.number)}`, preheader: `${s(v.amount)} by Interac e-Transfer. The steps are on one page.`,
      blocks: [h('One step to go'), p(hi(v)), p(`You asked for a gift card of ${s(v.amount)}. Pay it by Interac e-Transfer: the address, the message and the security answer are on the page below.`), button('See how to pay', `${c.origin}/gift-cards/${s(v.token)}`),
        p('When the money is in, we make the card and send it by email.'), note('Changed your mind? Do nothing. The request closes by itself after 30 days and nothing is charged.')] })
  },
  customer_gift_card_paid: {
    trigger: 'Finance record the money of a gift card', category: 'transactional',
    build: (v) => ({ subject: `Receipt for your gift card ${s(v.number)}`, preheader: `We received ${s(v.amount)}. Thank you.`,
      blocks: [h('Payment received'), p(hi(v)), p(`We received ${s(v.amount)} (CAD) for gift card ${s(v.number)}. No tax is charged on a gift card. Tax is part of the order it pays for.`),
        p(s(v.for_name) ? (s(v.send_on) ? `We send the card to ${s(v.for_name)} on ${s(v.send_on)}.` : `The card is on its way to ${s(v.for_name)} by email.`) : 'The card with its code comes in the next email.'), note('Keep this email as your receipt.')] })
  },
  customer_gift_card: {
    trigger: 'A paid gift card on the day it is sent, or again with a new code when staff press Send a new code', category: 'transactional',
    build: (v, c) => ({ subject: s(v.from_name) ? `${s(v.from_name)} sent you a Zillions gift card` : 'Your Zillions gift card', preheader: `${s(v.amount)} to spend on custom merch.`,
      blocks: [h(`${s(v.amount)} to spend`), p(hi(v)), p(s(v.from_name) ? `${s(v.from_name)} sent you a gift card for custom merch: T-shirts, hoodies, hats and more, with your own design.` : 'Here is your gift card for custom merch.'), ...paras(v.message), { kind: 'code', text: s(v.code) },
        p('Design something, check out, and enter this code on the page where you pay. What is left stays on the card for next time.'), button('Start your design', `${c.origin}/catalog`), note('Keep this email: the code is only here, and whoever has it can use it. Lost it? Reply to this email and we send a new code.')] })
  },
  // The one marketing email (0168): the day of a holiday. Its variables are a row of app.greeting_next (kit greetings).
  holiday_greeting: {
    trigger: 'The day of a holiday, from 10 in the morning, to customers who agreed to news and offers, and to the print shops that work with us', category: 'marketing',
    build: (v, c) => {
      const r = v as unknown as GreetingRow, w = greetingWords(r);
      return { subject: w.subject, preheader: w.code ? `${w.code.saves} your next order, until ${w.code.until}.` : w.message,
        blocks: [h(r.greeting), p(w.hello), p(w.message),
          ...(w.code ? [p(`A small gift for your next order: ${w.code.saves}. Enter this code at checkout until ${w.code.until}.`), { kind: 'code', text: w.code.code } as Block] : []),
          ...(w.points ? [p(`We ${w.code ? 'also ' : ''}added ${w.points} to your Zillions Rewards.`)] : []),
          ...(r.solemn || r.partner ? [] : [button('Visit Zillions', c.origin)]),
          ...(w.code ? [note('The code works on one paid order for each person. It does not add up with another discount, and it is not for bundles or quotes.')] : [])] };
    }
  },
  customer_quote_ready: {
    trigger: 'Staff send a quote', category: 'transactional',
    build: (v, c) => ({ subject: `Your Zillions quote ${s(v.quote_number)}`, preheader: `${s(v.total_before_tax)} before shipping and tax. Open until ${s(v.expires)}.`,
      blocks: [h('Your quote is ready'), p(hi(v)), p(`Here is quote ${s(v.quote_number)}. It is open until ${s(v.expires)}.`), { kind: 'table', rows: quoteRows(v) }, ...(s(v.note) ? [p(s(v.note))] : []),
        button('See the quote and approve it', quoteLink(v, c)), note('Shipping and tax are added for your province when you approve. Questions? Reply to this email.')] })
  },
  customer_quote_changed: {
    trigger: 'Staff change a quote the customer already has, with Tell the customer by email on', category: 'transactional',
    build: (v, c) => ({ subject: `Your Zillions quote ${s(v.quote_number)} changed`, preheader: `${s(v.total_before_tax)} before shipping and tax. Open until ${s(v.expires)}.`,
      blocks: [h('Your quote changed'), p(hi(v)), p(`We changed quote ${s(v.quote_number)}.${s(v.old_total) ? ` It is now ${s(v.total_before_tax)} before shipping and tax. It was ${s(v.old_total)}.` : ''} Your link is the same, and it is open until ${s(v.expires)}.`), ...(s(v.note) ? [p(s(v.note))] : []),
        { kind: 'table', rows: quoteRows(v) }, button('See the quote and approve it', quoteLink(v, c)), note('Shipping and tax are added for your province when you approve. Questions? Reply to this email.')] })
  },
  customer_quote_reminder: {
    trigger: 'A sent quote is close to its last day and has no answer', category: 'transactional',
    build: (v, c) => ({ subject: `Your quote ${s(v.quote_number)} is open until ${s(v.expires)}`, preheader: `${s(v.total_before_tax)} before shipping and tax.`,
      blocks: [h('Your quote is still open'), p(hi(v)), p(`Quote ${s(v.quote_number)} for ${s(v.total_before_tax)} (before shipping and tax) is open until ${s(v.expires)}. After that day the prices may change.`),
        button('See the quote', quoteLink(v, c)), note('Want a change to the quote? Reply to this email and we will change it. Your link stays the same.')] })
  },
  customer_quote_expired: {
    trigger: 'A sent quote passes its last day with no answer', category: 'transactional',
    build: (v, c) => ({ subject: `Your quote ${s(v.quote_number)} has expired`, preheader: 'Ask for it again in one tap.',
      blocks: [h('Your quote has expired'), p(hi(v)), p(`Quote ${s(v.quote_number)} was open until ${s(v.expires)} and has now closed.`), p('Still planning the order? Open the quote and press Ask for this quote again. We look at it the same business day.'),
        button('Open the quote', quoteLink(v, c))] })
  },
  // one press on the Follow-ups page (0237). Four kinds of people who wait: a message of theirs, a quote that is over, an open quote, a call nobody picked up
  customer_follow_up: {
    trigger: 'Staff press Send on the Follow-ups page, after they read it: at most one in seven days', category: 'transactional',
    build: (v, c) => {
      const q = s(v.quote_number), about = s(v.about) ? ` for ${s(v.about)}` : '', me = s(v.signer), kind = s(v.kind);
      const end = [p(`${me ? `${me}, ` : ''}Zillions`), note('You get this because you asked us for something. If you no longer need it, tell us in one line and we stop.')];
      if (kind === 'quote_over') return { subject: `Do you still want quote ${q}?`, preheader: 'Ask for it again in one tap.',
        blocks: [h('Do you still want it?'), p(hi(v)), p(`Your quote ${q}${about} reached its last day. If you still want it, open the quote and press Ask for this quote again. If something should be different, reply and say what.`), button('Open the quote', quoteLink(v, c)), ...end] };
      if (kind === 'quote_open') return { subject: `A question about quote ${q}?`, preheader: 'Your quote is open. Reply if anything is unclear.',
        blocks: [h('Is anything unclear?'), p(hi(v)), p(`You have our quote ${q}${about}. If a price, a date or a size is not right for you, reply to this email and we look at it together.`), button('See the quote', quoteLink(v, c)), ...end] };
      if (kind === 'not_reached') return { subject: 'We tried to call you about your request', preheader: 'Tell us a good time, or answer here.',
        blocks: [h('We missed you'), p(hi(v)), p('We called about your request and did not reach you. Reply with a good time and number, or answer here:'), { kind: 'list', items: ['What you would like to have made', 'How many pieces', 'The day you need them'] }, ...end] };
      return { subject: 'We have your message', preheader: 'You have waited for our answer. Here is where it stands.',
        blocks: [h('You have not been forgotten'), p(hi(v)), p('We have your message and you have waited longer than we like. A person from our team answers it next.'), p('Is there something to add, like a quantity, a date or a picture? Reply to this email and it goes to the same place.'), ...end] };
    }
  },
  customer_quote_withdrawn: {
    trigger: 'Staff withdraw a sent quote', category: 'transactional',
    build: (v, c) => ({ subject: `Quote ${s(v.quote_number)} was withdrawn`, preheader: 'You can ask for it again in one tap.',
      blocks: [h('We withdrew your quote'), p(hi(v)), p(`Quote ${s(v.quote_number)} is no longer open. If a new quote is on its way you will get it by email.`), button('Open the quote or ask for it again', quoteLink(v, c))] })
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
  customer_proof_due: {
    trigger: 'A proof is not approved near the day printing must start, and on that day', category: 'transactional',
    build: (v, c) => ({ subject: v.late === true ? `Order ${s(v.order_number)} waits for your approval` : `Approve your proof by ${s(v.print_by)}`, preheader: 'It keeps your delivery date.',
      blocks: [h(v.late === true ? 'We are ready to print' : 'Keep your delivery date'), p(hi(v)), p(v.late === true ? `Proof ${s(String(v.proof_version ?? ''), '1')} for order ${s(v.order_number)} is still waiting for your answer. Printing starts once you approve it. Each day without it moves your delivery.`
        : `Proof ${s(String(v.proof_version ?? ''), '1')} for order ${s(v.order_number)} is waiting for your answer. Approve it by ${s(v.print_by)} and we can still deliver by ${s(v.expected_to)}.`),
        button('Look at the proof', orderLink(v, c)), note('On the order page choose Review and approve. Something to change? Choose Ask for changes there, or reply to this email.')] })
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
  },
  // ---------------------------------------------------------------- fulfilment chain (db/migrations/0031_fulfilment.sql)
  provider_purchase_order: {
    trigger: 'A blanks purchase order is sent to a provider', category: 'transactional',
    build: (v, c) => ({ subject: `Purchase order ${s(v.po_number)} from Zillions`, preheader: `Ship to ${s(v.ship_to_name, 'our print shop')}. Confirm with one click.`,
      blocks: [h(`Purchase order ${s(v.po_number)}`), p(`Hello ${s(v.provider_name, 'there')},`), p('Please supply these blanks and ship them to the print shop below. Bill Zillions as usual.'),
        { kind: 'table', rows: [...(Array.isArray(v.lines) ? (v.lines as Array<{ item?: string; qty?: number; total?: string }>).map((l): [string, string] => [`${s(l.item)} x ${String(l.qty ?? '')}`, s(l.total)]) : []), ['Total', s(v.total)]] },
        { kind: 'table', rows: [['Ship to', s(v.ship_to_name, 'Print shop')], ['Address', s(v.ship_to, 'See the order page')], ...(s(v.ship_to_phone) ? [['Phone', s(v.ship_to_phone)] as [string, string]] : [])] },
        button('Confirm, add tracking or report a problem', `${c.origin}/po/${s(v.po_token)}`), note('The button opens this order only. Out of stock in a size? Use the same page to tell us and we will route it elsewhere.')] })
  },
  shop_approved: {
    trigger: 'Admin approves a print shop application', category: 'transactional',
    build: (v, c) => ({ subject: 'Welcome to the Zillions print shop network', preheader: 'Sign in, check your rates and sign the partner agreement.',
      blocks: [h('You are approved'), p(hi(v)), p(`${s(v.shop_name, 'Your shop')} is approved as a Zillions partner print shop.`),
        p('Three steps and the first jobs come your way:'), steps('Sign in with this email address.', 'Check your methods, capacity and rates.', 'Sign the partner agreement in the portal.'),
        button('Open your print shop portal', `${c.origin}/shop`), note('You sign in with a link we email you. There is no password.')] })
  },
  shop_declined: {
    trigger: 'Admin declines a print shop application', category: 'transactional',
    build: (v) => ({ subject: 'Your Zillions print shop application', preheader: 'Thank you for applying.',
      blocks: [h('Thank you for applying'), p(hi(v)), p(`Thank you for applying with ${s(v.shop_name, 'your shop')}. We cannot add you to the network right now, usually because we already have enough capacity near you.`),
        p('We keep your details and write again when that changes. You can reply to this email at any time.')] })
  },
  shop_activated: {
    trigger: 'A print shop becomes active', category: 'transactional',
    build: (v, c) => ({ subject: 'Your shop is live on Zillions', preheader: 'New jobs now come to your portal.',
      blocks: [h('You are live'), p(`${s(v.shop_name, 'Your shop')} is now active. Jobs that match your methods, area and capacity are sent to you, with the blanks shipped to your door.`),
        button('Open your portal', `${c.origin}/shop`), note('Set up your payout account in the portal so payments for finished jobs reach you.')] })
  },
  shop_step_reminder: {
    trigger: 'A step of joining waits for the print shop: after 2, 5 and 10 days, or when staff press Email a reminder', category: 'transactional',
    build: (v, c) => ({ subject: `Next step for ${s(v.shop_name, 'your shop')}: ${s(v.action, 'finish your setup')}`, preheader: s(v.time) ? `It takes about ${s(v.time)}.` : 'It takes a few minutes.',
      blocks: [h(s(v.action, 'Finish your setup')), p(hi(v)), p(s(v.why)), ...(s(v.time) ? [p(`It takes about ${s(v.time)}.`)] : []), button('Do it now', `${c.origin}${/^\/shop\/[a-z]+$/.test(s(v.href)) ? s(v.href) : '/shop'}`), note('Something not clear? Reply to this email and a person helps you.')] })
  },
  shop_agreement_signed: {
    trigger: 'A print shop signs the partner agreement', category: 'transactional',
    build: (v, c) => ({ subject: 'Your Zillions partner agreement is signed', preheader: v.active === true ? 'Your shop is live.' : 'We finish your setup next.',
      blocks: [h('Agreement signed'), p(`Thank you. The partner agreement for ${s(v.shop_name, 'your shop')} is signed and kept in your portal.`),
        p(v.active === true ? 'Your shop is active: new jobs now come to your portal.' : 'We finish your setup and tell you when the first jobs can come.'), button('Open your portal', `${c.origin}/shop`)] })
  },
  shop_job_new: {
    trigger: 'A job is routed to a print shop', category: 'transactional',
    build: (v, c) => ({ subject: `New job ${s(v.job_number)} from Zillions`, preheader: `Ship by ${s(v.ship_due, 'the date in your portal')}.`,
      blocks: [h(`New job ${s(v.job_number)}`), p(s(v.item, 'A new job is in your portal.')),
        { kind: 'table', rows: [['Blanks from', s(v.blanks_from, 'We are sourcing them')], ['Ship by', s(v.ship_due, 'See the portal')], ['You are paid', s(v.payout, 'See the portal')]] },
        p('The blanks are shipped to you. Mark them received when they arrive, then print once the job says it is ready to print.'), button('Open the job', `${c.origin}/shop/jobs/${s(v.job_id)}`)] })
  },
  shop_blanks_shipped: {
    trigger: 'A provider ships the blanks of a job', category: 'transactional',
    build: (v, c) => ({ subject: `Blanks for job ${s(v.job_number)} are on the way`, preheader: s(v.tracking, 'Tracking is in your portal.'),
      blocks: [h('Blanks on the way'), p(`The blanks for job ${s(v.job_number)} (purchase order ${s(v.po_number)}) have shipped to you.`), { kind: 'table', rows: [['Tracking', s(v.tracking, 'In your portal')]] },
        p('Count them when they arrive. Short or damaged? Report it in the portal the same day.'), button('Open the job', `${c.origin}/shop/jobs/${s(v.job_id)}`)] })
  },
  shop_job_ready: {
    trigger: 'The customer approves the artwork of a job', category: 'transactional',
    build: (v, c) => ({ subject: `Job ${s(v.job_number)} is ready to print`, preheader: 'The artwork is approved.',
      blocks: [h('Ready to print'), p(`The customer approved the artwork for job ${s(v.job_number)}. The approved proof and the files are in the job page.`), p('Print once the blanks are in, then ship it with tracking.'),
        button('Open the job', `${c.origin}/shop/jobs/${s(v.job_id)}`)] })
  },
  shop_job_changed: {
    trigger: 'An accepted change to an order changes the pieces, the address or the day of a job', category: 'transactional',
    build: (v, c) => ({ subject: `Job ${s(v.job_number)} changed`, preheader: 'Use the job page as it is now.',
      blocks: [h('A job changed'), p(`Job ${s(v.job_number)} (${s(v.item)}) changed before printing. Work from the job page as it is now.`),
        { kind: 'table', rows: ([['Pieces', s(v.pieces)], ['Sizes', s(v.sizes)], ['Address to ship to', v.address === true ? 'Changed: see the job page' : ''], ['The customer needs it by', s(v.needed_by)], ['Your payout for this job', s(v.payout)]] as Array<[string, string]>).filter(([, x]) => x) },
        button('Open the job', `${c.origin}/shop/jobs/${s(v.job_id)}`)] })
  },
  shop_job_cancelled: {
    trigger: 'The order of a job is cancelled or refunded', category: 'transactional',
    build: (v, c) => ({ subject: `Job ${s(v.job_number)} is cancelled`, preheader: 'Please stop work on it.',
      blocks: [h('Job cancelled'), p(`The order behind job ${s(v.job_number)} was cancelled. Please stop work on it.`), p('Blanks that already arrived: keep them aside and tell us in the portal. We arrange their return or a new use.'),
        button('Open your portal', `${c.origin}/shop`)] })
  },
  shop_job_late: {
    trigger: 'A job is past its ship-by date', category: 'transactional',
    build: (v, c) => ({ subject: `Job ${s(v.job_number)} is past its ship-by date`, preheader: 'Tell us where it stands.',
      blocks: [h('Running late'), p(`Job ${s(v.job_number)} has not shipped and is past its ship-by date.`), p('If it shipped, add the tracking number. If not, report the delay in the portal with a new date so we can tell the customer.'),
        button('Open the job', `${c.origin}/shop/jobs/${s(v.job_id)}`)] })
  },
  shop_payout_queued: {
    trigger: 'A print shop ships a job', category: 'transactional',
    build: (v, c) => ({ subject: `Payment for job ${s(v.job_number)} is scheduled`, preheader: `${s(v.amount)} on ${s(v.when, 'the date in your portal')}.`,
      blocks: [h('Payment scheduled'), p(`Thank you for shipping job ${s(v.job_number)}. ${s(v.amount)} is scheduled for ${s(v.when, 'the date in your portal')}.`),
        note('Payments go to the payout account in your portal. Set it up there if you have not yet.'), button('See your payments', `${c.origin}/shop`)] })
  },
  shop_payout_sent: {
    trigger: 'A payout to a print shop is sent', category: 'transactional',
    build: (v, c) => ({ subject: `Payment sent: ${s(v.amount)}`, preheader: `For ${s(v.reference)}.`,
      blocks: [h('Payment sent'), p(`We sent ${s(v.amount)} for job ${s(v.reference)} to your payout account. Banks usually show it within two business days.`), button('See your payments', `${c.origin}/shop`)] })
  },
  customer_order_delayed: {
    trigger: 'A job of the order is past its ship-by date', category: 'transactional',
    build: (v, c) => ({ subject: `An update on order ${s(v.order_number)}`, preheader: 'Your order is taking a little longer.',
      blocks: [h('A short delay'), p(hi(v)), p(`Your order ${s(v.order_number)} is taking a little longer than planned. We are following it closely and will email you as soon as it ships.`),
        button('Follow your order', orderLink(v, c)), note('Need it by a firm date? Reply to this email and we will do what we can.')] })
  },
  staff_fulfilment_issue: {
    trigger: 'A job gets a problem (stock, shop, misprint, late, damaged)', category: 'staff',
    build: (v, c) => ({ subject: `${s(v.issue, 'Job problem')}: job ${s(v.job_number)}`, preheader: `Order ${s(v.order_number)}.`,
      blocks: [h('Job problem'), p(`${s(v.issue, 'A problem')} on job ${s(v.job_number)} of order ${s(v.order_number)}.`), ...(s(v.note) ? [p(s(v.note))] : []),
        button('Open the job', `${c.origin}/staff/fulfilment/${s(v.job_id)}`), note('A To-do is open for Production until the problem is cleared.')] })
  },
  shop_store_domain_live: {
    trigger: 'A print shop store\'s own domain is verified by its DNS record', category: 'transactional',
    build: (v, c) => v.live === true
      ? ({ subject: `${s(v.domain, 'Your domain')} is live`, preheader: 'Your store now opens on your own domain.',
          blocks: [h('Your domain is live'), p(`Your store now opens at ${s(v.domain, 'your own domain')}, with its security certificate. Share that address with your customers.`),
            button('Open your store settings', `${c.origin}/shop/store`)] })
      : ({ subject: `We see ${s(v.domain, 'your domain')}: switch it on`, preheader: `One step left: the Pro plan, ${s(v.price)} a month.`,
          blocks: [h('Your domain is ready'), p(`Hi ${s(v.shop_name, 'there')}, the DNS record of ${s(v.domain, 'your domain')} points at your store.`),
            p(`Switch it on in Your store with the Pro plan: ${s(v.price)} a month, and you can stop it at any time. Until then your store keeps its free address.`),
            button('Open Your store', `${c.origin}/shop/store`)] })
  },
  shop_domain_on: {
    trigger: 'A print shop store\'s Pro plan is paid (first payment, or a late payment that went through)', category: 'transactional',
    build: (v, c) => ({ subject: v.resumed === true ? 'Payment received: your domain stays on' : `${s(v.domain, 'Your domain')} is on`, preheader: `${s(v.store_name, 'Your store')} opens at ${s(v.domain)}.`,
      blocks: [h(v.resumed === true ? 'Your domain stays on' : 'Your domain is on'), p(`Hi ${s(v.shop_name, 'there')},`),
        p(v.resumed === true ? `Thanks, the payment went through. ${s(v.domain)} stays on.` : `${s(v.store_name, 'Your store')} now opens at ${s(v.domain)}, with its security certificate. The Pro plan renews every month from the same card.`),
        ...(s(v.receipt) ? [p(`We received ${s(v.amount)}. Receipt ${s(v.receipt)}. Your domain is paid until ${s(v.date)}.`)] : []),
        button('Open your store', s(v.store_url, c.origin)), note('Stop the plan at any time from Your store. It stays on to the end of the month you paid for.')] })
  },
  shop_domain_ending: {
    trigger: 'A print shop stops its Pro plan', category: 'transactional',
    build: (v, c) => ({ subject: `${s(v.domain, 'Your domain')} stays on until ${s(v.date)}`, preheader: 'Your plan is stopped. No more payments are taken.',
      blocks: [h('Your plan is stopped'), p(`Hi ${s(v.shop_name, 'there')}, no more payments are taken for ${s(v.domain, 'your domain')}.`),
        p(`It stays on until ${s(v.date)}. From then on your store is at ${bare(v.free_url)}. Tell your customers the new address, or switch the plan on again before that day.`),
        button('Open Your store', `${c.origin}/shop/store`)] })
  },
  shop_domain_payment_failed: {
    trigger: 'The monthly payment of a print shop\'s Pro plan fails', category: 'transactional',
    build: (v, c) => ({ subject: `Pay with another card to keep ${s(v.domain, 'your domain')}`, preheader: `Your domain stays on until ${s(v.date)}.`,
      blocks: [h('Your payment did not go through'), p(`Hi ${s(v.shop_name, 'there')}, the monthly payment for ${s(v.domain, 'your own domain')} did not go through.`),
        p(`Your domain stays on until ${s(v.date)}. We try the same card again in the next days. To be sure, open Your store and pay with another card.`),
        button('Open Your store', `${c.origin}/shop/store`), note(`If it is not paid by ${s(v.date)}, your store goes back to ${bare(v.free_url)}.`)] })
  },
  shop_domain_last_days: {
    trigger: 'Two days before the grace of a failed own domain payment ends', category: 'transactional',
    build: (v, c) => ({ subject: `Last days for ${s(v.domain, 'your domain')}`, preheader: `It switches off on ${s(v.date)}.`,
      blocks: [h('Your domain switches off soon'), p(`Hi ${s(v.shop_name, 'there')}, the payment for ${s(v.domain, 'your own domain')} is still open.`),
        p(`Pay with another card in Your store by ${s(v.date)} to keep it. After that your store is at ${bare(v.free_url)} and your customers need the new address.`),
        button('Pay with another card', `${c.origin}/shop/store`)] })
  },
  shop_domain_renewed: {
    trigger: 'A month of a print shop\'s Pro plan is paid, or the shop keeps a plan it had stopped', category: 'transactional',
    build: (v, c) => v.kept === true
      ? ({ subject: 'Your Pro plan stays on', preheader: `The next payment day is ${s(v.date)}.`,
          blocks: [h('Your plan stays on'), p(`Hi ${s(v.shop_name, 'there')}, you kept the Pro plan. ${s(v.domain, 'Your own domain')} stays on.`), p(`The next payment day is ${s(v.date)}.`), button('Open Your store', `${c.origin}/shop/store`)] })
      : ({ subject: `Pro plan renewed: receipt ${s(v.receipt)}`, preheader: `We received ${s(v.amount)}.`,
          blocks: [h('Your plan is renewed'), p(`Hi ${s(v.shop_name, 'there')}, we received ${s(v.amount)} for ${s(v.domain, 'your own domain')}. Receipt ${s(v.receipt)}.`), p(`It is paid until ${s(v.date)}.`),
            button('Open Your store', `${c.origin}/shop/store`), note('Stop the plan at any time from Your store. It stays on to the end of the month you paid for.')] })
  },
  shop_domain_included: {
    trigger: 'An Admin includes the Pro plan for a print shop at no charge', category: 'transactional',
    build: (v, c) => ({ subject: 'The Pro plan is included for you', preheader: 'Your store can open on your own web address.',
      blocks: [h('Pro is included for you'), p(`Hi ${s(v.shop_name, 'there')}, your store has the Pro plan at no charge${s(v.date) ? ` until ${s(v.date)}` : ''}.`),
        p(v.live === true ? `It now opens at ${s(v.domain)}, with its security certificate.` : s(v.domain) ? `Once we see the DNS record of ${s(v.domain)}, your store opens there.` : 'Write your own domain in Your store and add the DNS record we show you. Then your store opens there.'),
        button('Open Your store', `${c.origin}/shop/store`)] })
  },
  shop_domain_ended: {
    trigger: 'A print shop store\'s Pro plan ends (stopped month ran out, or a failed payment past its grace)', category: 'transactional',
    build: (v, c) => ({ subject: `Your store is at ${bare(v.free_url) || 'its free address'}`, preheader: `${s(v.domain, 'Your own domain')} is off.`,
      blocks: [h('Your store is on its free address'), p(`Hi ${s(v.shop_name, 'there')}, ${s(v.domain, 'your own domain')} is off and your store now opens at ${bare(v.free_url)}.`),
        ...(s(v.void) ? [p(`Payment ${s(v.void)} is void. You owe nothing for it.`)] : []),
        p('Your products, prices and orders are all still there. Switch your domain on again at any time from Your store.'),
        button('Open Your store', `${c.origin}/shop/store`)] })
  },
  staff_shop_agreement_signed: {
    trigger: 'A print shop signs the partner agreement', category: 'staff',
    build: (v, c) => ({ subject: `${s(v.shop_name, 'A print shop')} signed the partner agreement`, preheader: v.active === true ? 'The shop is active.' : 'Finish its setup to activate it.',
      blocks: [h('Agreement signed'), p(`${s(v.shop_name, 'A print shop')} signed the partner agreement.`), p(v.active === true ? 'It is active and takes jobs now.' : 'Add its methods, rates and address, then activate it.'),
        button('Open the shop', `${c.origin}/staff/print-shops/${s(v.shop_id)}`)] })
  },
  shop_job_delivered: {
    trigger: 'A print shop job is marked delivered', category: 'transactional',
    build: (v, c) => ({ subject: `Job ${s(v.job_number)} was delivered`, preheader: 'The customer has it. Thank you.',
      blocks: [h('Delivered'), p(`Job ${s(v.job_number)} reached the customer. Thank you for a job well done.`),
        ...(s(v.payout) ? [p(`Your payment of ${s(v.payout)} is on its schedule in your portal.`)] : []),
        note('If the customer reports a problem with this job, we ask you first, with their photos.'), button('Open the job', `${c.origin}/shop/jobs/${s(v.job_id)}`)] })
  },
  shop_reprint_new: {
    trigger: 'Staff approve a reprint for a customer problem', category: 'transactional',
    build: (v, c) => ({ subject: `Reprint job ${s(v.job_number)}: ${s(String(v.pieces ?? ''))} pieces`, preheader: `A reprint of job ${s(v.first_job)}. Ship by ${s(v.ship_due, 'the date in your portal')}.`,
      blocks: [h('A reprint'), p(`The customer of job ${s(v.first_job)} reported a problem (${s(v.reason, 'see the job')}). Please reprint ${s(String(v.pieces ?? ''))} pieces of ${s(v.item)}.`),
        p(v.at_cost === true ? 'As the partner agreement sets out, a reprint of a print problem is at your cost, and the blanks are charged at cost on your statement.' : `You are paid ${s(v.payout)} for this reprint, as for any job.`),
        p(`Fresh blanks are on their way to you. Ship by ${s(v.ship_due, 'the date in your portal')}, with the same quality check photos as any job.`),
        button('Open the reprint', `${c.origin}/shop/jobs/${s(v.job_id)}`)] })
  },
  shop_message: {
    trigger: 'The team writes to a print shop about a job or its details', category: 'transactional',
    build: (v, c) => ({ subject: 'A question from Zillions production', preheader: 'About your jobs with Zillions.',
      blocks: [h('A question for your shop'), p(hi(v)), ...paras(v.message), button('Open your portal', `${c.origin}/shop`), note('Reply to this email to answer us. A person reads every reply.')] })
  },
  shop_info_requested: {
    trigger: 'Admin asks a print shop applicant for more', category: 'transactional',
    build: (v, c) => ({ subject: 'A question on your print shop application', preheader: 'One more thing and we can decide.',
      blocks: [h('One more thing'), p(hi(v)), p(`Thanks for applying to print for Zillions as ${s(v.shop_name, 'your shop')}. Before we decide, we need this from you:`),
        p(s(v.note)), note('Reply to this email with the answer and any files. We read every reply within one business day.'), button('Open your portal', `${c.origin}/shop`)] })
  },
  customer_claim_received: {
    trigger: 'A customer reports a problem with an order', category: 'transactional',
    build: (v, c) => ({ subject: `We got your report on order ${s(v.order_number)}`, preheader: 'A person on our team replies within one business day.',
      blocks: [h('We are on it'), p(hi(v)), p(`Thanks for telling us. Your report ${s(v.claim_number)} (${s(v.claim_kind, 'a problem')}) is with our team, and we reply within one business day with how we will make it right.`),
        note('Keep the pieces you reported until we reply. We may ask for one more photo.'), button('See your order', `${c.origin}/account/orders/${s(v.order_number)}`)] })
  },
  customer_claim_reprint: {
    trigger: 'Staff approve a reprint for a customer report', category: 'transactional',
    build: (v, c) => ({ subject: `We are reprinting your order ${s(v.order_number)}`, preheader: `At no cost to you. It ships by ${s(v.ship_by, 'soon')}.`,
      blocks: [h('A reprint is on the way'), p(hi(v)), p(`We are sorry it was not right. ${s(v.resolution, 'We are reprinting the pieces you reported at no cost to you.')}`),
        p(`It ships by ${s(v.ship_by, 'the date on your order page')}, and we email the tracking number the day it leaves.`), button('See your order', `${c.origin}/account/orders/${s(v.order_number)}`)] })
  },
  customer_claim_reprint_shipped: {
    trigger: 'The reprint for a customer report ships', category: 'transactional',
    build: (v, c) => ({ subject: `Your reprint for order ${s(v.order_number)} has shipped`, preheader: `Tracking: ${s(v.tracking)}.`,
      blocks: [h('Your reprint shipped'), p(hi(v)), p(`The reprint for report ${s(v.claim_number)} is on its way.`), { kind: 'table', rows: [['Tracking', s(v.tracking)]] },
        button('See your order', `${c.origin}/account/orders/${s(v.order_number)}`)] })
  },
  customer_claim_refund: {
    trigger: 'Staff approve a refund for a customer report', category: 'transactional',
    build: (v, c) => ({ subject: `A refund for order ${s(v.order_number)}`, preheader: `${s(v.refund)} goes back the way you paid.`,
      blocks: [h('Your refund'), p(hi(v)), p(`${s(v.resolution, 'We are refunding part of your order.')} ${s(v.refund)} goes back the way you paid.`),
        note('Refunds show on your statement within 5 to 10 business days, depending on your bank.'), button('See your order', `${c.origin}/account/orders/${s(v.order_number)}`)] })
  },
  customer_claim_declined: {
    trigger: 'Staff close a customer report without a reprint or refund', category: 'transactional',
    build: (v, c) => ({ subject: `About your report on order ${s(v.order_number)}`, preheader: 'Our answer, and how to reach us.',
      blocks: [h('Our answer'), p(hi(v)), p(`We looked closely at report ${s(v.claim_number)}.`), p(s(v.resolution)),
        note('If you see it differently, reply to this email. A person reads every reply.'), button('See your order', `${c.origin}/account/orders/${s(v.order_number)}`)] })
  },
  document_to_sign: {
    trigger: 'Staff send a document to be signed: each signer gets a private link', category: 'transactional',
    build: (v) => ({ subject: `Please sign ${s(v.document_number)}: ${s(v.document_title)}`, preheader: `Read it, fill in your places and sign by ${s(v.sign_by)}.`,
      blocks: [h('A document for you to sign'), p(`${hi(v)} please read this document, fill in your places and sign it. It works on a phone or a computer.`), ...doc(v, [['Sign by', s(v.sign_by)]]),
        button('Read and sign', s(v.document_url)), note('This link is private to you. Please do not forward it. Questions? Reply to this email.')] })
  },
  document_reminder: {
    trigger: 'Staff remind a person who has not signed yet, once a day at most', category: 'transactional',
    build: (v) => ({ subject: `Reminder: please sign ${s(v.document_number)}`, preheader: `${s(v.document_title)} waits for you until ${s(v.sign_by)}.`,
      blocks: [h('Your document is still waiting'), p(`${hi(v)} this document still needs your signature.`), ...doc(v, [['Sign by', s(v.sign_by)]]),
        button('Read and sign', s(v.document_url)), note('This link is private to you. Not the right person? Reply to this email.')] })
  },
  document_signed: {
    trigger: 'Everyone has signed and the signed PDF is ready', category: 'transactional',
    build: (v) => ({ subject: `Signed: ${s(v.document_number)}, ${s(v.document_title)}`, preheader: 'The signed copy is ready to download.',
      blocks: [h('Signed, thank you'), p(`${hi(v)} everyone has signed, and the signed copy is ready. Its last page is the certificate: who signed, when and how.`), ...doc(v),
        button('Download the signed PDF', s(v.document_url)), note('The link works for 60 days. Save the PDF with your papers.')] })
  },
  document_withdrawn: {
    trigger: 'Staff withdraw a document that somebody had signed: sent to the people who signed', category: 'transactional',
    build: (v) => ({ subject: `Withdrawn: ${s(v.document_number)}, ${s(v.document_title)}`, preheader: 'You signed it, but it does not go ahead.',
      blocks: [h('This document does not go ahead'), p(`${hi(v)} you signed this document, and we have withdrawn it before everyone signed. It does not bind you or us.`), ...doc(v, [['Why', s(v.withdrawn_why)]]),
        note('You do not have to do anything. Questions? Reply to this email.')] })
  },
  staff_document_signed: {
    trigger: 'Everyone has signed and the signed PDF is ready: sent to the staff member who made it', category: 'staff',
    build: (v) => ({ subject: `Signed: ${s(v.document_number)}, ${s(v.document_title)}`, preheader: 'The signed PDF is on its page.',
      blocks: [h('A document is signed'), p(`${hi(v)} everyone has signed. The PDF and its certificate are on its page.`), ...doc(v), button('Open the document', s(v.document_url))] })
  },
  staff_claim_new: {
    trigger: 'A customer reports a problem with an order', category: 'staff',
    build: (v, c) => ({ subject: `Problem reported: order ${s(v.order_number)}`, preheader: `${s(v.kind, 'A problem')}, ${s(String(v.pieces ?? 0))} pieces.`,
      blocks: [h('Problem reported'), p(`${s(v.kind, 'A problem')} on order ${s(v.order_number)} (${s(v.claim_number)}).`), p(s(v.note)),
        button('Open the report', `${c.origin}/staff/claims/${s(v.claim_id)}`), note('A To-do is open for Support until the report is decided.')] })
  },
  shop_statement_ready: {
    trigger: 'The monthly statement of a print shop is made', category: 'transactional',
    build: (v, c) => ({ subject: `Your Zillions statement for ${s(v.month)}`, preheader: `Earned ${s(v.earned)}, paid ${s(v.paid)}.`,
      blocks: [h(`Statement, ${s(v.month)}`), p(`Here is the statement of ${s(v.shop_name, 'your shop')} for ${s(v.month)}.`),
        { kind: 'table', rows: [['Earned', s(v.earned)], ['Charges', s(v.charges)], ['Paid in the month', s(v.paid)]] },
        note('Charges, such as blanks for a reprint at your cost, come off your next payments. Reply to this email with any question.'),
        button('Open the statement', `${c.origin}/shop/statements/${s(v.statement_id)}`)] })
  },
  shop_charge_added: {
    trigger: 'A charge to a print shop is made, once its evidence is there', category: 'transactional',
    build: (v, c) => ({ subject: `Charge ${s(v.number)}: ${s(v.amount)}`, preheader: 'It comes off your next payout. You do not have to send anything.',
      blocks: [h(`Charge ${s(v.number)}`), p(`Hi ${s(v.shop_name, 'there')}, this charge is on your account with us.`), { kind: 'table', rows: [['Number', s(v.number)], ['What it is for', s(v.reason)], ['Amount', s(v.amount)]] },
        p('It comes off your next payout by itself. You do not have to send anything.'), button('See your charges', `${c.origin}/shop/statements#charges`), note('Is it not right? Reply to this email and say why.')] })
  },
  shop_charge_paid: {
    trigger: 'A charge to a print shop is paid, from a payout or by its own e-Transfer', category: 'transactional',
    build: (v, c) => ({ subject: s(v.part) ? `We received ${s(v.part)} for charge ${s(v.number)}` : `Charge ${s(v.number)} is paid`, preheader: s(v.part) ? `${s(v.left)} is still open.` : 'Nothing is open on it.',
      blocks: [h(s(v.part) ? 'We received your payment' : 'This charge is paid'), p(`Hi ${s(v.shop_name, 'there')},`),
        p(s(v.part) ? `we received your e-Transfer of ${s(v.part)} for charge ${s(v.number)} (${s(v.reason)}). ${s(v.left)} is still open and comes off your next payout.`
          : v.how === 'etransfer' ? `we received your e-Transfer. Charge ${s(v.number)} (${s(v.reason)}) of ${s(v.amount)} is paid. Thank you.` : `charge ${s(v.number)} (${s(v.reason)}) of ${s(v.amount)} came off your payout. It is paid.`),
        button('See your charges', `${c.origin}/shop/statements#charges`)] })
  },
  shop_charge_late: {
    trigger: 'A charge to a print shop is still open after a month', category: 'transactional',
    build: (v, c) => ({ subject: `Charge ${s(v.number)} is still open: ${s(v.left)}`, preheader: 'It comes off your next payout, or you pay it now.',
      blocks: [h('This charge is still open'), p(`Hi ${s(v.shop_name, 'there')}, ${s(v.left)} of charge ${s(v.number)} (${s(v.reason)}) is still open. No payout was large enough to cover it.`),
        p('It still comes off your next payout by itself. Would you rather pay it now? Reply to this email and we send you the steps.'), button('See your charges', `${c.origin}/shop/statements#charges`)] })
  },
  shop_charge_void: {
    trigger: 'Finance voids a charge to a print shop', category: 'transactional',
    build: (v, c) => ({ subject: `Charge ${s(v.number)} is void`, preheader: 'You owe nothing more for it.',
      blocks: [h('This charge is void'), p(`Hi ${s(v.shop_name, 'there')}, charge ${s(v.number)} (${s(v.reason)}) is void. You owe nothing more for it.`), ...paras(v.why),
        ...(s(v.taken) ? [p(`${s(v.taken)} of it was paid before and stays as it is. Reply to this email if you have a question about that part.`)] : []), button('See your charges', `${c.origin}/shop/statements#charges`)] })
  },
  // the agreement and the fees of print shops, their documents, and the shops we would like to work with (0245 to 0247)
  shop_agreement_new: {
    trigger: 'The partner agreement has a new version: an active shop is asked to sign again, with up to three reminders', category: 'transactional',
    build: (v, c) => ({ subject: v.remind === true ? `Reminder: your new partner agreement, sign by ${s(v.sign_by)}` : 'Your partner agreement has a new version', preheader: v.late === true ? 'The day to sign has passed. Your jobs go on.' : `Read it and sign by ${s(v.sign_by)}. Your jobs go on.`,
      blocks: [h('Please sign the new agreement'), p(hi(v)), p(`The partner agreement between ${s(v.shop_name, 'your shop')} and Zillions has a new version. This is why and what changed:`), ...paras(v.summary),
        p(v.late === true ? `We asked you to sign by ${s(v.sign_by)}. Until you do, the agreement you signed stays in force and your jobs go on.` : `Please read it and sign by ${s(v.sign_by)}. Until you sign, the agreement you signed stays in force and your jobs go on.`), button('Read and sign', `${c.origin}/shop/agreement`), note('A question about a part of it? Reply to this email before you sign.')] })
  },
  shop_fee_change: {
    trigger: 'An Admin plans a new fee or payout wait, calls one off, or a lower one starts at once', category: 'transactional',
    build: (v, c) => {
      const what = v.what === 'platform_fee' ? `the Zillions fee on sales of ${s(v.store, 'your store')}` : 'the wait before we pay a shipped job';
      if (v.off === true) return { subject: 'A planned change is called off', preheader: `It stays at ${s(v.was)}.`, blocks: [h('Nothing changes'), p(`Hi ${s(v.shop_name, 'there')},`), p(`We told you that ${what} goes from ${s(v.was)} to ${s(v.value)} on ${s(v.starts_on)}. That change is called off. It stays at ${s(v.was)}.`), button('Open your portal', `${c.origin}/shop`)] };
      return { subject: v.today === true ? `From today: ${s(v.value)} instead of ${s(v.was)}` : `From ${s(v.starts_on)}: ${s(v.value)} instead of ${s(v.was)}`, preheader: `It is about ${what}.`,
        blocks: [h(v.up === true ? 'A change ahead' : 'Good news'), p(`Hi ${s(v.shop_name, 'there')},`), p(`We are changing ${what}.`), { kind: 'table', rows: [['Now', s(v.was)], ['New', s(v.value)], ['Starts', v.today === true ? 'Today' : s(v.starts_on)]] }, ...paras(v.note),
          p(v.today === true ? 'Jobs and sales before today keep what applied then.' : 'Nothing changes before that day. Jobs and sales before it keep what applies now.'), button('Open your portal', `${c.origin}/shop`), note('Questions? Reply to this email.')] };
    }
  },
  shop_document_asked: {
    trigger: 'Staff ask a print shop for a document, such as proof of insurance', category: 'transactional',
    build: (v, c) => ({ subject: `Please send us: ${s(v.document)}`, preheader: 'A PDF or a clear photo is fine.',
      blocks: [h('We need a document'), p(hi(v)), p(`For ${s(v.shop_name, 'your shop')} we need: ${s(v.document)}.`), ...paras(v.note), p('Add a PDF or a clear photo in your portal. Only you and the people here who check it can open the file.'), button('Add the file', `${c.origin}/shop/documents`)] })
  },
  shop_document_approved: {
    trigger: 'Staff approve a document of a print shop', category: 'transactional',
    build: (v, c) => ({ subject: `Approved: ${s(v.document)}`, preheader: 'There is nothing more to do.',
      blocks: [h('Your document is approved'), p(hi(v)), p(`We checked ${s(v.document)} and it is in order. Thank you.`), ...(s(v.ends) ? [p(`It runs until ${s(v.ends)}. We write to you before that day.`)] : []), button('See your documents', `${c.origin}/shop/documents`)] })
  },
  shop_document_returned: {
    trigger: 'Staff send a document back to a print shop with a reason', category: 'transactional',
    build: (v, c) => ({ subject: `Please send again: ${s(v.document)}`, preheader: s(v.reason, 'We need another file.'),
      blocks: [h('We need another file'), p(hi(v)), p(`We looked at ${s(v.document)} and cannot use it yet. The reason:`), ...paras(v.reason), button('Add a new file', `${c.origin}/shop/documents`), note('Questions? Reply to this email.')] })
  },
  shop_document_ending: {
    trigger: 'A document of a print shop ends in 30 or 7 days, or has ended', category: 'transactional',
    build: (v, c) => ({ subject: v.over === true ? `${s(v.document)} has ended` : `${s(v.document)} ends on ${s(v.ends)}`, preheader: 'Please add the new one.',
      blocks: [h('Time for the new one'), p(hi(v)), p(v.over === true ? `${s(v.document)} of ${s(v.shop_name, 'your shop')} ended on ${s(v.ends)}.` : `${s(v.document)} of ${s(v.shop_name, 'your shop')} ends on ${s(v.ends)}.`), p('Please add the new one in your portal as soon as you have it.'), button('Add the file', `${c.origin}/shop/documents`)] })
  },
  shop_recruit: {
    trigger: 'A person in Sales sends one email, or one follow-up, to one print shop they chose, after the preview', category: 'marketing',
    build: (v) => ({ subject: s(v.subject, 'Printing for Zillions'), preheader: `For ${s(v.shop_name, 'your print shop')}`, blocks: paras(v.message) })
  },
  // calls by appointment (0248): the two that book or end a call carry the calendar entry as a file
  meeting_invite: {
    trigger: 'A person on our team sends a link to pick a time for a call', category: 'transactional',
    build: (v, c) => ({ subject: `Pick a time for a call with ${s(v.with, 'us')}`, preheader: `About: ${s(v.topic)}. ${s(String(v.minutes ?? 30))} minutes.`,
      blocks: [h('When can we call you?'), p(hi(v)), p(`${s(v.with, 'We')} from Zillions would like to call you about: ${s(v.topic)}. It takes ${s(String(v.minutes ?? 30))} minutes.`), p('Pick the time that suits you. You can move or cancel it later with the same link.'), button('Pick a time', `${c.origin}/meet/${s(v.token)}`), note(`The link works until ${s(v.ends)}. Would you rather write? Reply to this email.`)] })
  },
  meeting_confirmed: {
    trigger: 'Someone picks a time for a call, or moves it', category: 'transactional',
    build: (v, c) => ({ subject: `${v.moved === true ? 'Your call is moved' : 'Your call is booked'}: ${s(v.when)}`, preheader: `${s(v.with, 'We')} will call you at ${s(v.phone)}.`,
      blocks: [h(v.moved === true ? 'Your call has a new time' : 'Your call is booked'), p(hi(v)), { kind: 'table', rows: [['When', s(v.when)], ['With', s(v.with)], ['About', s(v.topic)], ['We call', s(v.phone)]] }, p('The calendar entry is attached to this email.'), button('Move or cancel', `${c.origin}/meet/${s(v.token)}`)] })
  },
  meeting_reminder: {
    trigger: 'The day before a booked call, unless it was booked less than 12 hours ago', category: 'transactional',
    build: (v, c) => ({ subject: `Your call with ${s(v.with, 'us')}: ${s(v.when)}`, preheader: `${s(v.with, 'We')} will call you at ${s(v.phone)}.`,
      blocks: [h('We talk soon'), p(hi(v)), p(`${s(v.with, 'We')} from Zillions will call you at ${s(v.phone)}.`), { kind: 'table', rows: [['When', s(v.when)], ['About', s(v.topic)]] }, p('Is another time better? Move it with the button.'), button('Move or cancel', `${c.origin}/meet/${s(v.token)}`)] })
  },
  meeting_cancelled: {
    trigger: 'A booked call is cancelled, by the visitor or by our team', category: 'transactional',
    build: (v, c) => ({ subject: `Your call is cancelled: ${s(v.when)}`, preheader: 'You can pick another time.',
      blocks: [h('Your call is cancelled'), p(hi(v)), p(v.by === 'staff' ? `We are sorry: ${s(v.with, 'we')} cannot call you on ${s(v.when)}.` : `Your call with ${s(v.with, 'us')} on ${s(v.when)} is cancelled, as you asked.`), ...(v.by === 'staff' ? paras(v.why) : []), p('You can pick another time with the same link.'), button('Pick another time', `${c.origin}/meet/${s(v.token)}`), note('The attached file takes the call out of your calendar.')] })
  },
  staff_meeting_booked: {
    trigger: 'Someone picks a time for a call with a staff member, or moves it', category: 'staff',
    build: (v, c) => ({ subject: `${v.moved === true ? 'Call moved' : 'Call booked'}: ${s(v.who)}, ${s(v.when)}`, preheader: s(v.topic),
      blocks: [h(v.moved === true ? 'A call has a new time' : 'A call is booked'), { kind: 'table', rows: [['Who', s(v.who)], ['When', s(v.when)], ['About', s(v.topic)], ['Call', s(v.phone)]] }, ...(s(v.note) ? [p(`They wrote: ${s(v.note)}`)] : []), button('Open the call', `${c.origin}/staff/meetings?on=${s(v.meeting_id)}`)] })
  },
  staff_meeting_cancelled: {
    trigger: 'A booked call of a staff member is cancelled, or a colleague takes it over', category: 'staff',
    build: (v, c) => ({ subject: `${v.by === 'taken' ? 'Call taken over' : 'Call cancelled'}: ${s(v.who)}, ${s(v.when)}`, preheader: v.by === 'taken' ? `${s(v.taker, 'A colleague')} calls them.` : v.by === 'visitor' ? 'They cancelled it.' : 'We cancelled it.',
      blocks: [h(v.by === 'taken' ? 'A colleague takes this call' : 'A call is cancelled'), p(`${v.by === 'taken' ? `${s(v.taker, 'A colleague')} took over the call with ${s(v.who)}` : v.by === 'visitor' ? `${s(v.who)} cancelled the call` : `The call with ${s(v.who)} is cancelled`}: ${s(v.when)}, ${s(v.topic)}.`), ...paras(v.why), button('Open the call', `${c.origin}/staff/meetings?on=${s(v.meeting_id)}`)] })
  },
  staff_shop_statements_ready: {
    trigger: 'The monthly print shop statements are made', category: 'staff',
    build: (v, c) => ({ subject: `Print shop statements for ${s(v.month)} are out`, preheader: `${s(String(v.count ?? ''))} shops.`,
      blocks: [h('Statements sent'), p(`${s(String(v.count ?? ''))} print shops got their statement for ${s(v.month)}. Each one is on the shop's page under Statements.`),
        button('Open Print shops', `${c.origin}/staff/print-shops`)] })
  },
  partner_welcome: {
    trigger: 'Finance adds a referral partner or sends a new private link', category: 'transactional',
    build: (v, c) => ({ subject: 'Your Zillions partner link', preheader: `Earn ${s(v.pct)}% on every order you send us.`,
      blocks: [h('Welcome, partner'), p(`Hi ${s(v.partner_name, 'there')},`), p(`Thanks for sending people to Zillions. Share your link below. Every order placed within ${s(String(v.days ?? 30))} days of a click on it earns you ${s(v.pct)}% of the order before tax and shipping.`),
        { kind: 'table', rows: [['Your link', `${c.origin}/r/${s(v.code)}`]] },
        p('Your private page shows the clicks, the orders you brought and what you have earned. Keep its link to yourself: it opens without a password.'),
        button('Open your partner page', `${c.origin}/partner/${s(v.portal_token)}`)] })
  },
  partner_commission_paid: {
    trigger: 'Finance records a payment to a referral partner', category: 'transactional',
    build: (v, c) => ({ subject: `We paid you ${s(v.amount)}`, preheader: `Reference ${s(v.reference)}.`,
      blocks: [h('Commission paid'), p(`Hi ${s(v.partner_name, 'there')},`), p(`We sent ${s(v.amount)} for the orders you brought us. Thank you.`), { kind: 'table', rows: [['Reference', s(v.reference)]] },
        note('Your partner page lists each order in this payment.'), button('Open Zillions', c.origin)] })
  },
  staff_company_statement_ready: {
    trigger: 'The company statement of last month is drafted (the set day of the month)', category: 'staff',
    build: (v, c) => ({ subject: `The company statement for ${s(v.month)} is ready to check`, preheader: Number(v.mismatches ?? 0) > 0 ? `${s(String(v.mismatches))} orders do not tie to their payments.` : 'Every paid order ties to its payments.',
      blocks: [h('Statement draft ready'), p(`The company statement for ${s(v.month)} is drafted: money in and out by ledger account, with the expenses Finance recorded.`),
        p(Number(v.mismatches ?? 0) > 0 ? `${s(String(v.mismatches))} orders do not tie to their payments. Open them from the Checks box first.` : 'Every paid order ties to its payments.'),
        button('Check and finalise', `${c.origin}/staff/money?month=${s(v.month_iso)}`), note('A final month takes no more expenses. The CSV and PDF are on the same page for the bookkeeper.')] })
  },
  shop_referral_joined: {
    trigger: 'A print shop applies through another shop\'s referral link', category: 'transactional',
    build: (v, c) => ({ subject: `${s(v.new_shop, 'A print shop')} joined through your link`, preheader: `You earn ${s(v.reward)} once they ship their first ${s(String(v.jobs ?? 3))} jobs.`,
      blocks: [h('Thanks for the referral'), p(`Hi ${s(v.shop_name, 'there')},`), p(`${s(v.new_shop, 'A print shop')} applied to print for Zillions through your link. Once we approve them and they ship their first ${s(String(v.jobs ?? 3))} jobs, you earn ${s(v.reward)}.`),
        note('We check every shop before it gets work, so it can take a few days before their first job.'), button('See your referrals', `${c.origin}/shop/referrals`)] })
  },
  shop_referral_earned: {
    trigger: 'A referred print shop ships the set number of jobs', category: 'transactional',
    build: (v, c) => ({ subject: `You earned a ${s(v.reward)} referral reward`, preheader: `${s(v.new_shop, 'The shop you referred')} shipped their first jobs.`,
      blocks: [h('Reward earned'), p(`Hi ${s(v.shop_name, 'there')},`), p(`${s(v.new_shop, 'The shop you referred')} has shipped their first jobs with us. Your reward of ${s(v.reward)} is on its way: we send it within 7 days and email you the reference.`),
        button('See your referrals', `${c.origin}/shop/referrals`)] })
  },
  shop_referral_paid: {
    trigger: 'Finance records the payment of a print shop referral reward', category: 'transactional',
    build: (v, c) => ({ subject: `We paid your ${s(v.amount)} referral reward`, preheader: `Reference ${s(v.reference)}.`,
      blocks: [h('Reward paid'), p(`Hi ${s(v.shop_name, 'there')},`), p(`We sent ${s(v.amount)} for referring ${s(v.new_shop, 'a print shop')}. Thank you for growing the network with us.`),
        { kind: 'table', rows: [['Reference', s(v.reference)]] }, note('Share your link again any time: every approved shop that ships its first jobs earns you another reward.'),
        button('See your referrals', `${c.origin}/shop/referrals`)] })
  },
  staff_shop_referral_due: {
    trigger: 'A print shop referral reward becomes due', category: 'staff',
    build: (v, c) => ({ subject: `Referral reward to pay: ${s(v.shop_name)}`, preheader: `${s(v.reward)} for bringing ${s(v.new_shop)}.`,
      blocks: [h('Referral reward due'), p(`${s(v.new_shop)} shipped their first jobs, so ${s(v.shop_name)} has earned ${s(v.reward)} for referring them.`),
        p('Send it by bank transfer or e-Transfer, then record the reference on the shop\'s page. The shop gets an email when you do.'),
        button('Open the shop', `${c.origin}/staff/print-shops/${s(v.shop_id)}`), note('A To-do is open for Finance until it is paid.')] })
  },
  partner_channel_key: {
    trigger: 'Finance makes a channel API key for a reseller partner', category: 'transactional',
    build: (v, c) => ({ subject: 'Your Zillions channel key is ready', preheader: `Key "${s(v.label)}" ending ${s(v.hint)}.`,
      blocks: [h('Channel key made'), p(`Hi ${s(v.partner_name, 'there')},`), p(`We made the channel key "${s(v.label)}" (ending ${s(v.hint)}) for you. It reads our catalogue and prices, and every product link in it credits your partner link.`),
        { kind: 'table', rows: [['Products', `${c.origin}/api/channel/v1/products`], ['Header', 'Authorization: Bearer <your key>']] },
        note('For your safety we never email the key itself. Your Zillions contact gives it to you once; keep it on your server, never in a web page. If it leaks, tell us and we revoke it at once.'),
        button('See our products', `${c.origin}/catalog`)] })
  },
  investor_welcome: {
    trigger: 'An Admin adds an investor or sends a new private page link', category: 'transactional',
    build: (v, c) => ({ subject: 'Your Zillions investor page', preheader: 'Your investments, Returns and statements in one place.',
      blocks: [h('Welcome to Zillions'), p(`Hi ${s(v.investor_name, 'there')},`), p('Your private investor page shows each investment, every Return as it is earned, your yearly statements and the company model as the books close.'),
        p('Keep this link to yourself: it opens without a password. Ask us for a new one at any time.'), button('Open your investor page', `${c.origin}/investor/${s(v.portal_token)}`)] })
  },
  investor_agreement: {
    trigger: 'An Admin sends an investment agreement to sign', category: 'transactional',
    build: (v, c) => ({ subject: `Your Zillions investment agreement ${s(v.number)}`, preheader: `For ${s(v.amount)}. Read it and sign by typing your name.`,
      blocks: [h('Your agreement is ready'), p(`Hi ${s(v.investor_name, 'there')},`), p(`Here is the agreement for investment ${s(v.number)} of ${s(v.amount)}. Read it through and sign it by typing your full name. The link works for 30 days.`),
        button('Read and sign', `${c.origin}/investor/sign/${s(v.sign_token)}`), note('Once it is signed, send the money by bank transfer. The Investment Date is the day it arrives.')] })
  },
  investor_agreement_signed: {
    trigger: 'An investor signs the investment agreement', category: 'transactional',
    build: (v) => ({ subject: `Signed: Zillions investment ${s(v.number)}`, preheader: 'Thank you. The next step is the transfer.',
      blocks: [h('Thank you for signing'), p(`Hi ${s(v.investor_name, 'there')},`), p(`Your agreement for investment ${s(v.number)} of ${s(v.amount)} is signed. A signed copy is kept with your investment.`),
        p('Send the money by bank transfer as agreed. We email you the day it arrives, with the date your lockup ends.')] })
  },
  investor_investment_received: {
    trigger: 'Finance records the money of an investment as received', category: 'transactional',
    build: (v, c) => ({ subject: `We received your investment ${s(v.number)}`, preheader: `${s(v.amount)} received on ${s(v.invested_on)}.`,
      blocks: [h('Money received'), p(`Hi ${s(v.investor_name, 'there')},`), { kind: 'table', rows: [['Investment', s(v.number)], ['Amount', s(v.amount)], ['Investment Date', s(v.invested_on)], ['Lockup ends', s(v.lockup_end)]] },
        p('Returns start from the end of the lockup. Your investor page shows each one as it is earned.'), button('Open Zillions', c.origin)] })
  },
  investor_return_paid: {
    trigger: 'Finance records a paid Return', category: 'transactional',
    build: (v) => ({ subject: `Your Zillions Return for ${s(v.month)} is paid`, preheader: `${s(v.amount)} sent, reference ${s(v.reference)}.`,
      blocks: [h('Return paid'), p(`Hi ${s(v.investor_name, 'there')},`), { kind: 'table', rows: [['Investment', s(v.number)], ['Month', s(v.month)], ['Amount', s(v.amount)], ['Reference', s(v.reference)]] },
        p('It shows on your investor page and in your yearly statement.')] })
  },
  investor_year_statement: {
    trigger: 'January 2: each investor with an investment in the year before', category: 'transactional',
    build: (v) => ({ subject: `Your Zillions statement for ${s(String(v.year ?? ''))}`, preheader: 'Download it from your investor page.',
      blocks: [h('Your yearly statement'), p(`Hi ${s(v.investor_name, 'there')},`), p(`Your statement for ${s(String(v.year ?? ''))} is ready on your investor page: the Invested Amount at the start and end of the year, every Return, and what was paid and reinvested.`),
        note('Keep it with your tax papers.')] })
  },
  staff_investment_signed: {
    trigger: 'An investor signs an investment agreement', category: 'staff',
    build: (v, c) => ({ subject: `Investment ${s(v.number)} is signed`, preheader: `${s(v.investor_name)}, ${s(v.amount)}. Record the money when it arrives.`,
      blocks: [h('Agreement signed'), p(`${s(v.investor_name)} signed investment ${s(v.number)} for ${s(v.amount)}. Record the money on their page the day it arrives.`), button('Open the investor', `${c.origin}/staff/investors/${s(v.investor_id)}`)] })
  },
  staff_investor_returns_due: {
    trigger: 'Daily: investor Returns due to pay in the next 3 days', category: 'staff',
    build: (v, c) => ({ subject: 'Investor Returns are due to pay', preheader: `${s(String(v.count ?? ''))} Returns, ${s(v.amount)}.`,
      blocks: [h('Returns to pay'), p(`${s(String(v.count ?? ''))} investor Returns (${s(v.amount)}) are due in the next 3 days. Send each by bank transfer, then record it.`), button('Open Investors', `${c.origin}/staff/investors`)] })
  },
  staff_commissions_due: {
    trigger: 'Partner commissions are approved and ready to pay (weekly)', category: 'staff',
    build: (v, c) => ({ subject: 'Partner commissions are ready to pay', preheader: 'Pay them from each partner\'s page.',
      blocks: [h('Commissions to pay'), p('Some partners have approved commissions above the least we pay at once. Send each by bank transfer or e-transfer, then record it on the partner\'s page.'),
        button('Open Partners', `${c.origin}/staff/partners`)] })
  },
  customer_rewards_earned: {
    trigger: 'A Zillions order is delivered and earns Rewards points', category: 'transactional',
    build: (v, c) => ({ subject: `You earned ${s(String(v.points ?? ''))} points`, preheader: `You have ${s(String(v.balance ?? ''))} points to use.`,
      blocks: [h('Points added'), p(`Hi ${s(v.name, 'there')},`), p(`Order ${s(v.order_number)} earned ${s(String(v.points ?? ''))} Zillions Rewards points. You have ${s(String(v.balance ?? ''))} points to use.`),
        button('See your rewards', `${c.origin}/account/rewards`), note('500 points make a $5 code for your next order.')] })
  },
  customer_rewards_referral: {
    trigger: 'A friend a customer invited gets their first order delivered', category: 'transactional',
    build: (v, c) => ({ subject: `Your friend ordered: ${s(String(v.points ?? ''))} points added`, preheader: `You have ${s(String(v.balance ?? ''))} points to use.`,
      blocks: [h('Thank you for the introduction'), p(`Hi ${s(v.name, 'there')},`), p(`A friend you invited got their first Zillions order. We added ${s(String(v.points ?? ''))} Rewards points to your account. You have ${s(String(v.balance ?? ''))} points to use.`),
        button('See your rewards', `${c.origin}/account/rewards`), note('Your friend code is on the same page. Share it with anyone who needs custom merch.')] })
  },
  staff_company_document_due: {
    trigger: 'Daily: a company document ends in 30, 7 or 0 days', category: 'staff',
    build: (v, c) => ({ subject: `${s(v.title)} ends ${Number(v.days ?? 0) === 0 ? 'today' : `in ${s(String(v.days ?? ''))} days`}`, preheader: 'Add a new version on Company documents.',
      blocks: [h('A company document is ending'), p(`${s(v.title)} ends on ${s(v.on)}.`), p('Renew it, then add the new file as a new version so the old one stays in the history.'),
        button('Open Company documents', `${c.origin}/admin/company-documents`)] })
  },
  customer_rewards_tier_up: {
    trigger: 'A customer reaches a higher Rewards tier', category: 'transactional',
    build: (v, c) => ({ subject: `Welcome to ${s(v.tier)}`, preheader: s(v.perks),
      blocks: [h(`You reached ${s(v.tier)}`), p(`Hi ${s(v.name, 'there')},`), p(`Thank you for ordering with us. You are now ${s(v.tier)} in Zillions Rewards. Your perks: ${s(v.perks)}.`),
        button('See your rewards', `${c.origin}/account/rewards`)] })
  },
  customer_rewards_code: {
    trigger: 'A customer turns points into a code', category: 'transactional',
    build: (v, c) => ({ subject: `Your code for ${s(v.amount)} off`, preheader: `Use ${s(v.code)} at checkout within ${s(String(v.days ?? ''))} days.`,
      blocks: [h('Your rewards code'), p(`Hi ${s(v.name, 'there')},`), p(`Enter ${s(v.code)} at checkout to take ${s(v.amount)} off your order. It works for ${s(String(v.days ?? ''))} days with the email of your account.`),
        button('Start an order', `${c.origin}/catalog`), note('Changed your mind? Give the code back on your rewards page and the points return.')] })
  },
  customer_rewards_birthday: {
    trigger: 'Daily: a customer\'s birthday', category: 'transactional',
    build: (v, c) => ({ subject: 'Happy birthday from Zillions', preheader: Number(v.pct ?? 0) > 0 ? `${s(String(v.pct))}% off orders this week.` : 'A little gift from us.',
      blocks: [h('Happy birthday'), p(`Hi ${s(v.name, 'there')},`), p(Number(v.points ?? 0) > 0 ? `We added ${s(String(v.points))} points to your account.` : 'Everyone at Zillions wishes you a great day.'),
        ...(s(v.code) ? [p(`Here is ${s(v.credit)} off your next order, our gift. Enter this code at checkout within ${s(String(v.credit_days ?? 30))} days:`), { kind: 'code', text: s(v.code) } as Block] : []),
        ...(Number(v.pct ?? 0) > 0 ? [p(`As a thank-you for your tier, orders you place within ${s(String(v.days ?? 7))} days of today get ${s(String(v.pct))}% off the products at checkout. Sign in before you order.`)] : []),
        button('See your rewards', `${c.origin}/account/rewards`)] })
  },
  customer_rewards_expiring: {
    trigger: 'Daily: a customer\'s points end in 30 days', category: 'transactional',
    build: (v, c) => ({ subject: `Your ${s(String(v.points ?? ''))} points end soon`, preheader: `Use them before ${s(v.until)}.`,
      blocks: [h('Your points end soon'), p(`Hi ${s(v.name, 'there')},`), p(`Your ${s(String(v.points ?? ''))} Zillions Rewards points end on ${s(v.until)}. An order or a code before then keeps them.`),
        button('Use my points', `${c.origin}/account/rewards`)] })
  },
  staff_ledger_statement: {
    trigger: 'Monthly (the day in Settings, ledger): last month\'s statement from the books, to each Finance person', category: 'staff',
    build: (v, c) => ({ subject: `The books for ${s(v.month)}: net income ${s(v.net)}`, preheader: `Revenue ${s(v.revenue)}, expenses ${s(v.expenses)}, GST/HST net tax ${s(v.net_tax)}.`,
      blocks: [h(`The books for ${s(v.month)}`), p(`Revenue ${s(v.revenue)}, expenses ${s(v.expenses)}, net income ${s(v.net)}.`),
        p(`GST/HST net tax for the month (line 109): ${s(v.net_tax)}. Payouts owed to print shops, partners and investors today: ${s(v.owed)}.`),
        p(Number(v.problems ?? 0) > 0 ? `${s(String(v.problems))} money events could not be posted yet. Fix them from the To-do list before closing the month.` : 'Every money event is posted.'),
        button('Open Accounting', `${c.origin}/staff/accounting?view=pl&from=${s(v.from)}&to=${s(v.to)}`), note('Check the bank and card provider statements, then close the month on the Manual entries view. The CSV and PDF are on the same page for the accountant.')] })
  },
  // ---------------------------------------------------------------- release 48 port
  account_deleted: {
    trigger: 'Support removes an account its owner asked to delete (0191)', category: 'transactional',
    build: (v, c) => ({ subject: 'Your Zillions account is removed', preheader: 'You asked us to delete it, and it is done.',
      blocks: [h('Your account is removed'), p(hi(v)), p('You asked us to delete your Zillions account. It is done: your contact details, requests, chats and points are removed, and we send you no more news. Files that no paid order uses go too.'),
        p('We keep the records of paid orders, as the law requires.'), p('You are welcome back at any time with the same email address.'), button('Visit Zillions', c.origin)] })
  },
  account_alerts_stopped: {
    trigger: 'A person\'s last phone stopped taking alerts', category: 'transactional',
    build: (v, c) => ({ subject: 'Phone alerts from Zillions stopped', preheader: 'Open the app and turn alerts on again to keep getting them.',
      blocks: [h('Phone alerts stopped'), p(hi(v)), p('Your phone stopped taking our alerts. This happens when the app is removed or alerts are switched off in the phone settings.'),
        p('To get them again, open the Zillions app and turn alerts on when it asks. Until then every update still comes by email and shows in your account.'), button('See your updates', `${c.origin}/account/updates`)] })
  },
  account_terms_updated: {
    trigger: 'An Admin publishes new terms for one kind of person', category: 'transactional',
    build: (v, c) => ({ subject: 'We have updated our terms', preheader: 'What changed, in a sentence or two.',
      blocks: [h('We have updated our terms'), p('Here is what changed:'), p(s(v.summary)), ...(s(v.starts) ? [p(`The new terms start on ${s(v.starts)}.`)] : []), p('The next time you sign in we ask you to agree with one click. Nothing else changes for your orders or your account.'),
        button('Read the terms', `${c.origin}/terms`), note('Questions about the change? Reply to this email.')] })
  },
  notify_digest: {
    trigger: 'Daily or weekly, for a person who chose a digest: the emails held since the last one', category: 'transactional',
    build: (v, c) => {
      const items = (Array.isArray(v.items) ? (v.items as Array<{ template?: string; vars?: V }>) : []).map((i) => {
        const t = i.template ? TEMPLATES[i.template] : undefined;
        if (!t) return null;
        try { const e = t.build(i.vars ?? {}, c); return { subject: e.subject, preheader: e.preheader, link: e.blocks.find((b) => b.kind === 'button')?.href }; } catch { return null; }
      }).filter((x): x is { subject: string; preheader: string; link: string | undefined } => x !== null);
      return { subject: `Your Zillions ${s(v.cadence) === 'weekly' ? 'weekly' : 'daily'} update: ${items.length} ${items.length === 1 ? 'item' : 'items'}`, preheader: items.map((i) => i.subject).slice(0, 3).join('. '),
        blocks: [h(s(v.cadence) === 'weekly' ? 'Your week at Zillions' : 'Your day at Zillions'), ...items.flatMap((i) => [p(`${i.subject}. ${i.preheader}`), ...(i.link ? [{ kind: 'note', text: 'Open it', href: i.link } as Block] : [])]),
          button('Open your account', `${c.origin}/account/updates`), note('Receipts, security notices and anything urgent still come at once.')] };
    }
  },
  customer_rewards_kit: {
    trigger: 'A customer redeems points for a merch kit', category: 'transactional',
    build: (v, c) => ({ subject: `Your ${s(v.kit, 'kit')} is on its way`, preheader: `We took ${s(String(v.points ?? ''))} points. It ships within a few days.`,
      blocks: [h('Your kit is on its way'), p(`Hi ${s(v.name, 'there')},`), p(`We took ${s(String(v.points ?? ''))} points for your ${s(v.kit, 'kit')} and will mail it to the address you gave within a few business days.`),
        p(`You have ${s(String(v.balance ?? 0))} points left.`), button('See your rewards', `${c.origin}/account/rewards`)] })
  },
  shop_data_check: {
    trigger: 'Staff remind a print shop of open account details', category: 'transactional',
    build: (v, c) => ({ subject: 'A few details to fix on your Zillions print shop account', preheader: 'Each takes a minute in your portal.',
      blocks: [h('Details to fix'), p(`Hi ${s(v.shop, 'there')},`), p('These are open on your print shop account:'),
        ...details(v), p('Open your portal: each one is shown with where to fix it. Jobs and payouts wait on the ones marked as needed.'),
        button('Open the print shop portal', `${c.origin}/shop`)] })
  },
  customer_data_check: {
    trigger: 'Staff remind a customer of details to check on an order or their account (data checks, once a day at most, 0085)', category: 'transactional',
    build: (v, c) => ({ subject: s(v.number) ? `Please check a detail on your Zillions order ${s(v.number)}` : 'A few details to check on your Zillions account', preheader: 'A quick check so your order ships on time.',
      blocks: [h('Details to check'), p(hi(v)), p(s(v.number) ? `Before order ${s(v.number)} ships, please check these details:` : 'These details are open on your account:'),
        ...details(v), p('Update them in your account, or reply to this email if they are right.'),
        button('Open my account', `${c.origin}/account`)] })
  },
  staff_suspended: {
    trigger: 'A staff member is suspended (days without the portal, or by an Admin)', category: 'staff',
    build: (v, c) => ({ subject: 'Your Zillions staff access is paused', preheader: 'Ask for it back in one step.',
      blocks: [h('Your access is paused'), p(hi(v)), p(s(v.reason) ? `An Admin paused your staff access: ${s(v.reason)}` : `You did not open the staff portal for ${s(String(v.days ?? 5))} days, so your access was paused to keep the accounts safe.`),
        p('To come back, open the page below, say in a few words why you were away, and an Admin restores your access.'), button('Ask for access back', `${c.origin}/staff-restore`)] })
  },
  staff_restore_requested: {
    trigger: 'A suspended staff member asks for access back', category: 'staff',
    build: (v, c) => ({ subject: `${s(v.name, 'A staff member')} asks for access back`, preheader: s(v.note).slice(0, 120),
      blocks: [h('Access request'), p(`${s(v.name, 'A staff member')} asks for staff access back.`), p(`Their note: ${s(v.note)}`), button('Open Staff access', `${c.origin}/admin/staff-access`)] })
  },
  staff_restored: {
    trigger: 'An Admin restores a suspended staff member', category: 'staff',
    build: (v, c) => ({ subject: 'Your Zillions staff access is back', preheader: 'Sign in as usual.',
      blocks: [h('Welcome back'), p(hi(v)), p('Your staff access is restored. Sign in as usual. Open the portal at least once every few days to keep it.'), button('Open the staff portal', `${c.origin}/staff`)] })
  },
  staff_agreement_signed: {
    trigger: 'A staff member signs the staff agreement', category: 'staff',
    build: (v, c) => ({ subject: 'Your signed Zillions staff agreement', preheader: `Signed ${s(v.signed)}. Keep this email for your records.`,
      blocks: [h('Agreement signed'), p(hi(v)), p(`You signed version ${s(String(v.version ?? 1))} of the Zillions staff agreement on ${s(v.signed)} as ${s(v.name)}${v.contractor === true ? ', as a contractor' : ''}.`),
        p('You can read it again at any time in the staff portal. The academy and your work chats are open now.'), button('Read the agreement', `${c.origin}/staff/agreement`)] })
  },
  staff_academy_reminder: {
    trigger: 'Daily: a staff member with an unfinished academy path (or an unsigned agreement) on a reminder day', category: 'staff',
    build: (v, c) => ({ subject: v.agreement === true ? 'Sign your Zillions staff agreement' : 'Finish your Zillions academy path', preheader: v.agreement === true ? 'The agreement comes first, then the academy opens.' : 'A few short lessons are left.',
      blocks: [h(v.agreement === true ? 'Your agreement is waiting' : 'Your training is waiting'), p(hi(v)),
        p(v.agreement === true ? 'Before the academy and the work chats open, please read and sign the staff agreement. It takes five minutes.' : 'Your academy path is not finished yet. Each lesson is short, and the quiz at the end can be taken again.'),
        button(v.agreement === true ? 'Read and sign' : 'Open the academy', `${c.origin}${v.agreement === true ? '/staff/agreement' : '/staff/academy'}`)] })
  },
  staff_social_plan_ready: {
    trigger: 'Monthly (the plan day in Settings, social): next month\'s content plan was written', category: 'staff',
    build: (v, c) => ({ subject: `The ${s(v.month)} content plan is ready to approve`, preheader: `${s(String(v.posts ?? ''))} posts wait for approval. Nothing goes out unapproved.`,
      blocks: [h('Content plan ready'), p(`The plan for ${s(v.month)} holds ${s(String(v.posts ?? ''))} posts across the channels.`), p('Read each one, edit the words where needed, then approve or reject it. Only approved posts can be marked as posted.'),
        button('Open the content calendar', `${c.origin}/staff/social`)] })
  },
  staff_dispute_due: {
    trigger: 'A card dispute needs an answer in 7, 3 or 1 days', category: 'staff',
    build: (v, c) => ({ subject: `Card dispute${s(v.order_number) ? ` on order ${s(v.order_number)}` : ''}: answer due ${s(v.due)}`, preheader: `${s(v.amount)} is disputed. The kit is ready to print.`,
      blocks: [h('Card dispute to answer'), p(`${s(v.amount)} is disputed${s(v.order_number) ? ` on order ${s(v.order_number)}` : ''}. The answer is due ${s(v.due)} (${s(String(v.days ?? ''))} ${Number(v.days) === 1 ? 'day' : 'days'} left).`),
        p('The dispute kit holds the order, the approved proof, the quality check, the tracking and every email sent. Print it and send it to the card provider.'), button('Open Disputes', `${c.origin}/staff/disputes`)] })
  },
  staff_fee_evidence_needed: {
    trigger: 'A charge to a print shop has no photo evidence', category: 'staff',
    build: (v, c) => ({ subject: `Evidence needed for a charge to ${s(v.shop, 'a print shop')}`, preheader: `${s(v.amount)} waits until a photo is on file.`,
      blocks: [h('Evidence needed'), p(`The charge of ${s(v.amount)} to ${s(v.shop, 'a print shop')} (${s(v.reason)}) has no photo. It is not taken from a payout until one is on file.`),
        p('Ask for photos on the problem report, then press Check again. An Admin can let it through with a written reason.'), button('Open Evidence', `${c.origin}/staff/evidence`)] })
  },
  staff_text_line_paused: {
    trigger: 'The shared text line is out of credits', category: 'staff',
    build: (v, c) => ({ subject: 'The text line is out of credits', preheader: 'Texts fall back to their email until credits are added.',
      blocks: [h('Texts are paused'), p('The shared text line answered that it is out of credits. Urgent texts fall back to their email, so nobody misses a notice.'),
        p(`The line is tried again every ${s(String(v.minutes ?? 60))} minutes and resumes by itself once credits are added in the phone workspace.`), button('Open Server', `${c.origin}/admin/ops`)] })
  },
  // The summary of each role (0238): vars when morning, evening or week; queues [{k, n, url}], todos [{title, late}], week [{k, v}]
  staff_digest: {
    trigger: 'Monday to Friday at the set hours: what waits for that role in the morning and in the evening, and the numbers of the week on Monday', category: 'staff',
    build: (v, c) => {
      const rows = <T,>(x: unknown) => (Array.isArray(x) ? (x as T[]) : []);
      const queues = rows<{ k?: unknown; n?: unknown; url?: unknown }>(v.queues), todos = rows<{ title?: unknown; late?: unknown }>(v.todos), week = rows<{ k?: unknown; v?: unknown }>(v.week);
      const evening = v.when === 'evening', title = v.when === 'week' ? 'Your week' : evening ? 'Before you stop for today' : 'Your day';
      const waits = queues.reduce((n, q) => n + (Number(q.n) || 0), 0), first = queues[0];
      return { subject: waits ? `${title}: ${waits} ${waits === 1 ? 'thing waits' : 'things wait'}` : title, preheader: first ? `${s(first.k)}: ${s(first.n)}` : todos[0] ? s(todos[0].title) : 'The numbers of the last seven days.',
        blocks: [h(title), p(hi(v)),
          ...(week.length ? [h('The last seven days'), { kind: 'table', rows: week.map((w): [string, string] => [s(w.k), s(w.v)]) } as Block] : []),
          ...(queues.length ? [h(evening ? 'Still waiting' : 'What waits'), { kind: 'table', rows: queues.map((q): [string, string] => [s(q.k), s(q.n)]) } as Block] : []),
          ...(todos.length ? [h(evening ? 'Due by tomorrow' : 'Due today'), { kind: 'list', items: todos.map((t) => `${s(t.title)}${t.late ? ' (late)' : ''}`) } as Block] : []),
          button('Open Today', `${c.origin}/staff`), note('Switch this summary on or off under Notifications in the staff portal.')] };
    }
  },
  // The Admin's daily email (0064, kit sql/admin-email-quiet.sql.tmpl): the staff emails held back since the last one,
  // one line per kind with how many more like it. vars: first_name, items [{line, more}], count.
  admin_digest: {
    trigger: 'From 07:00, when staff emails were held for an Admin since the last summary', category: 'staff',
    build: (v, c) => {
      const items = Array.isArray(v.items) ? (v.items as Array<{ line?: unknown; more?: unknown }>) : [];
      const n = Number(v.count ?? items.length) || 0;
      const updates = `${n} ${n === 1 ? 'update' : 'updates'}`;
      return { subject: `Your Zillions daily summary: ${updates}`, preheader: 'Nothing here needed you at once.',
        blocks: [h('Your daily summary'), p(hi(v)), p(`${updates} since the last summary. Nothing here needed you at once.`),
          ...items.map((i) => p(`${s(i.line)}${Number(i.more) > 0 ? ` (and ${Number(i.more)} more like it)` : ''}`)),
          note('Choose which emails come at once under Settings, Emails to you.'), button('Open the Admin portal', `${c.origin}/admin/settings`)] };
    }
  }
};

export const TEMPLATE_CODES = Object.keys(TEMPLATES);
/** Emails that go on their own beside the kinds the kit already keeps apart (sign-in, money, papers, late, safety,
 *  summaries, marketing): the order a supplier works from. */
export const GO_ALONE: readonly string[] = ['provider_purchase_order'];
/** Emails to one person that are due in the same minute go as one (kit email/combine). */
export const together = (code: string, r: Rendered): Rendered => ({ ...r, html: markTogether(r.html, code, TEMPLATES[code]?.category ?? 'transactional', GO_ALONE) });
