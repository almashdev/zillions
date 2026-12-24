-- 0093 (REQ-008): Today's To-dos, hottest leads with the reason, the call log, bulk steps, orders by step, saved replies, the customer
-- page and the record search, each with who may and who may not.
select test.suite('staff desk');
select test.mk_staff('sd_a', 'sales'); select test.mk_staff('sd_b', 'sales'); select test.mk_staff('sd_adm', 'admin'); select test.mk_staff('sd_pro', 'production'); select test.mk_staff('sd_fin', 'finance');
create function pg_temp.d(p_who text, p_kind text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_kind, p_name, p) $$;
insert into app.lead (id, kind, name, email, phone, value_cents, created_at, owner_id) values
  (test.id('sd:hot'), 'quote', 'Hattie Hot', 'sd-hot@example.test', '+14165550190', 150000, now(), null),
  (test.id('sd:cool'), 'game', 'Carl Cool', 'sd-cool@example.test', null, null, now() - interval '20 days', null),
  (test.id('sd:held'), 'contact', 'Hal Held', 'sd-held@example.test', null, null, now(), test.id('staff:sd_b'));
select test.eq('a fresh big request with a phone is hot', app.lead_heat(l) ->> 'level', 'hot') from app.lead l where id = test.id('sd:hot');
select test.ok('and says why', (select app.lead_heat(l) -> 'why' @> '["Just asked", "Big order"]' from app.lead l where id = test.id('sd:hot')));
select test.eq('an old game claim is cool', (select app.lead_heat(l) ->> 'level' from app.lead l where id = test.id('sd:cool')), 'cool');
create temp table sd_open as select r ->> 'name' as name, n from jsonb_array_elements(pg_temp.d('sd_a', 'staff_read', 'leads', '{"status":"open","limit":200}') -> 'rows') with ordinality t(r, n);
select test.ok('the work list puts the hot lead before the cool one', (select n from sd_open where name = 'Hattie Hot') < (select n from sd_open where name = 'Carl Cool'));
select test.eq('Sales do not see a colleague''s lead in it', (select count(*) from sd_open where name = 'Hal Held'), 0::bigint);

select test.throws('a call that reached them needs what was said', $$select pg_temp.d('sd_a', 'staff_do', 'lead_call_log', jsonb_build_object('id', test.id('sd:hot'), 'outcome', 'reached'))$$, 'what was said');
select test.throws('Sales cannot log a call on a colleague''s lead', $$select pg_temp.d('sd_a', 'staff_do', 'lead_call_log', jsonb_build_object('id', test.id('sd:held'), 'outcome', 'voicemail'))$$, 'does not exist');
select test.throws('a follow-up day in the past is refused', $$select pg_temp.d('sd_a', 'staff_do', 'lead_call_log', jsonb_build_object('id', test.id('sd:hot'), 'outcome', 'voicemail', 'next_on', '2020-01-01'))$$, 'from today');
select pg_temp.d('sd_a', 'staff_do', 'lead_call_log', jsonb_build_object('id', test.id('sd:hot'), 'outcome', 'reached', 'note', 'Wants 60 hoodies', 'next_on', (now() at time zone 'America/Toronto')::date));
select test.eq('a logged call takes the lead, moves it on and sets the day', (select status || ' ' || (owner_id = test.id('staff:sd_a')) || ' ' || (next_on = (now() at time zone 'America/Toronto')::date) from app.lead where id = test.id('sd:hot')), 'contacted true true');
select test.ok('and keeps what was said', exists (select 1 from zil.lead_notes where lead_id = test.id('sd:hot') and note like 'Call: spoke with them. Wants 60 hoodies%'));
select test.ok('the follow-up shows on Today', exists (select 1 from jsonb_array_elements(pg_temp.d('sd_a', 'staff_read', 'dashboard') -> 'queues') q where q ->> 'k' = 'Follow-ups due' and (q ->> 'n')::int >= 1));

select test.throws('nothing ticked is refused', $$select pg_temp.d('sd_a', 'staff_do', 'leads_bulk', '{"ids":"","do":"take"}')$$, 'at least one');
select test.eq('several at once: the one it may not take is counted, not hidden', left(pg_temp.d('sd_a', 'staff_do', 'leads_bulk', jsonb_build_object('ids', test.id('sd:cool') || ',' || test.id('sd:held'), 'do', 'take')) ->> 'message', 30), '1 lead changed. 1 not changed:');
select test.eq('and stays with the colleague', (select owner_id from app.lead where id = test.id('sd:held')), test.id('staff:sd_b'));

insert into zil.customers (id, email, name, phone) values (test.id('sd:cust'), 'sd-hot@example.test', 'Hattie Hot', '+14165550190');
insert into zil.orders (id, number, token, tenant_id, customer_id, customer_name, shipping_address, province, subtotal_cents, shipping_cents, tax_cents, total_cents, discount_cents, status, paid_at)
  select test.id('sd:o1'), 'ZSD-01', md5('sd-order'), (select id from zil.tenants where is_zillions), test.id('sd:cust'), 'Hattie Hot', '{"postal_code":"V6B 1A1","province":"ON"}', 'ON', 6000, 0, 0, 6000, 0, 'paid', now();
update zil.settings set value = value || '{"required_before_production":true}' where key = 'proof';
select test.eq('a paid order without a proof waits for one', (select x ->> 'step' from jsonb_array_elements(pg_temp.d('sd_pro', 'staff_read', 'orders_board') -> 'rows') x where x ->> 'number' = 'ZSD-01'), 'proof');
select test.throws('in bulk too, production waits for the approved proof', $$select pg_temp.d('sd_pro', 'ops_do', 'orders_bulk', jsonb_build_object('ids', test.id('sd:o1'), 'status', 'in_production'))$$, 'proof');
select test.throws('orders are not shipped in bulk', $$select pg_temp.d('sd_pro', 'ops_do', 'orders_bulk', jsonb_build_object('ids', test.id('sd:o1'), 'status', 'shipped'))$$, 'tracking number');
select test.throws('Sales cannot move orders in bulk', $$select pg_temp.d('sd_a', 'ops_do', 'orders_bulk', jsonb_build_object('ids', test.id('sd:o1'), 'status', 'delivered'))$$, '');

insert into app.todo (id, title, role) values (test.id('sd:t1'), 'Call the courier', 'production');
insert into app.todo (id, title, role, url) values (test.id('sd:t2'), 'Check a job', 'production', '/staff/fulfilment');
select test.ok('a To-do shows to its role', pg_temp.d('sd_pro', 'staff_read', 'dashboard') -> 'todos' @> '[{"title":"Call the courier","may_done":true}]');
select test.ok('and not to another', not pg_temp.d('sd_fin', 'staff_read', 'dashboard') -> 'todos' @> '[{"title":"Call the courier"}]');
select test.throws('another role cannot close it', $$select pg_temp.d('sd_fin', 'staff_do', 'todo_act', jsonb_build_object('id', test.id('sd:t1'), 'do', 'done'))$$, 'belongs to someone else');
select test.throws('a To-do with its own work closes by that work', $$select pg_temp.d('sd_pro', 'staff_do', 'todo_act', jsonb_build_object('id', test.id('sd:t2'), 'do', 'done'))$$, 'closes by itself');
select pg_temp.d('sd_pro', 'staff_do', 'todo_act', jsonb_build_object('id', test.id('sd:t1'), 'do', 'done'));
select pg_temp.d('sd_pro', 'staff_do', 'todo_act', jsonb_build_object('id', test.id('sd:t2'), 'do', 'later'));
select test.ok('done and tomorrow both leave the list', not pg_temp.d('sd_pro', 'staff_read', 'dashboard') -> 'todos' @> '[{"title":"Call the courier"}]' and not pg_temp.d('sd_pro', 'staff_read', 'dashboard') -> 'todos' @> '[{"title":"Check a job"}]');

select test.throws('Finance cannot change saved replies', $$select pg_temp.d('sd_fin', 'staff_do', 'reply_do', '{"do":"save","title":"Hello","body":"Hello there"}')$$, 'Saved replies are for');
select pg_temp.d('sd_a', 'staff_do', 'reply_do', '{"do":"save","title":"SD reply","body":"Hi {name}, one moment.","about":"lead"}');
select test.ok('a saved reply is offered', pg_temp.d('sd_a', 'staff_read', 'replies') -> 'replies' @> '[{"title":"SD reply","about":"lead"}]');
select test.ok('the call helper has a script for each kind of lead', (select bool_and(exists (select 1 from jsonb_array_elements(pg_temp.d('sd_a', 'staff_read', 'replies') -> 'scripts') s where s #> '{body,for}' ? k)) from unnest(array['quote', 'contact', 'supplier', 'partner', 'checkout']) k));

select test.eq('the customer page has the order', pg_temp.d('sd_a', 'staff_read', 'customer', jsonb_build_object('id', test.id('sd:cust'))) #>> '{orders,0,number}', 'ZSD-01');
select test.eq('the search finds an order by its number', (select g #>> '{rows,0,href}' from jsonb_array_elements(pg_temp.d('sd_a', 'staff_read', 'search', '{"q":"zsd-01"}')) g where g ->> 'key' = 'orders'), '/staff/orders/' || test.id('sd:o1'));
select test.eq('a person by the digits of a phone', (select jsonb_array_length(g -> 'rows') from jsonb_array_elements(pg_temp.d('sd_adm', 'staff_read', 'search', '{"q":"555-0190"}')) g where g ->> 'key' = 'customers'), 1);
select test.eq('Sales do not find a colleague''s lead', (select jsonb_array_length(g -> 'rows') from jsonb_array_elements(pg_temp.d('sd_a', 'staff_read', 'search', '{"q":"Hal Held"}')) g where g ->> 'key' = 'leads'), 0);
select test.eq('a % sign is only a character', (select sum(jsonb_array_length(g -> 'rows')) from jsonb_array_elements(pg_temp.d('sd_adm', 'staff_read', 'search', '{"q":"%%"}')) g), 0::numeric);

select test.throws('an Admin cannot pause their own access', $$select pg_temp.d('sd_adm', 'admin_do', 'staff_access_do', jsonb_build_object('what', 'suspend', 'id', test.id('staff:sd_adm'), 'reason', 'On leave'))$$, 'your own access');
select test.eq('nothing of it is open around the door', (select count(*) from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('lead_heat', 'leads_bulk', 'orders_bulk', 'orders_board', 'staff_search', 'customer_page', 'saved_reply_do', 'staff_todo_act', 'lead_call_log') and has_function_privilege('service_role', p.oid, 'execute')), 0::bigint);
