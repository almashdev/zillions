-- Suppliers (REQ-112). The rules of steps and quotes are the kit's own test; here is what Zillions adds: the steps of a print shop, its
-- reminders and To dos, who works with prices, and the shop that gets new jobs first.
select test.suite('99 suppliers');
select test.mk_staff('adm98', 'admin') as adm, test.mk_staff('pro98', 'production') as pro, test.mk_staff('fin98', 'finance') as fin, test.mk_staff('sal98', 'sales') as sal, test.mk_staff('own98', 'support', true) as own \gset
insert into zil.customers (email, name) values ('joins98@example.test', 'Jo Joins') returning id as cust \gset
insert into zil.print_shops (slug, name, contact_name, email, status) values ('joins98', 'Joins Press', 'Jo Joins', 'joins98@example.test', 'applied') returning id as shop \gset
insert into zil.print_shop_members (shop_id, email, role) values (:'shop', 'joins98@example.test', 'owner') on conflict do nothing;
create function pg_temp.door(p_staff uuid, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(p_staff, 'aal2', p_call, p_name, p) $$;
create function pg_temp.at(p uuid) returns text language sql as $$ select concat_ws(' ', t ->> 'stage', t ->> 'actor', t ->> 'done') from app.step_track('shop', p) t $$;
create function pg_temp.mails(p uuid) returns bigint language sql as $$ select count(*) from zil.email_jobs where template = 'shop_step_reminder' and to_address = (select email from zil.print_shops where id = p) $$;
create function pg_temp.todos(p uuid) returns text language sql as $$ select string_agg(role || ': ' || title, '; ' order by title) from app.todo where source ~ '^shop_(step|active):' and object_id = p::text and done_at is null $$;
/** The first 14:00 in Toronto at least p days after the step began, whatever the time of day of this run. */
create function pg_temp.tick(p uuid, p_days int) returns integer language sql as $$
  select app.shop_steps_tick((t::date + p_days + (t::time > '14:00')::int + time '14:00') at time zone 'America/Toronto') from (select since at time zone 'America/Toronto' as t from app.step_pipeline where flow = 'shop' and subject_id = p) x $$;

-- ---------------------------------------------------------------- the steps
select app.shop_steps_tick() is not null;
select test.eq('an application waits for an Admin', pg_temp.at(:'shop'), 'application admin 0');
select test.eq('the applicant reads that we are on it, and nothing staff say to each other', (select concat_ws('|', x ->> 'owner_action', x ->> 'staff_action', x ->> 'call_script') from jsonb_array_elements(app.shop_steps(:'shop') -> 'stages') x limit 1), 'We are reading your application||');
select pg_temp.tick(:'shop', 30) is not null;
select test.eq('no reminder goes to a shop while it waits for us', pg_temp.mails(:'shop'), 0::bigint);
select pg_temp.door(:'adm', 'admin_do', 'print_shop_status', jsonb_build_object('id', :'shop', 'status', 'approved')) is not null;
select app.shop_steps_tick() is not null;
select test.eq('approved: the shop adds its profile', pg_temp.at(:'shop'), 'profile owner 1');
select test.eq('its home says what is missing and where', (select concat_ws('|', x ->> 'href', x -> 'blockers') from jsonb_array_elements(app.shop_home(:'cust') #> '{steps,stages}') x where x ->> 'code' = 'profile'),
  '/shop/profile|["The print methods you offer", "Your rate for each method", "The address where we send the blanks"]');

-- the reminders
select pg_temp.tick(:'shop', 1) is not null;
select test.eq('nothing on the first day', pg_temp.mails(:'shop'), 0::bigint);
select pg_temp.tick(:'shop', 2) is not null; select pg_temp.tick(:'shop', 2) is not null;
select test.eq('one email after 2 days, once', pg_temp.mails(:'shop'), 1::bigint);
select test.eq('it says what, why, how long and where', (select concat_ws('|', vars ->> 'action', left(vars ->> 'why', 22), vars ->> 'time', vars ->> 'href', vars ->> 'first_name') from zil.email_jobs where template = 'shop_step_reminder' and to_address = 'joins98@example.test'),
  'Add your methods, rates and delivery address|We match each job to a|10 minutes|/shop/profile|Jo');
select test.throws('a person cannot send another one on the same day', format('select pg_temp.door(%L, ''ops_do'', ''shop_step_nudge'', %L)', :'pro', jsonb_build_object('id', :'shop')), 'last day');
select pg_temp.tick(:'shop', 5) is not null;
select test.eq('no To do yet', pg_temp.todos(:'shop'), null);
select pg_temp.tick(:'shop', 10) is not null; select pg_temp.tick(:'shop', 20) is not null;
select test.eq('three emails in all', pg_temp.mails(:'shop'), 3::bigint);
select test.eq('after the last one Production calls', pg_temp.todos(:'shop'), 'production: Call Joins Press, still open: methods, rates and address');

-- it signs before its profile is in: the agreement does not switch it on, so an Admin is told once the rest is there
update zil.print_shops set agreement_signed_at = now() where id = :'shop';
select pg_temp.door(:'adm', 'admin_do', 'print_shop_save', jsonb_build_object('id', :'shop', 'capabilities', '["screen_print"]'::jsonb, 'address', '{"line1":"3 Test Ave","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb, 'capacity_per_day', 500, 'rates', '[{"method":"screen_print","unit_cents":900}]'::jsonb)) is not null;
select app.step_sweep() is not null;   -- as a reminder by hand to another shop does
select app.shop_steps_tick() is not null; select app.shop_steps_tick() is not null;
select test.eq('everything is in: an Admin activates it, asked once, and the call is off the list', pg_temp.at(:'shop') || ' / ' || pg_temp.todos(:'shop'), 'active admin 3 / admin: Activate Joins Press');
select test.throws('no reminder while it is our turn', format('select pg_temp.door(%L, ''ops_do'', ''shop_step_nudge'', %L)', :'pro', jsonb_build_object('id', :'shop')), 'waits for us');
select pg_temp.door(:'adm', 'admin_do', 'print_shop_status', jsonb_build_object('id', :'shop', 'status', 'active')) is not null;
select app.shop_steps_tick() is not null;
select test.eq('active: only the bank account is left, and the To do is closed', concat_ws('|', pg_temp.at(:'shop'), pg_temp.todos(:'shop')), 'bank owner 4');
select test.throws('Sales sends no reminder', format('select pg_temp.door(%L, ''ops_do'', ''shop_step_nudge'', %L)', :'sal', jsonb_build_object('id', :'shop')), 'production staff');
update app.step_pipeline set last_nudge_at = null, last_reminder_at = null where flow = 'shop' and subject_id = :'shop';
select pg_temp.door(:'pro', 'ops_do', 'shop_step_nudge', jsonb_build_object('id', :'shop')) is not null;
select test.eq('Production does', (select vars ->> 'href' from zil.email_jobs where template = 'shop_step_reminder' and to_address = 'joins98@example.test' order by created_at desc, id desc limit 1), '/shop/payouts');
update zil.print_shops set status = 'paused' where id = :'shop';
select app.shop_steps_tick() is not null;
select test.eq('a paused shop has no steps', app.shop_steps(:'shop'), null::jsonb);
select test.eq('and staff see none', pg_temp.door(:'pro', 'staff_read', 'print_shop', jsonb_build_object('id', :'shop')) -> 'steps', 'null'::jsonb);
update zil.print_shops set status = 'active' where id = :'shop';

select test.eq('the shop has it as a notice in its account and on its phone', (select count(*) > 0 from zil.customer_notice where customer_id = :'cust' and template = 'shop_step_reminder'), true);

-- ---------------------------------------------------------------- the first choice
insert into zil.print_shops (slug, name, email, status, is_test, agreement_signed_at, capabilities, address, province) values ('test98', 'Test Press', 'test98@example.test', 'approved', true, now(), '{screen_print}', '{"line1":"1 Test St"}', 'ON') returning id as tshop \gset
insert into zil.print_shop_rates (shop_id, method, unit_cents) values (:'tshop', 'screen_print', 100);
select app.shop_steps_tick() is not null;
select test.eq('a test shop makes no To do', concat_ws(' ', split_part(pg_temp.at(:'tshop'), ' ', 1), pg_temp.todos(:'tshop')), 'active');
update zil.print_shops set status = 'active' where id = :'tshop';
select test.throws('and is never the first choice', format('select pg_temp.door(%L, ''admin_do'', ''print_shop_first'', %L)', :'adm', jsonb_build_object('id', :'tshop', 'on', true)), 'test shop');
update zil.print_shops set status = 'ended' where id = :'tshop';
insert into zil.print_shops (slug, name, contact_name, email, status, capabilities, address, province, capacity_per_day) values ('cheap98', 'Cheap Press', 'Cy Cheap', 'cheap98@example.test', 'active', '{screen_print}', '{"line1":"1 Low St"}', 'ON', 500) returning id as cheap \gset
insert into zil.print_shop_rates (shop_id, method, unit_cents) values (:'cheap', 'screen_print', 1);
insert into zil.orders (number, token, tenant_id, customer_id, customer_name, province, shipping_address, subtotal_cents, tax_cents, shipping_cents, total_cents)
  select 'Z-98001', repeat('t', 40), (select id from zil.tenants order by created_at limit 1), :'cust', 'Jo Joins', 'ON', '{}', 1000, 0, 0, 1000 returning id as oid \gset
insert into zil.order_items (order_id, product_id, product_name, color, sizes, quantity, print_method, locations, garment_unit_cents, decoration_unit_cents, unit_cents, line_total_cents)
  select :'oid', (select id from zil.products order by name limit 1), 'Tee', 'Black', '{"M": 10}', 10, 'screen_print', '{front}', 50, 50, 100, 1000 returning id as item \gset
select test.eq('without a first choice the lowest rate wins', app.shop_pick(:'item'), :'cheap'::uuid);
select test.throws('only an Admin chooses', format('select pg_temp.door(%L, ''admin_do'', ''print_shop_first'', %L)', :'pro', jsonb_build_object('id', :'shop', 'on', true)), 'administrators');
select pg_temp.door(:'adm', 'admin_do', 'print_shop_first', jsonb_build_object('id', :'shop', 'on', true)) is not null;
select test.eq('the first choice wins over a lower rate', app.shop_pick(:'item'), :'shop'::uuid);
select test.eq('a shop picked by hand stays', app.shop_pick(:'item', :'cheap'), :'cheap'::uuid);
select test.eq('"another shop" is another shop', app.shop_pick(:'item', null, :'shop'), :'cheap'::uuid);
update zil.print_shops set capacity_per_day = 1 where id = :'shop'; update zil.settings set value = value || '{"backlog_days_max": 1}' where key = 'fulfilment';
select test.eq('with no room for the job, the lowest rate gets it', app.shop_pick(:'item'), :'cheap'::uuid);
update zil.print_shops set capacity_per_day = 500, status = 'paused' where id = :'shop';
select test.eq('and while it is paused', app.shop_pick(:'item'), :'cheap'::uuid);
select test.throws('a paused shop cannot become it', format('select pg_temp.door(%L, ''admin_do'', ''print_shop_first'', %L)', :'adm', jsonb_build_object('id', :'shop', 'on', true)), 'Only an active shop');
select pg_temp.door(:'own', 'admin_do', 'print_shop_first', jsonb_build_object('id', :'cheap', 'on', true)) is not null;
select test.eq('there is one first choice', (select string_agg(name, ',') from zil.print_shops where first_choice), 'Cheap Press');
select pg_temp.door(:'adm', 'admin_do', 'print_shop_first', jsonb_build_object('id', :'cheap', 'on', false)) is not null;
select test.eq('or none', (select count(*) from zil.print_shops where first_choice), 0::bigint);

-- ---------------------------------------------------------------- supplier prices
select test.throws('Sales does not work with supplier prices', format('select pg_temp.door(%L, ''staff_read'', ''sourcing'')', :'sal'), '');
insert into zil.blank_providers (code, name, order_email) values ('bc98', 'Blank Co 98', 'orders98@example.test');
select test.ok('our providers and shops are in the list of suppliers', (select count(*) = 2 from jsonb_array_elements(pg_temp.door(:'fin', 'staff_read', 'sourcing') -> 'suppliers') x where x ->> 'name' in ('Blank Co 98', 'Cheap Press') and x ->> 'kind' in ('blanks', 'printer')));
select pg_temp.door(:'pro', 'staff_do', 'sourcing_item_save', '{"title": "Black hoodies 98", "quantity": 100, "requested": true, "work": false}') is not null;
select x ->> 'id' as qi from jsonb_array_elements(pg_temp.door(:'pro', 'staff_read', 'sourcing') -> 'items') x where x ->> 'title' = 'Black hoodies 98' \gset
select pg_temp.door(:'own', 'staff_do', 'sourcing_quote_save', jsonb_build_object('item_id', :'qi', 'kind', 'blanks', 'ref', (select id from zil.blank_providers where name = 'Blank Co 98'), 'unit_price', '11.50', 'currency', 'CAD', 'price_terms', 'ddp', 'asked', '[]'::jsonb)) is not null;
select test.eq('a quote is there, not yet confirmed', (select concat_ws('|', q ->> 'supplier', q ->> 'unit_price', q ->> 'verified') from jsonb_array_elements(pg_temp.door(:'pro', 'staff_read', 'sourcing') -> 'items') x, jsonb_array_elements(x -> 'quotes') q where x ->> 'id' = :'qi'), 'Blank Co 98|11.5|false');
select test.ok('the activity list has it', exists (select 1 from app.activity where url = '/staff/supplier-prices' and actor = :'own'));
set role service_role;
select test.throws('the server role goes through the door only', 'select app.sourcing_door(''sourcing'', ''{}'', null, ''admin'')', 'permission denied');
select test.throws('and reads no table of it', 'select 1 from app.sourcing_quote', 'permission denied');
select test.ok('the tick may run the steps', app.shop_steps_tick() is not null);
reset role;
set role anon;
select test.throws('a browser calls none of it', 'select app.shop_steps_tick()', 'permission denied');
reset role;
