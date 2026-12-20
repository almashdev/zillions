-- REQ-029 (0085): every data check shows for a test print shop, order or customer; a warning can be put off or marked
-- correct with a reason, a blocking one cannot; staff remind once a day; the record pages carry the pop-up.
select test.suite('85 data checks');
create function pg_temp.keys(p jsonb) returns text language sql as $$ select coalesce(string_agg(x ->> 'key', ',' order by x ->> 'key'), '') from jsonb_array_elements(p) x $$;
create temp table ids as select test.mk_staff('Dee Checks', 'support') as sup, test.mk_staff('Fay Checks', 'finance') as fin;
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb) returns jsonb language sql as $$
  select app.door(case p_who when 'sup' then (select sup from ids) else (select fin from ids) end, 'aal2', p_call, p_name, p) $$;
insert into zil.print_shops (id, slug, name, status, contact_name, email, province, address, capabilities, service_provinces, capacity_per_day) values
  ('00000000-0000-4000-8000-0000000085a1', 'dc85-press', 'Dc Press', 'active', 'Pia Press', 'dc85-press@example.test', 'ON', '{"postal_code":"V6B 1A1"}', '{dtg}', '{ON}', 100);
insert into app.payout_bank (party_id, account_holder, institution_no, transit_no, account_no, account_last4) values ('00000000-0000-4000-8000-0000000085a1', 'Someone Else', '001', '12345', 'enc', '1234');
insert into zil.customers (id, email, name) values ('00000000-0000-4000-8000-0000000085c1', 'dc85-cust@example.test', null);
insert into zil.orders (id, number, token, tenant_id, customer_id, customer_name, shipping_address, province, subtotal_cents, shipping_cents, tax_cents, total_cents, status)
  select '00000000-0000-4000-8000-0000000085b1', 'ZDC-85', repeat('d', 32), (select id from zil.tenants where is_zillions), '00000000-0000-4000-8000-0000000085c1', 'Cam', '{"postal_code":"V6B 1A1","province":"ON"}', 'ON', 1000, 0, 0, 1000, 'paid';

select test.eq('every registry row has its function', (select count(*)::int from app.data_check_unwired()), 0);
select test.eq('the shop: agreement, bank name and postal code (the bank account clears the payout block)', pg_temp.keys(app.data_issues_of('shop', '00000000-0000-4000-8000-0000000085a1')), 'shop_agreement,shop_payout_name,shop_phone,shop_postal');
update app.payout_bank set is_current = false where party_id = '00000000-0000-4000-8000-0000000085a1';
select test.ok('no bank account: the payout is blocking', app.data_issues_of('shop', '00000000-0000-4000-8000-0000000085a1') @> '[{"key":"shop_payout","severity":"blocking"}]');
update app.payout_bank set is_current = true where party_id = '00000000-0000-4000-8000-0000000085a1';
select test.ok('the capacity check is wired (a zero capacity cannot be stored, so it stays quiet here)', app.dc_shop_capacity('00000000-0000-4000-8000-0000000085a1') is null and exists (select 1 from app.data_check where key = 'shop_capacity'));
select test.eq('the order: postal code in another province and no phone', pg_temp.keys(app.data_issues_of('order', '00000000-0000-4000-8000-0000000085b1')), 'order_phone,order_postal');
select test.eq('the customer with a paid order: phone and name', pg_temp.keys(app.data_issues_of('customer', '00000000-0000-4000-8000-0000000085c1')), 'customer_name,customer_phone');
select test.ok('the message names the fix', (select x ->> 'fix' <> '' and x ->> 'message' like '%Someone Else%' from jsonb_array_elements(app.data_issues_of('shop', '00000000-0000-4000-8000-0000000085a1')) x where x ->> 'key' = 'shop_payout_name'));

-- the record pages and the list
select test.eq('the order page carries the order''s and the customer''s', jsonb_array_length(pg_temp.d('sup', 'staff_read', 'order', '{"id":"00000000-0000-4000-8000-0000000085b1"}') -> 'data_checks'), 4);
select test.eq('the print shop page carries the pop-up', jsonb_array_length(pg_temp.d('sup', 'staff_read', 'print_shop', '{"id":"00000000-0000-4000-8000-0000000085a1"}') -> 'data_checks'), 4);
select test.ok('the list has the shop, the order and the customer', (select (j -> 'shops') @> '[{"id":"00000000-0000-4000-8000-0000000085a1"}]' and (j -> 'orders') @> '[{"id":"00000000-0000-4000-8000-0000000085b1"}]'
  and (j -> 'customers') @> '[{"id":"00000000-0000-4000-8000-0000000085c1"}]' from (select pg_temp.d('sup', 'staff_read', 'data_checks', '{}') j) x));

-- answers
select test.throws('a blocking issue cannot be put off', $$select pg_temp.d('sup', 'staff_do', 'data_check_answer', '{"key":"order_postal","subject_id":"00000000-0000-4000-8000-0000000085b1","answer":"later"}')$$, 'cannot be put off');
select test.throws('It is correct needs the reason', $$select pg_temp.d('fin', 'staff_do', 'data_check_answer', '{"key":"shop_payout_name","subject_id":"00000000-0000-4000-8000-0000000085a1","answer":"correct"}')$$, 'Say why');
select pg_temp.d('fin', 'staff_do', 'data_check_answer', '{"key":"shop_payout_name","subject_id":"00000000-0000-4000-8000-0000000085a1","answer":"correct","reason":"The owner''s holding company"}');
select test.ok('marked correct: closed', position('shop_payout_name' in pg_temp.keys(app.data_issues_of('shop', '00000000-0000-4000-8000-0000000085a1'))) = 0);
update app.payout_bank set account_holder = 'Another Person' where party_id = '00000000-0000-4000-8000-0000000085a1';
select test.ok('a new value opens it again', position('shop_payout_name' in pg_temp.keys(app.data_issues_of('shop', '00000000-0000-4000-8000-0000000085a1'))) > 0);
insert into zil.print_shop_members (shop_id, email, role) values ('00000000-0000-4000-8000-0000000085a1', 'dc85-cust@example.test', 'owner');
select pg_temp.d('sup', 'staff_do', 'data_check_answer', '{"key":"shop_postal","subject_id":"00000000-0000-4000-8000-0000000085a1","answer":"correct","reason":"Ships from a BC warehouse"}');
select test.ok('marked correct by staff: the owner''s own pop-up drops it', not exists (select 1 from jsonb_array_elements(app.customer_data_checks('00000000-0000-4000-8000-0000000085c1')) e where e ->> 'code' = 'shop_postal'));
select pg_temp.d('sup', 'staff_do', 'data_check_answer', '{"key":"customer_name","subject_id":"00000000-0000-4000-8000-0000000085c1","answer":"later"}');
select test.eq('Remind me later closes a warning', pg_temp.keys(app.data_issues_of('customer', '00000000-0000-4000-8000-0000000085c1')), 'customer_phone');

-- the reminder
select pg_temp.d('sup', 'staff_do', 'data_check_remind', '{"id":"00000000-0000-4000-8000-0000000085b1","subject":"order"}');
select test.eq('the order''s customer gets one email naming the order', (select count(*)::int from zil.email_jobs where template = 'customer_data_check' and to_address = 'dc85-cust@example.test' and vars ->> 'number' = 'ZDC-85'), 1);
select test.throws('one reminder a day', $$select pg_temp.d('sup', 'staff_do', 'data_check_remind', '{"id":"00000000-0000-4000-8000-0000000085b1","subject":"order"}')$$, 'last day');
-- 0086: the limit is on the customer, whichever path staff use
select test.throws('the same customer by the customer path waits a day', $$select pg_temp.d('sup', 'staff_do', 'data_check_remind', '{"id":"00000000-0000-4000-8000-0000000085c1","subject":"customer"}')$$, 'last day');
select test.eq('so the customer got one email', (select count(*)::int from zil.email_jobs where template = 'customer_data_check' and to_address = 'dc85-cust@example.test'), 1);
select test.throws('a bad id is refused in plain words', $$select pg_temp.d('sup', 'staff_do', 'data_check_remind', '{"id":"not-an-id","subject":"order"}')$$, 'not found');
update app.data_check_reminder set sent_at = now() - interval '21 hours' where subject = 'order' and subject_id = '00000000-0000-4000-8000-0000000085b1';
select pg_temp.d('sup', 'staff_do', 'data_check_remind', '{"id":"00000000-0000-4000-8000-0000000085c1","subject":"customer"}');
select test.throws('and the order path waits a day after the customer one', $$select pg_temp.d('sup', 'staff_do', 'data_check_remind', '{"id":"00000000-0000-4000-8000-0000000085b1","subject":"order"}')$$, 'last day');
select test.ok('the customer reminder reopens Remind me later', position('customer_name' in pg_temp.keys(app.data_issues_of('customer', '00000000-0000-4000-8000-0000000085c1'))) > 0);
select test.eq('only the door reaches the checks', (select count(*)::int from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and (p.proname like 'dc\_%' or p.proname like 'data\_check%' or p.proname = 'data_issues_of') and p.proname <> 'data_checks' and has_function_privilege('service_role', p.oid, 'execute')), 0);
delete from app.payout_bank where party_id = '00000000-0000-4000-8000-0000000085a1';
