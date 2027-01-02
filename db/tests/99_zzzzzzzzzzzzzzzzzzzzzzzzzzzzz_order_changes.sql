-- 0234 (REQ-001): a change to a confirmed order, asked by one side and answered by the other. Ontario: 13% tax; shipping $25.00 under $500.00.
select test.suite('order changes');
select test.mk_staff('Oc Sales', 'sales'), test.mk_staff('Oc Support', 'support'), test.mk_staff('Oc Prod', 'production'), test.mk_staff('Oc Fin', 'finance');
update zil.print_shops set status = 'paused' where status = 'active';
insert into zil.print_shops (slug, name, email, status, capabilities, address, province, agreement_signed_at, capacity_per_day) values ('change99', 'Change Press', 'change99@example.test', 'active', '{dtg}', '{"line1":"1 Press St","city":"Hamilton","province":"ON","postal_code":"L8P 1A1"}', 'ON', now(), 5000);
insert into zil.print_shop_rates (shop_id, method, unit_cents, setup_cents) select id, 'dtg', 400, 0 from zil.print_shops where slug = 'change99';
insert into zil.blank_providers (code, name, order_email) values ('chg99', 'Change Blanks', 'chg99@example.test');
insert into zil.blank_skus (provider_id, product_id, style, color, size, cost_cents, stock) select (select id from zil.blank_providers where code = 'chg99'), id, 'PC61', 'White', s, 100, 9000 from zil.products, unnest(array['S', 'M', 'L']) s where sanmar_style = 'PC61';
create function pg_temp.ord(p_mail text, n integer) returns uuid language sql as $$
  select (app.order_create(jsonb_build_object('name', 'Cam Change', 'email', p_mail || '@example.test', 'speed_tier', 'standard', 'shipping_address', '{"line1":"9 Pay St","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', (select id from zil.products where sanmar_style = 'PC61'), 'color', 'White', 'sizes', jsonb_build_object('M', n), 'quantity', n, 'print_method', 'dtg', 'locations', '["front"]'::jsonb, 'specs', '{"print_size":"medium"}'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 1500 * n)))) ->> 'id')::uuid $$;
create function pg_temp.o(k uuid) returns zil.orders language sql as $$ select x from zil.orders x where id = k $$;
create function pg_temp.pay(k uuid) returns void language sql as $$ select app.stripe_event_apply(jsonb_build_object('id', 'evt_oc_' || (pg_temp.o(k)).number, 'type', 'checkout.session.completed', 'reference', k, 'amount_cents', (pg_temp.o(k)).total_cents)) $$;
create function pg_temp.cust(k uuid, p jsonb) returns jsonb language sql as $$ select app.order_change_customer((pg_temp.o(k)).token, p) $$;
create function pg_temp.st(k uuid, p jsonb, p_who text default 'Oc Sales') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', 'staff_do', 'order_change', jsonb_build_object('id', k) || p) $$;
create function pg_temp.li(k uuid, sizes jsonb, q integer, garment bigint, print bigint) returns jsonb language sql as $$ select jsonb_build_object('lines', jsonb_build_array(jsonb_build_object('item', (select id from zil.order_items where order_id = k), 'sizes', sizes, 'quantity', q, 'garment_unit_cents', garment, 'decoration_unit_cents', print, 'setup_cents', 0))) $$;
create function pg_temp.openid(k uuid) returns text language sql as $$ select id::text from zil.order_changes where order_id = k and status = 'open' $$;
create function pg_temp.mails(k uuid, p_like text) returns bigint language sql as $$ select count(*) from zil.email_jobs where template like p_like and vars ->> 'order_number' = (pg_temp.o(k)).number $$;
create temp table s as select pg_temp.ord('oc1', 20) a, pg_temp.ord('oc2', 20) b, pg_temp.ord('oc3', 20) c, pg_temp.ord('oc4', 20) d, pg_temp.ord('oc5', 20) e;

select test.throws('an order that is not paid is not changed here', format($$ select pg_temp.cust(%L, '{"do":"ask","needed_by":"2099-01-01"}') $$, a), 'not paid yet') from s;
select pg_temp.pay(a), pg_temp.pay(b), pg_temp.pay(c), pg_temp.pay(d) from s;
select test.eq('20 x $15.00 + $25.00 + 13% = $367.25', (select (pg_temp.o(a)).total_cents from s), 36725::bigint);

-- 1. more pieces, asked by the customer: 30 x $14.00 = $420.00, + $25.00, + 13% ($57.85) = $502.85, $135.60 more
select test.eq('the price is worked out and nothing is saved', (select pg_temp.cust(a, pg_temp.li(a, '{"M":10,"L":20}', 30, 800, 600) || '{"do":"price"}') ->> 'message' from s), 'The new total is $502.85, $135.60 more, tax and shipping included.');
select test.eq('nothing waits after a look at the price', (select count(*) from zil.order_changes, s where order_id = a), 0::bigint);
select test.throws('sizes have to add up', format($$ select pg_temp.cust(%L, pg_temp.li(%L, '{"M":10}', 30, 800, 600) || '{"do":"ask"}') $$, a, a), 'do not add up') from s;
select test.throws('a line of another order is refused', format($$ select pg_temp.cust(%L, pg_temp.li(%L, '{"M":30}', 30, 800, 600) || '{"do":"ask"}') $$, a, b), 'not on this order') from s;
select test.throws('no pieces is not a change', format($$ select pg_temp.cust(%L, pg_temp.li(%L, '{}', 0, 800, 600) || '{"do":"ask"}') $$, a, a), 'how many pieces') from s;
select test.throws('the same order again is no change', format($$ select pg_temp.cust(%L, pg_temp.li(%L, '{"M":20}', 20, 800, 700) || '{"do":"ask","address":{"line1":"9 Pay St","city":"Ottawa","province":"ON","postal_code":"k1a0b1"}}') $$, a, a), 'Nothing is different') from s;
select test.throws('a day in the past is refused', format($$ select pg_temp.cust(%L, '{"do":"ask","needed_by":"2020-01-01"}') $$, a), 'after today') from s;
select test.throws('a postal code of another province is refused', format($$ select pg_temp.cust(%L, '{"do":"ask","address":{"line1":"1 A St","city":"Calgary","province":"ON","postal_code":"T2P 1A1"}}') $$, a), 'do not match') from s;
select pg_temp.cust(a, pg_temp.li(a, '{"M":10,"L":20}', 30, 800, 600) || '{"do":"ask","note":"Six more came."}') from s;
select test.eq('the order itself did not move', (select (pg_temp.o(a)).total_cents from s), 36725::bigint);
select test.eq('Sales has one To do that opens the change', (select string_agg(role || ' ' || url, ',') from app.todo, s where source = 'order_change:' || pg_temp.openid(a)), (select 'sales /staff/orders/' || a || '#change' from s));
select test.throws('one change at a time', format($$ select pg_temp.cust(%L, '{"do":"ask","needed_by":"%s"}') $$, a, app.today() + 30), 'already waits') from s;
select test.throws('who asked cannot accept', format($$ select pg_temp.cust(%L, '{"do":"accept"}') $$, a), 'other side answers') from s;
select test.throws('Production does not answer', format($$ select pg_temp.st(%L, '{"do":"accept"}', 'Oc Prod') $$, a), 'Sales') from s;
select test.throws('Finance does not answer', format($$ select pg_temp.st(%L, '{"do":"accept"}', 'Oc Fin') $$, a), 'Sales') from s;
select test.throws('a decline needs words', format($$ select pg_temp.st(%L, '{"do":"decline"}') $$, a), 'Say why') from s;
select pg_temp.st(a, '{"do":"accept"}', 'Oc Support') from s;
select test.eq('the line, the total and what is owed', (select i.quantity || ' ' || i.line_total_cents || ' ' || o.total_cents || ' ' || o.tax_cents || ' ' || app.order_due(o) from zil.orders o join zil.order_items i on i.order_id = o.id, s where o.id = a), '30 42000 50285 5785 13560');
select test.eq('one email with what is left to pay', (select vars ->> 'left' from zil.email_jobs, s where template = 'customer_order_price_changed' and vars ->> 'order_number' = (pg_temp.o(a)).number), '$135.60');
select test.throws('a second press finds nothing', format($$ select pg_temp.st(%L, '{"do":"accept"}') $$, a), 'does not wait') from s;
select test.ok('the To do is closed', (select bool_and(done_at is not null) from app.todo t, zil.order_changes c, s where c.order_id = a and t.source = 'order_change:' || c.id));
select test.eq('the job has the new pieces and the press is told', (select j.quantity || ' ' || (select count(*) from zil.email_jobs m where m.template = 'shop_job_changed' and m.vars ->> 'job_id' = j.id::text and m.vars ->> 'sizes' = 'M x 10, L x 20') from zil.fulfilment_jobs j, s where j.order_id = a), '30 1');
select test.eq('one live purchase order, for 30 blanks', (select count(*) || ' ' || sum((select sum((l ->> 'qty')::int) from jsonb_array_elements(b.lines) l)) from zil.blank_purchase_orders b join zil.fulfilment_jobs j on j.id = b.job_id, s where j.order_id = a and b.status <> 'cancelled'), '1 30');

-- 2. fewer pieces, asked by us: 10 x $16.00 = $160.00, + $25.00, + 13% ($24.05) = $209.05. $158.20 comes back, as the one To do of Finance
select pg_temp.st(b, pg_temp.li(b, '{"M":10}', 10, 800, 800) || '{"do":"ask"}') from s;
select test.eq('the customer has it by email', (select pg_temp.mails(b, 'customer_order_change_asked') from s), 1::bigint);
select test.throws('we cannot accept our own', format($$ select pg_temp.st(%L, '{"do":"accept"}') $$, b), 'other side answers') from s;
select pg_temp.cust(b, jsonb_build_object('do', 'accept', 'change', pg_temp.openid(b))) from s;
select test.eq('less is a credit', (select (pg_temp.o(b)).total_cents || ' ' || app.order_credit(pg_temp.o(b)) || ' ' || (pg_temp.o(b)).paid_cents from s), '20905 15820 36725');
select test.eq('Finance gets one To do, no money moved', (select count(*) from app.todo, s where role = 'finance' and done_at is null and (object_id = b::text or url like '%' || b || '%') and title || coalesce(detail, '') like '%158.20%'), 1::bigint);

-- 3. above $500.00 shipping is free: 40 x $13.00 = $520.00, + 13% ($67.60) = $587.60. Another address and a day go with it
select test.eq('free shipping follows the list', (select pg_temp.cust(c, pg_temp.li(c, '{"M":40}', 40, 800, 500) || '{"do":"price"}') #>> '{price,total_cents}' from s), '58760');
select pg_temp.cust(c, jsonb_build_object('do', 'ask', 'needed_by', app.today() + 40, 'address', '{"line1":"5 New St","line2":"Unit 2","city":"Toronto","province":"ON","postal_code":"m5v2t6"}'::jsonb)) from s;
select test.eq('an address and a day cost nothing here', (select to_cents - from_cents from zil.order_changes, s where order_id = c), 0::bigint);
select pg_temp.st(c, '{"do":"accept"}') from s;
select test.eq('the order ships to the new address by the new day', (select (x).shipping_address ->> 'line1' || ', ' || ((x).shipping_address ->> 'postal_code') || ' ' || ((x).expected_to = app.today() + 40) from (select pg_temp.o(c) x from s) q), '5 New St, M5V 2T6 true');
select test.eq('one answer by email, none about the price', (select pg_temp.mails(c, 'customer_order_change_result') || ' ' || pg_temp.mails(c, 'customer_order_price_changed') from s), '1 0');

-- a discount goes down in step with a smaller order: $30.00 off $300.00; half the pieces keep $15.00 off. (150 - 15 + 25) x 1.13 = $180.80
update zil.orders set discount_cents = 3000, tax_cents = 3835, total_cents = 33335 where id = (select d from s);
update zil.orders set paid_cents = total_cents where id = (select d from s);
select test.eq('half the pieces, half the discount', (select pg_temp.cust(d, pg_temp.li(d, '{"M":10}', 10, 800, 700) || '{"do":"price"}') #>> '{price,total_cents}' from s), '18080');
select test.eq('more pieces keep the discount as it was: (600 - 30) x 1.13', (select pg_temp.cust(d, pg_temp.li(d, '{"M":40}', 40, 800, 700) || '{"do":"price"}') #>> '{price,total_cents}' from s), '64410');

-- 4. one reminder, then the end, both told
select pg_temp.st(d, pg_temp.li(d, '{"M":40}', 40, 800, 700) || '{"do":"ask"}') from s;
select app.order_changes_tick();
select test.eq('no reminder on the first day', (select pg_temp.mails(d, 'customer_order_change_reminder') from s), 0::bigint);
update zil.order_changes set created_at = now() - interval '25 hours' where order_id = (select d from s);
select app.order_changes_tick(), app.order_changes_tick();
select app.order_changes_tick();
select test.eq('one reminder', (select pg_temp.mails(d, 'customer_order_change_reminder') from s), 1::bigint);
update zil.order_changes set expires_at = now() - interval '1 minute' where order_id = (select d from s);
select test.throws('too late to accept', format($$ select pg_temp.cust(%L, '{"do":"accept"}') $$, d), 'nobody answered in time') from s;
select app.order_changes_tick(); select app.order_changes_tick();
select test.eq('it ended, the order stayed, the customer and Sales are told once', (select (select status from zil.order_changes where order_id = d) || ' ' || (pg_temp.o(d)).total_cents || ' ' || pg_temp.mails(d, 'customer_order_change_result') || ' ' || (select count(*) from app.alert where code = 'order_change' and staff_id = test.id('staff:Oc Sales') and url like '%' || d || '%' and title like '%ended%') from s), 'expired 33335 1 1');

-- 5. the price of an order that changed meanwhile is never used; taking back and declining leave the order alone
select pg_temp.cust(d, jsonb_build_object('do', 'ask', 'needed_by', app.today() + 50)) from s;
update zil.orders set tax_cents = tax_cents + 100, total_cents = total_cents + 100, paid_cents = paid_cents + 100 where id = (select d from s);
select test.throws('an older price is not accepted', format($$ select pg_temp.st(%L, '{"do":"accept"}') $$, d), 'order changed since') from s;
select pg_temp.cust(d, '{"do":"withdraw"}') from s;
select pg_temp.cust(d, jsonb_build_object('do', 'ask', 'needed_by', app.today() + 51)) from s;
select pg_temp.st(d, '{"do":"decline","reason":"The press is full that week."}') from s;
select test.eq('the last one is shown with its reason', (select pg_temp.cust(d, '{"do":"view"}') #>> '{last,reason}' from s), 'The press is full that week.');

-- 6. the point of no return
update zil.fulfilment_jobs set status = 'blanks_received' where order_id = (select d from s);
select test.throws('blanks are in: the pieces stay', format($$ select pg_temp.cust(%L, pg_temp.li(%L, '{"M":40}', 40, 800, 700) || '{"do":"ask"}') $$, d, d), 'sizes and pieces stay') from s;
select test.ok('the address can still change', (select pg_temp.cust(d, '{"do":"view"}') ->> 'stop' is null from s));
select pg_temp.cust(d, jsonb_build_object('do', 'ask', 'needed_by', app.today() + 52)) from s;
update zil.fulfilment_jobs set status = 'printing' where order_id = (select d from s);
select test.throws('at the press nothing changes', format($$ select pg_temp.st(%L, '{"do":"accept"}') $$, d), 'at the press') from s;
select app.order_changes_tick();
select test.eq('and the open change ends by itself', (select string_agg(status, ',') from zil.order_changes, s where order_id = d and reason like '%at the press%'), 'expired');

-- 7. who reaches it
select test.throws('a short link opens nothing', $$ select app.order_change_customer('abc', '{"do":"view"}') $$, 'could not be found');
select test.ok('visitors reach neither the table nor the staff functions', not has_table_privilege('anon', 'zil.order_changes', 'select') and not has_function_privilege('service_role', 'app.order_change_staff(jsonb,uuid)', 'execute') and not has_function_privilege('anon', 'app.order_change_customer(text,jsonb)', 'execute'));
update zil.print_shops set status = 'paused' where slug = 'change99';

-- there and back again: $30.00 off $300.00. 20 pieces, 10, 20, 40, 20: the same order has the same price every time
create temp table ud as select pg_temp.ord('ocud', 20) k;
update zil.orders set discount_cents = 3000, tax_cents = 3835, total_cents = 33335 where id = (select k from ud);
select pg_temp.pay(k) from ud;
create temp table went (n integer, t text);
do $$ declare n integer; v uuid := (select k from ud); begin
  foreach n in array array[10, 20, 40, 20, 5, 20] loop
    perform pg_temp.cust(v, pg_temp.li(v, jsonb_build_object('M', n), n, 800, 700) || '{"do":"ask"}');
    perform app.door(test.id('staff:Oc Sales'), 'aal2', 'staff_do', 'order_change', jsonb_build_object('id', v, 'do', 'accept'));
    insert into went select n, discount_cents || ' ' || total_cents from zil.orders where id = v;
  end loop;
end $$;
select test.eq('fewer pieces and back: the whole discount and the old total', (select string_agg(n || ': ' || t, ', ' order by ctid) from went), '10: 1500 18080, 20: 3000 33335, 40: 3000 64410, 20: 3000 33335, 5: 750 10453, 20: 3000 33335');
