import { isoDay } from '@almash/kit/time';
import { dayClock, longDay } from './clock';

// The timeline of an order as the buyer reads it, made from what the database recorded (app.order_progress): each step is
// done, now or later, with its time or what happens in it. The site and the app show the same words.
export interface Progress { status: string; /** a payment was taken back: it waits for the rest */ held?: boolean; updated_at: string; placed_at: string; paid_at: string | null; etransfer_sent_at: string | null; from_quote: boolean; proof: { version: number; status: string; sent_at: string | null; decided_at: string | null } | null; print_by?: string | null;
  production_at: string | null; shipped_at: string | null; delivered_at: string | null; closed_at: string | null; reviewed: boolean; artwork_open: boolean }
export interface Step { key: string; title: string; text: string; state: 'done' | 'now' | 'later' }

/** The day the buyer's answer is needed by, as a last sentence. Nothing without a delivery date. */
export function approveBy(p: Pick<Progress, 'print_by' | 'proof'>, now = new Date()): string {
  if (!p.print_by || p.proof?.status !== 'sent') return '';
  return p.print_by > isoDay(now) ? ` Approve it by ${longDay(p.print_by)} to keep your delivery date.` : ' Each day without your answer moves your delivery.';
}

export function orderSteps(p: Progress, o: { expected_from: string | null; expected_to: string | null; tracking: string | null }): Step[] {
  // the status is what counts; a time that was never recorded only leaves its date out
  const at0 = ['new', 'paid', 'in_production', 'shipped', 'delivered'].indexOf(p.status);
  const paid = at0 >= 1 && !p.held, made = at0 >= 2, shipped = at0 >= 3, delivered = at0 >= 4;
  const proof = p.proof, approved = proof?.status === 'approved';
  const all: Array<{ key: string; title: string; done: boolean; text: string }> = [
    { key: 'placed', title: 'Order placed', done: true, text: dayClock(p.placed_at) },
    { key: 'paid', title: 'Payment', done: paid, text: p.paid_at ? `Received ${dayClock(p.paid_at)}` : paid ? 'Received' : p.etransfer_sent_at ? `You told us it was sent (${dayClock(p.etransfer_sent_at)}). We are looking for it.` : 'We start as soon as your payment arrives.' },
    { key: 'proof', title: 'Artwork proof', done: approved || made, text: approved ? `You approved proof ${proof.version}${proof.decided_at ? ` ${dayClock(proof.decided_at)}` : ''}` : made ? 'Done' : proof?.status === 'sent' ? `Proof ${proof.version} is ready. Look at it and approve it.${approveBy(p)}`
      : proof?.status === 'changes' ? 'You asked for changes. We are making a new proof.' : 'We email you a proof to approve before we print.' },
    { key: 'made', title: 'In production', done: shipped, text: p.production_at ? `Started ${dayClock(p.production_at)}` : shipped ? 'Done' : made ? 'We are making it now.' : 'We print once you approve the proof.' },
    { key: 'shipped', title: 'Shipped', done: shipped, text: p.shipped_at ? dayClock(p.shipped_at) : shipped ? 'Done' : 'We email you the tracking number.' },
    { key: 'delivered', title: 'Delivered', done: delivered, text: p.delivered_at ? dayClock(p.delivered_at) : delivered ? 'Done' : paid && o.expected_to ? `Expected ${longDay(o.expected_from ?? o.expected_to)} to ${longDay(o.expected_to)}` : paid ? 'We will email you the delivery date.' : 'The dates are set once the order is paid.' }
  ];
  const at = all.findIndex((s) => !s.done);
  return all.map((s, i) => ({ key: s.key, title: s.title, text: s.text, state: s.done ? 'done' : i === at ? 'now' : 'later' }));
}

/** One line under the order number: what is true now, in the buyer's words. */
export function orderLine(p: Progress, eTransfer: boolean): string {
  switch (p.status) {
    case 'new': return p.etransfer_sent_at ? 'You told us the e-Transfer was sent. We email your receipt when it arrives.' : eTransfer ? 'Your order is saved. It starts when your e-Transfer arrives.' : 'Your order is saved and waits for your payment.';
    case 'paid': if (p.held) return p.etransfer_sent_at ? 'You told us the e-Transfer was sent. We email your receipt when it arrives.' : 'Your order waits for its payment. It goes on as soon as the rest arrives.';
      return p.proof?.status === 'sent' ? `Your proof is ready. Approve it below and we start printing.${approveBy(p)}` : 'Your payment arrived. Next, we send you a proof to approve.';
    case 'in_production': return 'Your order is being made.';
    case 'shipped': return 'Your order is on its way.';
    case 'delivered': return 'Your order was delivered. Enjoy it.';
    case 'refunded': return 'This order was refunded.';
    default: return 'This order was cancelled.';
  }
}
