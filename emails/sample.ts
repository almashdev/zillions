// Sample values for every variable of the email catalogue: the unit tests and npm run emails:preview render with these.
// Made-up people on example.test; nothing here is sent.
import type { Sender, StoreBrand } from './theme.ts';

const origin = 'https://zillions.example.test';
export const SAMPLE_SENDER: Sender = { origin, fromName: 'Zillions', fromAddress: 'orders@zillions.example.test', replyTo: 'hello@zillions.example.test', footerAddress: 'Zillions, Toronto, Ontario, Canada', supportEmail: 'hello@zillions.example.test' };
export const SAMPLE_STORE: StoreBrand = { name: 'Lake Print', primary: '#0B5FA5', secondary: '#0A1A2F', logo_url: null, support_email: 'help@lakeprint.example.test', origin: 'https://store.example.test' };

export const SAMPLE: Record<string, unknown> = {
  first_name: 'Sam', order_number: 'Z-10001', order_token: 'a'.repeat(48), order_id: '00000000-0000-0000-0000-000000000002', total: '$480.25', subtotal: '$400.00', shipping: '$25.00', tax: '$55.25', discount: '$10.00', ship_to: 'Toronto, ON',
  expected_from: 'November 20', expected_to: 'November 27, 2026', print_by: 'November 20', items: [{ name: 'Essential T-Shirt', detail: '24 x Black, screen print', total: '$400.00' }], link: `${origin}/account/verify?t=x`,
  lead_id: '00000000-0000-0000-0000-000000000001', kind: 'quote', summary: '50 x hoodie, embroidery', estimate: '$1,000.00 to $1,350.00', hours: 24, code: 'ZABC1234', prize: '10% off your order', expires: 'November 20, 2026',
  problem: 'Emails failed to send in the last hour.', since: 'November 13, 09:00', job: 'outbox', error: 'the provider did not answer', reason: 'The card was declined.', when: 'November 13, 2026 at 09:00', tracking: '1Z999AA10123456784', refunded: '$480.25',
  etransfer_email: 'pay@example.test', balance: 1480, was_paid: true, name: 'Sam Lee', note: 'Can we have the logo a little bigger?', by: 'Alex', approved: true, cart_token: 'b'.repeat(48), customer_name: 'Sam Lee',
  quote_number: 'Q-1001', quote_token: 'c'.repeat(48), quote_id: '00000000-0000-0000-0000-000000000003', number: 'Q-1001', amount: '$150.00', refund: '$24.00', claim_number: 'P-1001', resolution: 'We will reprint 3 pieces.', claim_kind: 'damaged',
  shop_name: 'Lake Print', shop: 'Lake Print', job_number: 'J-1001', ship_due: 'November 24, 2026', price: '$150.00', pieces: 24, month: 'November 2026', month_iso: '2026-11', title: 'Logo files', on: 'December 20, 2026', points: 480, tier: 'Silver', reward: '$10.00', until: 'December 31, 2026', message: 'Thanks, that works for us.',
  job_id: '00000000-0000-0000-0000-000000000004', shop_id: '00000000-0000-0000-0000-000000000005', claim_id: '00000000-0000-0000-0000-000000000006', statement_id: '00000000-0000-0000-0000-000000000007', investor_id: '00000000-0000-0000-0000-000000000008',
  total_before_tax: '$390.00', proof_version: 2, proof_note: 'The logo is centred, 10 inches wide.', changes: 'Make the logo a little bigger.', issue: 'Blanks out of stock', role: 'Print operator', contact: 'orders@lakeprint.example.test',
  item: 'Essential T-Shirt, 24 x Black, screen print', blanks_from: 'Prairie Blanks', payout: '$150.00', first_job: 'J-1000', ship_by: 'November 24, 2026', po_number: 'PO-1001', po_token: 'd'.repeat(48), provider_name: 'Prairie Blanks',
  lines: [{ item: 'Essential T-Shirt, Black, M', qty: 12, total: '$48.00' }, { item: 'Essential T-Shirt, Black, L', qty: 12, total: '$48.00' }], ship_to_name: 'Lake Print', ship_to_phone: '+1 555 0100',
  domain: 'shop.lakeprint.example.test', store_name: 'Lake Print', store_url: 'https://store.example.test', free_url: 'https://lake-print.zillions.example.test', date: 'December 20, 2026', reference: 'BANK-2041', new_shop: 'Hill Stitch', jobs: 3,
  earned: '$450.00', charges: '$20.00', paid: '$430.00', count: 3, posts: 12, mismatches: 0, problems: 0, revenue: '$12,400.00', expenses: '$8,100.00', net: '$4,300.00', net_tax: '$610.00', owed: '$1,250.00', from: '2026-11-01', to: '2026-11-30',
  partner_name: 'Robin', pct: '8', days: 30, portal_token: 'e'.repeat(48), label: 'Robin web shop', hint: '7f3a', investor_name: 'Jordan', sign_token: 'f'.repeat(48), invested_on: 'November 13, 2026', lockup_end: 'November 13, 2027', year: 2026,
  perks: '5% off every order and free proofs', credit: '$10.00', credit_days: 30, kit: 'sample kit', due: 'December 20, 2026', signed: 'November 13, 2026', version: 2, minutes: 60, cadence: 'daily', receipt: 'PLAN-1001'
};

/** Values that mean something else in one template than in the rest. */
const DOCUMENT = { document_number: 'DOC-1042', document_title: 'Wholesale terms for Example Dental Group', sign_by: 'January 9, 2027', document_url: `${origin}/document/${'d'.repeat(64)}`, withdrawn_why: 'The order is cancelled.' };
const MEETING = { with: 'Alex', who: 'Sam Lee', topic: 'Your quote for 50 hoodies', minutes: 30, token: '9'.repeat(48), ends: 'January 16', when: 'Tuesday, January 12 at 10:30 AM (Toronto time)', phone: '+1 555 0100', note: 'Please ask for me at the front desk.', moved: false, meeting_id: '00000000-0000-0000-0000-000000000009' };
const INVOICE = { number: 'ZI-1001', token: 'a'.repeat(48), total: '$452.00', left: '$452.00', due: 'January 16, 2027', tax: '$52.00', tax_label: 'HST 13% (Ontario)', note: 'Thank you for having us at your event.', lines: [{ name: 'Booth set up', detail: '2 x $200.00', total: '$400.00' }] };
const ONLY: Record<string, Record<string, unknown>> = {
  shop_step_reminder: { shop_name: 'Example Press', first_name: 'Pria', action: 'Add your methods, rates and delivery address', why: 'We match each job to a shop by method and price, and we ship the blanks to your address.', time: '10 minutes', href: '/shop/profile' },
  document_to_sign: DOCUMENT, document_reminder: DOCUMENT, document_signed: DOCUMENT, document_withdrawn: DOCUMENT, staff_document_signed: { ...DOCUMENT, document_url: `${origin}/staff/documents/00000000-0000-0000-0000-000000000004` },
  customer_message_received: { via: 'email' },
  customer_finish_request: { form: 'quote', form_name: 'quote request', about: '/quote' },
  customer_request_declined: { words: 'We do not print on leather jackets that are already worn.' },
  customer_request_needs_info: { words: 'How many pieces do you need, and by which day?', reply_by: 'December 1, 2026' },
  customer_invoice: INVOICE, customer_invoice_reminder: { ...INVOICE, late: false }, customer_invoice_payment: { ...INVOICE, amount: '$200.00', left: '$252.00', done: false }, customer_invoice_changed: { ...INVOICE, what: 'credit', amount: '$52.00', left: '$400.00', why: 'One day less than planned.' },
  customer_payment_due: { amount: '$230.25', started: false, cancel: 'page' },
  customer_etransfer_declined: { amount: '$230.25', reason: 'The security answer was not the one on your order page.' },
  customer_payment_extra: { arrived: '$150.00', on_order: '$100.00', extra: '$50.00', why: 'amount', method: 'etransfer' },
  customer_payment_refunded: { refunded: '$45.20', method: 'etransfer' },
  shop_charge_added: { shop_name: 'Maple Print', number: 'FEE-1001', reason: 'Blanks at cost for reprint J-10012 (C-1004)', amount: '$48.00', left: '$48.00' },
  shop_charge_paid: { shop_name: 'Maple Print', number: 'FEE-1001', reason: 'Blanks at cost for reprint J-10012 (C-1004)', amount: '$48.00', left: '$0.00', how: 'payout' },
  shop_charge_late: { shop_name: 'Maple Print', number: 'FEE-1001', reason: 'Blanks at cost for reprint J-10012 (C-1004)', amount: '$48.00', left: '$18.00' },
  shop_charge_void: { shop_name: 'Maple Print', number: 'FEE-1001', reason: 'Blanks at cost for reprint J-10012 (C-1004)', amount: '$48.00', left: '$48.00', why: 'The photos show that the blanks came damaged.' },
  shop_agreement_new: { summary: 'We made the part about reprints clearer, and we added how we handle your documents.', sign_by: 'February 1, 2027', remind: false, late: false },
  shop_fee_change: { what: 'platform_fee', store: 'Lake Print store', was: '10%', value: '8%', starts_on: 'February 1, 2027', note: 'You sold more than planned. Thank you.', up: false, off: false, today: false },
  shop_document_asked: { document: 'Proof of liability insurance', note: 'The page that shows the dates and the amount.' }, shop_document_approved: { document: 'Proof of liability insurance', ends: 'December 31, 2027' },
  shop_document_returned: { document: 'Proof of liability insurance', reason: 'The page with the dates is missing.' }, shop_document_ending: { document: 'Proof of liability insurance', ends: 'January 31, 2027', over: false },
  shop_recruit: { subject: 'Print work for Lake Print', message: 'Hi,\n\nI saw that you screen print in Hamilton. We send shops like yours print jobs with the blanks delivered.\n\nAlex at Zillions' },
  meeting_invite: MEETING, meeting_confirmed: MEETING, meeting_reminder: MEETING, meeting_cancelled: { ...MEETING, by: 'staff', why: 'Alex is out sick.' },
  staff_meeting_booked: MEETING, staff_meeting_cancelled: { ...MEETING, by: 'visitor', why: 'I have another appointment.' },
  customer_payment_corrected: { removed: '$230.25', received: '$0.00', left: '$230.25', waits: true },
  customer_gift_card_pay: { number: 'GC-10001', token: 'sample', amount: '$100.00' },
  customer_gift_card_paid: { number: 'GC-10001', amount: '$100.00', for_name: 'Rae', send_on: 'May 1, 2027' },
  customer_gift_card: { amount: '$100.00', from_name: 'Gil Giver', message: 'Happy birthday. Make something loud.', code: 'ABCD-EFGH-JKMN-PQRS' },
  customer_new_products: { intro: 'Heavier hoodies and a new cap, ready for your design.', products: [{ slug: 'heavy-hoodie', name: 'Heavy Fleece Hoodie', methods: ['screen_print', 'embroidery'], colours: 12, photo: '/Icon.png' }, { slug: 'rope-cap', name: 'Rope Cap', methods: ['embroidery'], colours: 1, photo: null }] },
  customer_order_again: { items: '24 x Essential T-Shirt' },
  staff_owed_digest: { count: 2, total: '$380.25', orders: [{ number: 'Z-10001', name: 'Sam Lee', amount: '$230.25', days: 12, said: false }, { number: 'Z-10004', name: 'Robin Park', amount: '$150.00', days: 4, said: true }] },
  shop_job_week: { open: 2, late: 1, sent: 3, jobs_open: [{ number: 'J-1001', item: 'Essential T-Shirt, 24 x Black, screen print', ship_due: 'November 24', late: true }, { number: 'J-1003', item: 'Fleece Hoodie, 12 x Navy, embroidery', ship_due: 'December 1', late: false }] },
  customer_payment_receipt: { method: 'Card' },
  staff_claim_new: { kind: 'Damaged pieces', note: 'Three shirts arrived with a tear at the seam.' },
  staff_fulfilment_issue: { note: 'Size M is out of stock at the supplier.' },
  shop_reprint_new: { reason: 'Damaged pieces', pieces: 3 },
  shop_payout_sent: { reference: 'J-1001' },
  staff_suspended: { reason: 'Leave until December.' }, staff_restore_requested: { note: 'I was on leave and I am back now.' },
  shop_info_requested: { note: 'Which print methods do you run, and how many pieces a day can you take?' },
  shop_store_domain_live: { price: '$15.00' }, shop_domain_on: { amount: '$15.00' }, shop_domain_renewed: { amount: '$15.00' }, shop_domain_included: { date: '' },
  holiday_greeting: { holiday: 'Thanksgiving', greeting: 'Happy Thanksgiving', message: 'we are thankful for you. We wish you a full table and a good long weekend.', solemn: false, points: 100, offer: { code: 'THANKSGIVINGGIFT27', bps: 500, max_cents: 5000, ends_on: '2027-10-25' } },
  account_email_confirm: { account: 'sam@example.test', link: 'https://zillions.example.test/account/email?t=sample-token-sample-token' }, account_email_changed: {}, account_merge_confirm: { email: 'sam@example.test', other: 'sam.work@example.test', what: ['2 orders', '250 points'], token: 'sample-token-sample-token' }, account_merged: { email: 'sam@example.test', other: 'sam.work@example.test' },
  customer_order_price_changed: { what: 'Back print added on 24 pieces, $60.00 more before tax', note: 'You asked for the back print on Tuesday.', old_total: '$412.45', paid: '$412.45', left: '$67.80' },
  customer_order_change_asked: { changes: ['Essential T-Shirt, Black: 30 pieces (M x 10, L x 20) instead of 24 (M x 12, L x 12)'], note: 'You told us on the phone that six people joined.', old_total: '$412.45', new_total: '$498.20', more: '$85.75', until: 'January 8', asked_by: 'staff', outcome: 'open' },
  customer_order_change_reminder: { changes: ['Essential T-Shirt, Black: 30 pieces (M x 10, L x 20) instead of 24 (M x 12, L x 12)'], note: 'You told us on the phone that six people joined.', old_total: '$412.45', new_total: '$498.20', more: '$85.75', until: 'January 8', asked_by: 'staff', outcome: 'open' },
  customer_order_change_result: { changes: ['Essential T-Shirt, Black: 30 pieces (M x 10, L x 20) instead of 24 (M x 12, L x 12)'], note: 'You told us on the phone that six people joined.', old_total: '$412.45', new_total: '$498.20', more: '$85.75', until: 'January 8', asked_by: 'staff', outcome: 'declined', reason: 'The garments for the extra pieces are sold out.' },
  shop_job_changed: { shop_name: 'Maple Print', item: 'Essential T-Shirt, 30 x Black, screen print', pieces: '30', sizes: 'M x 10, L x 20', address: true, needed_by: 'January 20', payout: '$96.00' },
  customer_quote_changed: { old_total: '$420.00', note: 'We took the setup fee off the second line.' },
  customer_quote_ready: { note: 'The price includes your logo on the front and back.' },
  account_terms_updated: { summary: 'You can now cancel an order from your order page until it goes into production.' },
  shop_data_check: { items: ['Add your payout account.', 'Add a photo of your press.'] },
  customer_data_check: { number: 'Z-10001', items: ['The postal code does not match the city.', 'The phone number is one digit short.'] },
  notify_digest: { items: [{ template: 'customer_order_shipped', vars: { order_number: 'Z-10001', order_token: 'a'.repeat(48) } }, { template: 'customer_quote_reminder', vars: { quote_number: 'Q-1001', quote_token: 'c'.repeat(48), total_before_tax: '$390.00', expires: 'November 20, 2026' } }] },
  customer_follow_up: { kind: 'quote_over', about: '40 x Mugs', signer: 'Ana' },
  staff_digest: { when: 'week', queues: [{ k: 'Follow-ups due', n: '3', url: '/staff/leads?status=due' }, { k: 'Late orders', n: '1', url: '/staff/orders?status=late' }], todos: [{ title: 'Call them: Sam Lee, try 2 of 4', late: true }, { title: 'Send the proof of Z-10001', late: false }], week: [{ k: 'New leads', v: '12' }, { k: 'Quotes sent', v: '7' }] },
  admin_digest: { items: [{ line: 'New quote lead', more: 2 }, { line: 'Order Z-10001 paid: $480.25', more: 0 }] }
};
/** The sample values of one template. */
export const sampleFor = (code: string): Record<string, unknown> => ({ ...SAMPLE, ...ONLY[code] });
