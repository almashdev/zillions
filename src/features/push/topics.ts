// Phone alerts: the topics and their words (ported in shape from the source platform's push topics; Zillions' own
// list). No imports: the card and the unit tests share it. The database holds the same lists (app.push_topics_all).
export const CUSTOMER_TOPICS = ['orders', 'proofs', 'quotes', 'account'] as const;
export const STAFF_TOPICS = ['leads', 'orders', 'visitors', 'alerts'] as const;
const CUSTOMER: Record<string, [string, string]> = {
  orders: ['Your orders', 'Your order is confirmed, in production, shipped or delivered, or a payment needs another try.'],
  proofs: ['Proofs', 'A proof is ready for your approval.'],
  quotes: ['Quotes', 'Your quote is ready, about to end, or changed.'],
  account: ['Account', 'A new sign-in or another change to your account.']
};
const STAFF: Record<string, [string, string]> = {
  leads: ['New leads', 'A quote request or a contact came in and nobody has taken it.'],
  orders: ['Orders', 'An order needs the next step: a proof, production or shipping.'],
  visitors: ['Hot visitors', 'A visitor on the site is very interested right now.'],
  alerts: ['Urgent alerts', 'Anything that cannot wait, and site health.']
};
export function topicLabel(role: 'customer' | 'staff', t: string): { label: string; hint: string } {
  const [label, hint] = (role === 'staff' ? STAFF : CUSTOMER)[t] ?? [t, ''];
  return { label, hint };
}
/** The channel Android shows the alerts under. */
export const ANDROID_CHANNEL = { id: 'alerts', name: 'Zillions alerts', description: 'Orders, proofs, quotes and your account', importance: 4, visibility: 1, vibration: true };
