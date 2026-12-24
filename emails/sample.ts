// Sample values for every variable of the email catalogue: the unit tests and npm run emails:preview render with these.
// Made-up people on example.test; nothing here is sent.
import type { Sender, StoreBrand } from './theme.ts';

const origin = 'https://zillions.example.test';
export const SAMPLE_SENDER: Sender = { origin, fromName: 'Zillions', fromAddress: 'orders@zillions.example.test', replyTo: 'hello@zillions.example.test', footerAddress: 'Zillions, Toronto, Ontario, Canada', supportEmail: 'hello@zillions.example.test' };
export const SAMPLE_STORE: StoreBrand = { name: 'Lake Print', primary: '#0B5FA5', secondary: '#0A1A2F', logo_url: null, support_email: 'help@lakeprint.example.test', origin: 'https://store.example.test' };

export const SAMPLE: Record<string, unknown> = {
  first_name: 'Sam', order_number: 'Z-10001', order_token: 'a'.repeat(48), order_id: '00000000-0000-0000-0000-000000000002', total: '$480.25', subtotal: '$400.00', shipping: '$25.00', tax: '$55.25', discount: '$10.00', ship_to: 'Toronto, ON',
  expected_from: 'November 20', expected_to: 'November 27, 2026', items: [{ name: 'Essential T-Shirt', detail: '24 x Black, screen print', total: '$400.00' }], link: `${origin}/account/verify?t=x`,
  lead_id: '00000000-0000-0000-0000-000000000001', kind: 'quote', summary: '50 x hoodie, embroidery', estimate: '$1,000.00 to $1,350.00', hours: 24, code: 'ZABC1234', prize: '10% off your order', expires: 'November 20, 2026',
  problem: 'Emails failed to send in the last hour.', since: 'November 13, 09:00', job: 'outbox', error: 'Error', reason: 'The card was declined.', when: 'November 13, 2026 at 09:00', tracking: '1Z999AA10123456784', refunded: '$480.25',
  etransfer_email: 'pay@example.test', balance: '$480.25', was_paid: true, name: 'Team hoodies', note: 'Can we have the logo a little bigger?', by: 'Alex', approved: true, cart_token: 'b'.repeat(48), customer_name: 'Sam Lee',
  quote_number: 'Q-1001', quote_token: 'c'.repeat(48), quote_id: '00000000-0000-0000-0000-000000000003', number: 'Q-1001', amount: '$150.00', refund: '$24.00', claim_number: 'P-1001', resolution: 'We will reprint 3 pieces.', claim_kind: 'damaged',
  shop_name: 'Lake Print', shop: 'Lake Print', job_number: 'J-1001', ship_due: 'November 24, 2026', price: '$150.00', pieces: 24, month: 'November 2026', month_iso: '2026-11', title: 'Logo files', on: 'December 20, 2026', points: 480, tier: 'Silver', reward: '$10.00', until: 'December 31, 2026', message: 'Thanks, that works for us.'
};
