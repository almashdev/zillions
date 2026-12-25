-- 0027: every customer email is also an update in the account; urgent ones are also texted through the shared line.
select test.suite('12 updates on every channel');
insert into zil.customers (email, name, phone) values ('cara.channel@example.test', 'Cara Channel', '+15550100931'), ('quinn.quiet@example.test', 'Quinn Quiet', '+15550100932');
create temp table t_c as select (select id from zil.customers where email = 'cara.channel@example.test') cara, (select id from zil.customers where email = 'quinn.quiet@example.test') quinn;

select app.email_enqueue('customer_order_shipped', 'Cara.Channel@example.test', '{"order_number":"Z-9001","tracking":"TRK123"}', 'transactional', 'ch-1');
select test.ok('a routine email is queued', exists (select 1 from zil.email_jobs where dedupe_key = 'ch-1'));
select test.eq('and saved in the account with the values filled in', (select body from zil.customer_notice where dedupe_key = 'ch-1'), 'Your order is on its way. Tracking: TRK123.');
select test.eq('linking to the order', (select link from zil.customer_notice where dedupe_key = 'ch-1'), '/account/orders/Z-9001');
select test.ok('but not texted', not exists (select 1 from zil.text_outbox where to_phone = '+15550100931'));

select app.email_enqueue('customer_proof_ready', 'cara.channel@example.test', '{"order_number":"Z-9001","proof_version":"2"}', 'transactional', 'ch-2');
select test.eq('an urgent one is also texted, with no business name', (select body from zil.text_outbox where to_phone = '+15550100931' and template = 'customer_proof_ready'),
  'Your proof for order Z-9001 is ready. We start printing once you approve it from the link in our email.');
select test.eq('signed as set in Settings, about the customer when the order is not found', (select signer || ':' || about_kind from zil.text_outbox where to_phone = '+15550100931' and template = 'customer_proof_ready'), 'The team:customer');
select app.email_enqueue('customer_proof_ready', 'cara.channel@example.test', '{"order_number":"Z-9001","proof_version":"2"}', 'transactional', 'ch-2');
select test.eq('a repeat adds nothing anywhere', (select count(*)::int from zil.text_outbox where to_phone = '+15550100931') + (select count(*)::int from zil.customer_notice where dedupe_key = 'ch-2'), 2);
select app.email_enqueue('customer_payment_failed', 'cara.channel@example.test', '{"order_number":"Z-9001"}', 'transactional', 'ch-3');
select app.email_enqueue('account_security_notice', 'cara.channel@example.test', '{"when":"May 1, 2026 at 10:00"}', 'transactional', 'ch-4');
select app.email_enqueue('customer_quote_reminder', 'cara.channel@example.test', '{"quote_number":"Q-1","quote_token":"tok","expires":"May 9"}', 'transactional', 'ch-5');
select test.eq('at most the daily number of automatic texts', (select count(*)::int from zil.text_outbox where to_phone = '+15550100931' and template is not null), 3);
select test.ok('the email still goes at the cap', exists (select 1 from zil.email_jobs where dedupe_key = 'ch-5'));
select test.eq('a quote update links to the quote page', (select link from zil.customer_notice where dedupe_key = 'ch-5'), '/q/tok');

insert into app.contact_consent (phone, brand_id, channel, status, basis) select '+15550100932', id, 'text', 'withdrawn', 'express' from app.brand limit 1;
select app.email_enqueue('customer_payment_failed', 'quinn.quiet@example.test', '{"order_number":"Z-9002"}', 'transactional', 'ch-6');
select test.ok('a number that replied STOP gets no automatic text', not exists (select 1 from zil.text_outbox where to_phone = '+15550100932'));
select test.ok('but the update is in the account', exists (select 1 from zil.customer_notice where dedupe_key = 'ch-6'));

delete from zil.text_outbox where to_phone = '+15550100931';
update zil.settings set value = value || '{"text_urgent": false}'::jsonb where key = 'notify';
select app.email_enqueue('customer_payment_failed', 'cara.channel@example.test', '{"order_number":"Z-9003"}', 'transactional', 'ch-7');
select test.ok('with the setting off, nothing is texted', not exists (select 1 from zil.text_outbox where to_phone = '+15550100931'));
update zil.settings set value = value || '{"text_urgent": true}'::jsonb where key = 'notify';

select app.email_enqueue('customer_order_in_production', 'cara.channel@example.test', '{"order_number":"Z-9004","expected_from":null}', 'transactional', 'ch-10');
select test.eq('an order without dates says nothing about them', (select body from zil.customer_notice where dedupe_key = 'ch-10'), 'Your order is being printed.');
select app.email_enqueue('customer_order_in_production', 'cara.channel@example.test', '{"order_number":"Z-9005","expected_from":"May 4","expected_to":"May 9, 2027"}', 'transactional', 'ch-11');
select test.eq('and with dates it gives them', (select body from zil.customer_notice where dedupe_key = 'ch-11'), 'Your order is being printed. Expected between May 4 and May 9, 2027.');
select test.eq('one sentence with a gap still says something', app.fill('Report {claim_number}: tracking {tracking}.', '{"claim_number":"C-1"}'), 'Report C-1: tracking .');

select app.email_enqueue('customer_order_shipped', 'nobody@example.test', '{"order_number":"Z-1"}', 'transactional', 'ch-8');
select test.ok('an address with no customer gets the email only', exists (select 1 from zil.email_jobs where dedupe_key = 'ch-8') and not exists (select 1 from zil.customer_notice where dedupe_key = 'ch-8'));
select app.email_enqueue('customer_order_shipped', 'cara.channel@example.test', '{"order_number":"Z-1"}', 'marketing', 'ch-9');
select test.ok('marketing email makes no update', not exists (select 1 from zil.customer_notice where dedupe_key = 'ch-9'));

select test.eq('the account shows the unread count', (app.customer_notices((select cara from t_c)) ->> 'unread')::int, (select count(*)::int from zil.customer_notice where customer_id = (select cara from t_c)));
select app.customer_notices_read((select cara from t_c));
select test.eq('opening the list marks them read', (app.customer_notices((select cara from t_c)) ->> 'unread')::int, 0);
select test.eq('a customer sees only their own updates', jsonb_array_length(app.customer_notices((select quinn from t_c)) -> 'rows'), 1);
select test.throws('a text that is not urgent is refused', $$update zil.notice_kind set text_body = 'This is not urgent at all.' where template = 'customer_order_shipped'$$, 'notice_kind_check');
select test.throws('a text that names the business is refused', $$update zil.notice_kind set text_body = 'Your Zillions proof is ready.' where template = 'customer_proof_ready'$$, 'notice_kind_text_body_check');
select test.ok('no wording has a long dash or a placeholder left over', not exists (select 1 from zil.notice_kind where concat(title, body, text_body) ~ '[\u2013\u2014]|\{\{'));
update zil.customer_notice set created_at = now() - interval '400 days' where dedupe_key = 'ch-1';
select test.eq('updates older than the keep days are purged', app.customer_notices_purge(), 1);

delete from zil.text_outbox where to_phone in ('+15550100931', '+15550100932');
delete from zil.email_jobs where dedupe_key like 'ch-%';

-- the city is Toronto (0131); the street address is set on the server
select test.ok('the email footer and the invoice say Toronto',
  app.setting('email') ->> 'footer_address' = 'Zillions, Toronto, Ontario, Canada' and app.setting('invoice') ->> 'address' = 'Toronto, Ontario, Canada');
