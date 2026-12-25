select test.suite('99 glance');
-- 0123 (almash REQ-120): the phone that shows a person's widget and card belongs to the signed-in person; the facts are numbers, days and
-- states; a change is looked at on the next minute; a person whose access ended is shown nothing.
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'America/Toronto')::date $$;
create function pg_temp.due() returns integer language sql as $$ select jsonb_array_length(app.glance_due(10)) $$;
insert into zil.customers (id, email, name) values (test.id('gl:c'), 'glance@example.test', 'Gia Glance'), (test.id('gl:s'), 'glshop@example.test', 'Sol Shop');
insert into zil.orders (id, number, token, tenant_id, customer_id, customer_name, shipping_address, province, subtotal_cents, shipping_cents, tax_cents, total_cents, status, expected_to)
  select test.id('gl:' || n), 'Z-99' || n, md5('gl' || n), t.id, test.id('gl:c'), 'Gia Glance', '{"line1":"12 Example Street","city":"Ajax","postal_code":"L1S 1A1","province":"ON"}', 'ON', 6000, 0, 780, 6780, s, d
    from zil.tenants t, (values (1, 'in_production', pg_temp.today() + 5), (2, 'shipped', pg_temp.today()), (3, 'delivered', pg_temp.today() - 3), (4, 'paid', null)) v(n, s, d) where t.is_zillions;
insert into zil.order_items (id, order_id, product_name, color, sizes, quantity, print_method, locations, specs, garment_unit_cents, decoration_unit_cents, setup_cents, unit_cents, line_total_cents)
  values (test.id('gl:i'), test.id('gl:1'), 'T-shirt', 'Black', '{"M":4}', 4, 'dtf', '{front}', '{}', 800, 700, 0, 1500, 6000);
update zil.order_items set product_id = (select id from zil.products where product_type = 't-shirt' and is_active limit 1), specs = '{"color_hex":"#0A0A0A"}' where id = test.id('gl:i');
insert into zil.print_shops (id, slug, name, status, email, address, capabilities, service_provinces, capacity_per_day) values (test.id('gl:shop'), 'glance-press', 'Glance Press', 'active', 'glshop@example.test', '{}', '{dtf}', '{ON}', 50);
insert into zil.print_shop_members (shop_id, email, role) values (test.id('gl:shop'), 'glshop@example.test', 'owner');
insert into zil.fulfilment_jobs (id, number, order_id, order_item_id, shop_id, quantity, status, ship_due) values (test.id('gl:j'), 'J-9901', test.id('gl:1'), test.id('gl:i'), test.id('gl:shop'), 4, 'printing', pg_temp.today() - 1);
select test.mk_staff('Gil Glance', 'production') as gil \gset

create temp table o as select app.glance_open(jsonb_build_object('customer_id', test.id('gl:c'), 'token', repeat('g', 40), 'platform', 'ios', 'app', '1.1.0', 'start', repeat('ab', 32))) v;
select test.eq('a customer sees their open orders, the one on its way first', (select string_agg(x ->> 'number', ',') from o, jsonb_array_elements(v -> 'facts' -> 'orders') x), 'Z-992,Z-991,Z-994');
select test.ok('no address, name, email or amount is in the facts', (select (v -> 'facts')::text !~* 'example|ajax|street|gia|cents|6780' from o));
select test.eq('the garment is there by kind and colour, for our own drawing; an order with no product of ours has none',
  (select string_agg(coalesce(x ->> 'pic', 'none'), ',') from o, jsonb_array_elements(v -> 'facts' -> 'orders') x), 'none,t-shirt.0a0a0a,none');
select test.eq('the phone is kept as the customer''s', (select who from app.glance_phone where token = repeat('g', 40)), 'customer:' || test.id('gl:c'));
select test.throws('nobody signed in gets nothing', $$select app.glance_open('{"who": "customer:x", "token": "aaaaaaaaaaaaaaaaaaaaaaaaaaaaaa"}')$$, 'Sign in');
select test.eq('the tick is handed the phone', pg_temp.due(), 1);
select test.eq('and not again at once', pg_temp.due(), 0);
update zil.orders set status = 'delivered' where id = test.id('gl:2');
select test.eq('the order arrives: the phone is looked at on the next minute', pg_temp.due(), 1);
select test.ok('and it is not on the list any more', app.glance_facts('customer:' || test.id('gl:c')) -> 'orders' -> 0 ->> 'number' = 'Z-991');
select test.eq('another person cannot speak for this phone', app.glance_card_put(jsonb_build_object('who', 'customer:' || test.id('gl:s'), 'token', repeat('g', 40), 'over', 'done')) ->> 'ok', 'false');

create temp table s as select app.glance_open(jsonb_build_object('customer_id', test.id('gl:s'), 'token', repeat('g', 40), 'platform', 'ios', 'app', '1.1.0', 'start', repeat('ab', 32))) v;
select test.eq('a print shop member who signs in on the same phone sees the shop''s jobs, and how many are late', (select concat_ws(':', v -> 'facts' ->> 'kind', v -> 'facts' -> 'jobs' -> 0 ->> 'number', v -> 'facts' ->> 'late') from s), 'shop:J-9901:1');
select test.eq('and the phone is theirs', (select who from app.glance_phone where token = repeat('g', 40)), 'customer:' || test.id('gl:s'));
select pg_temp.due();
update zil.fulfilment_jobs set status = 'printed' where id = test.id('gl:j');
select test.eq('a job that moves is looked at on the next minute', pg_temp.due(), 1);

insert into zil.fulfilment_jobs (number, order_id, order_item_id, shop_id, quantity, status, reprint_of, ship_due)
  select 'J-998' || i, test.id('gl:1'), test.id('gl:i'), test.id('gl:shop'), 4, 'printed', test.id('gl:j'), pg_temp.today() - case when i = 7 then 0 else i end from generate_series(1, 7) i;
select test.ok('a job for today is in the list however many are late', app.glance_facts('customer:' || test.id('gl:s')) -> 'jobs' @> '[{"number": "J-9987"}]');

insert into zil.customer_sessions (token_hash, customer_id, expires_at) values (md5('gl-a') || md5('gl-b'), test.id('gl:s'), now() + interval '1 day');
select app.glance_open(jsonb_build_object('customer_id', test.id('gl:s'), 'session', md5('gl-a') || md5('gl-b'), 'token', repeat('w', 40), 'platform', 'ios', 'app', '1.1.0', 'start', repeat('ab', 32)));
select test.eq('a signed-in phone is looked at', (select count(*) from jsonb_array_elements(app.glance_due(10)) x where x ->> 'token' = repeat('w', 40)), 1::bigint);
select app.glance_card_put(jsonb_build_object('who', 'customer:' || test.id('gl:s'), 'token', repeat('w', 40), 'key', 'ship:job-1', 'activity', 'A1', 'live', repeat('ab', 32)));
select app.session_end(md5('gl-a') || md5('gl-b'));
create temp table w as select x from jsonb_array_elements(app.glance_due(10)) x where x ->> 'token' = repeat('w', 40);
select test.eq('its sign-in ended elsewhere: the phone is nobody''s and is looked at at once, so its card goes', (select app.glance_facts(x ->> 'who') from w), '{"kind": "none"}'::jsonb);
select app.glance_result(jsonb_build_array(jsonb_build_object('token', repeat('w', 40), 'event', 'end', 'key', 'ship:job-1', 'outcome', 'sent')));
select test.ok('and no later card is started on it', (select who like 'none:%' and key is null from app.glance_phone where token = repeat('w', 40)));

create temp table t as select app.glance_open(jsonb_build_object('staff_id', :'gil', 'token', repeat('s', 40), 'platform', 'ios', 'app', '1.1.0', 'start', repeat('ab', 32))) v;
select test.ok('staff see the queues of their own function', (select v -> 'facts' ->> 'kind' = 'staff' and (v -> 'facts' -> 'queues')::text !~ 'Leads|Refunds|Payouts' from t));
select test.eq('and the role they have now', (select v -> 'facts' ->> 'role' from t), 'production');
select test.ok('and a staff phone is never given a card', (select start_token is null from app.glance_phone where token = repeat('s', 40)));
update app.staff set suspended_at = now() where id = :'gil';
select test.eq('a paused staff member''s phone shows nothing', app.glance_facts('staff:' || :'gil'), '{"kind": "none"}'::jsonb);
update zil.customers set deleted_at = now() where id = test.id('gl:c');
select test.eq('nor that of a customer who closed the account', app.glance_facts('customer:' || test.id('gl:c')), '{"kind": "none"}'::jsonb);

select app.glance_phone_drop(null, repeat('g', 40));
select test.eq('a phone nobody is signed in on is forgotten', (select count(*) from app.glance_phone where token = repeat('g', 40)), 0::bigint);
select app.glance_open(jsonb_build_object('customer_id', test.id('gl:s'), 'token', lpad(i::text, 40, 'x'), 'platform', 'ios', 'app', '1.1.0')) from generate_series(1, 14) i;
select test.eq('a person keeps ten phones at most', (select count(*) from app.glance_phone where who = 'customer:' || test.id('gl:s')), 10::bigint);
select test.ok('the server role cannot read phone tokens directly', not has_table_privilege('service_role', 'app.glance_phone', 'select'));
