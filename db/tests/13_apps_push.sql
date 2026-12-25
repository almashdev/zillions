-- R2b: phone alerts in the store app for customers and staff.
select test.suite('13 apps and push');
insert into zil.customers (email, name, phone) values ('pushseller@example.test', 'Pia Push', '+15550100911'), ('pushother@example.test', 'Omar Other', null);
select id as seller from zil.customers where email = 'pushseller@example.test' \gset
select id as other from zil.customers where email = 'pushother@example.test' \gset
select test.mk_staff('pushsales', 'sales') as sales \gset

select test.throws('a phone registers only for a signed-in person', $$select app.push_register('{"platform": "ios", "token": "tok-ios-aaaaaaaaaaaaaaaaaaaa"}')$$, 'Sign in');
select test.throws('only iPhone and Android register', format($$select app.push_register('{"customer_id": "%s", "platform": "web", "token": "tok-web-aaaaaaaaaaaaaaaaaaaa"}')$$, :'seller'), 'could not be set up');
select app.push_register(jsonb_build_object('customer_id', :'seller', 'platform', 'ios', 'token', 'tok-seller-ios-aaaaaaaaaaaa', 'device', 'iPhone'));
select app.push_register(jsonb_build_object('customer_id', :'other', 'platform', 'android', 'token', 'tok-other-and-aaaaaaaaaaaa', 'device', 'Android phone'));
select app.push_register(jsonb_build_object('staff_id', :'sales', 'platform', 'ios', 'token', 'tok-staff-ios-aaaaaaaaaaaaa'));
select app.push_state(jsonb_build_object('customer_id', :'seller', 'token', 'tok-seller-ios-aaaaaaaaaaaa')) as st \gset
select test.ok('the state names this phone, the seller topics and every topic on by default', (:'st'::jsonb ->> 'this_device')::boolean and :'st'::jsonb -> 'all' = '["orders", "proofs", "quotes", "account"]'::jsonb and :'st'::jsonb -> 'topics' = :'st'::jsonb -> 'all' and :'st'::jsonb ->> 'role' = 'customer');
select test.eq('staff have their own topics', app.push_state(jsonb_build_object('staff_id', :'sales')) -> 'all', '["leads", "orders", "visitors", "alerts"]'::jsonb);

-- every seller notice is a phone alert on its topic
select app.email_enqueue('customer_proof_ready', 'pushseller@example.test', '{"order_number":"Z-7001","proof_version":"1"}', 'transactional', 'push-1');
select test.ok('a proof queues an urgent alert on the proofs topic that opens the order', exists (select 1 from zil.push_outbox o join zil.push_device d on d.id = o.device_id where d.customer_id = :'seller' and o.topic = 'proofs' and o.urgent
  and o.payload ->> 'url' = '/account/orders/Z-7001' and o.payload ->> 'title' = 'Your proof is ready to approve'));
select app.email_enqueue('customer_order_shipped', 'pushseller@example.test', '{"order_number":"Z-7001","tracking":"T1"}', 'transactional', 'push-2');
select test.ok('a shipped order goes on the orders topic, not urgent', exists (select 1 from zil.push_outbox o join zil.push_device d on d.id = o.device_id where d.customer_id = :'seller' and o.topic = 'orders' and not o.urgent));
select test.eq('another seller''s phone gets nothing', (select count(*) from zil.push_outbox o join zil.push_device d on d.id = o.device_id where d.customer_id = :'other'), 0::bigint);

-- topics: a person's choice is kept; an alert for a topic that is off is not queued
select test.throws('topics come from the list', format($$select app.push_set_topics('{"customer_id": "%s", "topics": ["offers", "lottery"]}')$$, :'seller'), 'from the list');
select app.push_set_topics(jsonb_build_object('customer_id', :'seller', 'topics', '["orders"]'::jsonb));
select test.eq('a topic that is off queues nothing', app.push_notify(:'seller', null, 'quotes', 'New quote', 'x', '/account'), 0);
select test.eq('a topic that is on queues one', app.push_notify(:'seller', null, 'orders', 'Shipped', 'Write to pay@example.test or 416 555 0144', 'https://evil.example.test/x'), 1);
select test.eq('an address outside the site becomes the home page', (select payload ->> 'url' from zil.push_outbox order by id desc limit 1), '/');
select test.ok('an alert never carries an email or a phone number', (select payload::text !~ '555 0144|@example' from zil.push_outbox order by id desc limit 1));

-- staff alerts reach staff phones
insert into app.alert (staff_id, code, tier, title, body, url, grp) values (:'sales', 'lead_waiting', 'urgent', 'A new lead has no owner', 'Take it or assign it.', '/staff/leads', 'leads');
insert into app.alert (staff_id, code, tier, title, body, url, grp) values (:'sales', 'morning', 'digest', 'Your morning list', 'x', '/staff', 'leads');
select test.ok('an urgent staff alert is queued as urgent for the staff phone', exists (select 1 from zil.push_outbox o join zil.push_device d on d.id = o.device_id where d.staff_id = :'sales' and o.urgent and o.topic = 'alerts'));
select test.eq('a digest is not pushed', (select count(*) from zil.push_outbox o join zil.push_device d on d.id = o.device_id where d.staff_id = :'sales'), 1::bigint);

-- the sender: due rows carry the token; outcomes are applied; a removed app loses its device
select app.push_test(jsonb_build_object('customer_id', :'other'));
select app.push_due('{"limit": 50}') as due \gset
select test.ok('due alerts carry the phone token and the payload', jsonb_array_length(:'due'::jsonb -> 'rows') >= 4 and :'due'::jsonb #>> '{rows,0,token}' is not null and :'due'::jsonb #>> '{rows,0,payload,title}' is not null);
select test.eq('rows handed out are not handed out again at once', jsonb_array_length(app.push_due('{"limit": 50}') -> 'rows'), 0);
select app.push_result(jsonb_build_object('results', (select jsonb_agg(jsonb_build_object('id', r ->> 'id', 'outcome', case when r ->> 'token' like 'tok-other%' then 'gone' else 'sent' end)) from jsonb_array_elements(:'due'::jsonb -> 'rows') r)));
select test.ok('sent alerts are marked and the phone remembers', (select count(*) from zil.push_outbox where status = 'sent') >= 2 and (select last_sent_at is not null from zil.push_device where customer_id = :'seller'));
select test.eq('a phone whose app was removed is forgotten', (select count(*) from zil.push_device where customer_id = :'other'), 0::bigint);
select test.eq('another person cannot remove a phone that is not theirs', (app.push_unregister(jsonb_build_object('customer_id', :'seller', 'token', 'tok-staff-ios-aaaaaaaaaaaaa')) ->> 'n')::integer, 0);
-- the same phone, another person: what waited for the first person is never sent to the second
select app.push_test(jsonb_build_object('customer_id', :'seller'));
select app.push_register(jsonb_build_object('customer_id', :'seller', 'platform', 'ios', 'token', 'tok-seller-ios-aaaaaaaaaaaa'));
select test.ok('the same person opening the app again keeps the waiting alerts', exists (select 1 from zil.push_outbox o join zil.push_device d on d.id = o.device_id where d.token = 'tok-seller-ios-aaaaaaaaaaaa' and o.status = 'queued'));
select app.push_register(jsonb_build_object('customer_id', :'other', 'platform', 'ios', 'token', 'tok-seller-ios-aaaaaaaaaaaa'));
select test.eq('another person signing in on the phone gets none of the alerts that waited', (select count(*) from zil.push_outbox o join zil.push_device d on d.id = o.device_id where d.token = 'tok-seller-ios-aaaaaaaaaaaa' and o.status = 'queued'), 0::bigint);
select app.push_test(jsonb_build_object('customer_id', :'other'));
select app.push_register(jsonb_build_object('staff_id', :'sales', 'platform', 'ios', 'token', 'tok-seller-ios-aaaaaaaaaaaa'));
select test.eq('nor does a staff person who signs in after a customer', (select count(*) from zil.push_outbox o join zil.push_device d on d.id = o.device_id where d.token = 'tok-seller-ios-aaaaaaaaaaaa' and o.status = 'queued'), 0::bigint);
-- cleaning goes by the time an alert was due
select app.push_test(jsonb_build_object('staff_id', :'sales'));
update zil.push_outbox set created_at = now() - interval '20 days', send_after = now() + interval '1 hour' where id = (select max(id) from zil.push_outbox);
select app.push_result('{"results": []}');
select test.ok('an old alert that is due later is kept', exists (select 1 from zil.push_outbox where created_at < now() - interval '19 days'));
update zil.push_outbox set send_after = now() - interval '15 days' where created_at < now() - interval '19 days';
select app.push_result('{"results": []}');
select test.ok('an alert that was due two weeks ago is cleaned', not exists (select 1 from zil.push_outbox where created_at < now() - interval '19 days'));
select app.push_register(jsonb_build_object('customer_id', :'seller', 'platform', 'ios', 'token', 'tok-seller-ios-aaaaaaaaaaaa'));
select test.eq('turning alerts off removes the phone', (app.push_unregister(jsonb_build_object('customer_id', :'seller', 'token', 'tok-seller-ios-aaaaaaaaaaaa')) ->> 'n')::integer, 1);
select test.ok('the server role cannot read phone tokens directly', not has_table_privilege('service_role', 'zil.push_device', 'select'));

update app.staff set active = false where id = :'sales';
select test.eq('staff access that ends takes the phone off their alerts at once', (select count(*) from zil.push_device where staff_id = :'sales'), 0::bigint);
update app.staff set active = true where id = :'sales';
delete from zil.customer_notice where customer_id in (:'seller', :'other');
delete from zil.text_outbox where to_phone = '+15550100911';
delete from zil.email_jobs where dedupe_key like 'push-%';

-- account deletion asked from the app
select app.customer_deletion(:'seller', 'request');
select test.ok('asking records it once, with a to-do for Support', (select deletion_requested_at is not null from zil.customers where id = :'seller') and (select count(*) from app.todo where source = 'deletion:' || :'seller' and done_at is null) = 1);
select app.customer_deletion(:'seller', 'request');
select test.eq('asking twice is still one to-do', (select count(*)::int from app.todo where source = 'deletion:' || :'seller'), 1);
select app.customer_deletion(:'seller', 'withdraw');
select test.ok('taking it back closes the to-do', (select deletion_requested_at is null from zil.customers where id = :'seller') and not exists (select 1 from app.todo where source = 'deletion:' || :'seller' and done_at is null));
select test.throws('an unknown person cannot ask', $$select app.customer_deletion(gen_random_uuid(), 'request')$$, 'Sign in');
