-- 0070: SanMar Canada sync (REQ-029): pricing rule, manual products untouched, price-move hold, last good data kept.
select test.suite('sanmar sync');
insert into app.staff (id, email, name, role, owner, active) values ('00000000-0000-4000-8000-0000000000c7', 'sm-admin@example.test', 'Ada Admin', 'admin', false, true);
select test.ok('the provider exists', app.sanmar_provider() is not null);
select test.eq('a first run is due', (app.sanmar_begin() ->> 'due')::boolean, true);
select test.eq('and not again within the hour', (app.sanmar_begin() ->> 'due')::boolean, false);
insert into zil.products (slug, sanmar_style, name, product_type, brand, variants, base_price) values ('hand-priced-tee', 'HAND1', 'Hand priced tee', 't-shirt', 'X', '[{"color":"Black","color_hex":"#000000","sizes":["M"],"images":[]}]', 9.99);
select app.sanmar_skus('[{"style":"AAA1","color":"Black","size":"M","cost_cents":500,"stock":12,"provider_sku":"1-1"},{"style":"AAA1","color":"Black","size":"L","cost_cents":500,"stock":0,"provider_sku":"1-2"},{"style":"HAND1","color":"Black","size":"M","cost_cents":400,"stock":5,"provider_sku":"2-1"},{"style":"","color":"Black","size":"M","cost_cents":1,"stock":1}]');
select test.eq('stock and cost rows saved, the bad row skipped', (select count(*)::int from zil.blank_skus where provider_id = app.sanmar_provider()), 3);
select test.eq('cost is kept as sent', (select cost_cents::int from zil.blank_skus where style = 'AAA1' and size = 'M'), 500);
select app.sanmar_products('[{"style":"AAA1","name":"Test Tee","description":"A tee","brand":"ATC","product_type":"t-shirt","cost_cents":501,"variants":[{"color":"Black","color_hex":"#444444","sizes":["M","L"],"images":[]}]},
  {"style":"HAND1","name":"Changed","description":"","brand":"X","product_type":"t-shirt","cost_cents":100,"variants":[{"color":"Black","color_hex":"#000000","sizes":["M"],"images":[]}]},
  {"style":"BAD","name":"Bad type","description":"","brand":"X","product_type":"spaceship","cost_cents":100,"variants":[{"color":"a","color_hex":"#000000","sizes":["M"],"images":[]}]}]');
select test.eq('price is cost plus 60 percent, rounded up to 5 cents', (select base_price from zil.products where sanmar_style = 'AAA1'), 8.05);
select test.eq('a feed product is marked as feed-priced', (select price_source from zil.products where sanmar_style = 'AAA1'), 'sanmar');
select test.eq('a hand-priced product keeps its price and name', (select base_price::text || ' ' || name from zil.products where sanmar_style = 'HAND1'), '9.99 Hand priced tee');
select test.eq('an unknown product type is skipped', (select count(*)::int from zil.products where sanmar_style = 'BAD'), 0);
select app.sanmar_products('[{"style":"AAA1","name":"Test Tee","description":"A tee","brand":"ATC","product_type":"t-shirt","cost_cents":2000,"variants":[{"color":"Black","color_hex":"#444444","sizes":["M"],"images":[]}]}]');
select test.eq('a price move over the limit is held', (select base_price from zil.products where sanmar_style = 'AAA1'), 8.05);
select app.sanmar_products('[{"style":"AAA1","name":"Test Tee","description":"A tee","brand":"ATC","product_type":"t-shirt","cost_cents":600,"variants":[{"color":"Black","color_hex":"#444444","sizes":["M"],"images":[]}]}]');
select test.eq('a small move goes through', (select base_price from zil.products where sanmar_style = 'AAA1'), 9.60);
select test.eq('a failed run keeps the data and alerts Admin', (app.sanmar_finish('{"ok": false, "error": "SanMar answered 500"}') ->> 'ok'), 'false');
select test.eq('the product is still on', (select is_active from zil.products where sanmar_style = 'AAA1'), true);
select test.eq('Admin has one alert', (select count(*)::int from app.alert where code = 'sanmar_failed' and staff_id = '00000000-0000-4000-8000-0000000000c7'), 1);
select app.sanmar_finish('{"ok": false, "error": "again"}');
select test.eq('and not a second one the same day', (select count(*)::int from app.alert where code = 'sanmar_failed' and staff_id = '00000000-0000-4000-8000-0000000000c7'), 1);
select test.eq('a feed with too few styles is refused and nothing turns off', (app.sanmar_finish('{"ok": true, "styles": ["AAA1"]}') ->> 'ok'), 'false');
select test.eq('stock rows are still on', (select count(*)::int from zil.blank_skus where active and provider_id = app.sanmar_provider()), 3);
update zil.settings set value = jsonb_set(value, '{min_styles}', '1') where key = 'sanmar';
select test.eq('a good run turns off what the feed dropped', (app.sanmar_finish('{"ok": true, "styles": ["AAA1"]}') ->> 'skus_off'), '1');
select test.eq('the hand-priced product stays on', (select is_active from zil.products where sanmar_style = 'HAND1'), true);
select test.eq('the good run is recorded', (select (value -> 'last_result' ->> 'ok') from zil.settings where key = 'sanmar'), 'true');

-- purchase orders by API
insert into zil.customers (email, name) values ('sm-cust@example.test', 'Cam Customer') on conflict (email) do nothing;
insert into zil.orders (number, token, tenant_id, customer_id, customer_name, shipping_address, province, subtotal_cents, shipping_cents, tax_cents, total_cents)
  select 'ZSM-1', repeat('a', 32), (select id from zil.tenants where is_zillions), (select id from zil.customers where email = 'sm-cust@example.test'), 'Cam Customer', '{}', 'ON', 1000, 0, 0, 1000;
insert into zil.order_items (order_id, product_name, color, quantity, print_method, locations, garment_unit_cents, decoration_unit_cents, unit_cents, line_total_cents)
  select id, 'Test Tee', 'Black', 12, 'screen_print', '{front}', 500, 300, 800, 9600 from zil.orders where number = 'ZSM-1';
insert into zil.fulfilment_jobs (number, order_id, order_item_id, quantity, status)
  select 'ZJ-SM1', o.id, i.id, 12, 'blanks_ordered' from zil.orders o join zil.order_items i on i.order_id = o.id where o.number = 'ZSM-1';
insert into zil.blank_purchase_orders (number, job_id, provider_id, ship_to, lines, total_cents, status, sent_at)
  select 'PO-SM1', id, app.sanmar_provider(), '{"name":"Press Co","line1":"1 Test St","city":"Toronto","province":"ON","postal_code":"M5V 2T6"}',
    '[{"style":"AAA1","color":"Black","size":"M","qty":12,"cost_cents":500,"provider_sku":"1-1"}]', 6000, 'sent', now() from zil.fulfilment_jobs where number = 'ZJ-SM1';
select test.eq('API orders are off by default', (select app.sanmar_po_next() is null), true);
select test.eq('and the provider email still goes', (select app.sanmar_po_api(app.sanmar_provider())), false);
update zil.settings set value = value || '{"po_mode": "check"}' where key = 'sanmar';
select test.eq('with no order contact set nothing is handed over', (select app.sanmar_po_next() is null), true);
update zil.settings set value = jsonb_set(value, '{po_contact}', '{"name": "Orders Desk", "phone": "4165550111", "email": "orders@example.test"}') where key = 'sanmar';
select test.eq('check mode is on for the provider', (select app.sanmar_po_api(app.sanmar_provider())), true);
select test.eq('the sent order is handed over with its part numbers', (select (app.sanmar_po_next() -> 'lines' -> 0 ->> 'part_id')), '1-1');
select test.eq('and is not handed over again within 15 minutes', (select app.sanmar_po_next() is null), true);
select app.sanmar_po_result((select id from zil.blank_purchase_orders where number = 'PO-SM1'), '{"ok": true, "mode": "check"}');
select test.eq('a pass in check mode orders nothing', (select status from zil.blank_purchase_orders where number = 'PO-SM1'), 'sent');
select test.ok('but is recorded', (select api_checked_at is not null from zil.blank_purchase_orders where number = 'PO-SM1'));
select test.eq('and the job logs it', (select count(*)::int from zil.fulfilment_events where kind = 'po_checked'), 1);
select app.sanmar_po_result((select id from zil.blank_purchase_orders where number = 'PO-SM1'), '{"ok": false, "mode": "check", "message": "210 Data Violation"}');
select test.eq('a refusal makes the order a problem with SanMar''s words', (select status || ' ' || problem_note from zil.blank_purchase_orders where number = 'PO-SM1'), 'problem 210 Data Violation');
select test.eq('and the job is flagged', (select issue from zil.fulfilment_jobs where number = 'ZJ-SM1'), 'provider_problem');
update zil.blank_purchase_orders set status = 'sent', problem_note = null, api_tried_at = null where number = 'PO-SM1';
update zil.settings set value = value || '{"po_mode": "live"}' where key = 'sanmar';
select app.sanmar_po_next();
select test.eq('a network failure is not final', (app.sanmar_po_result((select id from zil.blank_purchase_orders where number = 'PO-SM1'), '{"ok": false, "retry": true, "message": "socket"}') ->> 'retry'), 'true');
select test.eq('so the order stays sent', (select status from zil.blank_purchase_orders where number = 'PO-SM1'), 'sent');
select app.sanmar_po_result((select id from zil.blank_purchase_orders where number = 'PO-SM1'), '{"ok": true, "mode": "live", "transaction_id": "88123"}');
select test.eq('live: the order is confirmed with SanMar''s number', (select status || ' ' || provider_ref from zil.blank_purchase_orders where number = 'PO-SM1'), 'confirmed 88123');

-- photos: a page gets our own address, and only a stored address of a listed host comes back from it
insert into zil.products (slug, sanmar_style, name, product_type, brand, variants, base_price) values ('photo-tee', 'PHOTO1', 'Photo tee', 't-shirt', 'X',
  '[{"color":"Black","color_hex":"#000000","sizes":["M"],"images":["https://media.sanmarcanada.com/a/b.jpg","https://example.test/x.jpg","/brand/own.png","//example.test/y.png"]}]', 9.99);
select test.eq('a page never gets another site''s address', (app.product_get('photo-tee') #> '{product,variants,0,images}')::text, '["/media/photo-tee/' || md5('https://media.sanmarcanada.com/a/b.jpg') || '", "/brand/own.png"]');
select test.eq('the own address leads back to the stored one', app.product_photo('photo-tee', md5('https://media.sanmarcanada.com/a/b.jpg')), 'https://media.sanmarcanada.com/a/b.jpg');
select test.ok('a stored address of another host is not fetched', app.product_photo('photo-tee', md5('https://example.test/x.jpg')) is null);
select test.ok('nor one stored for another product', app.product_photo('hand-priced-tee', md5('https://media.sanmarcanada.com/a/b.jpg')) is null);
select test.ok('a product without photos keeps its colours', app.product_get('hand-priced-tee') #>> '{product,variants,0,color}' = 'Black');
delete from zil.products where slug = 'photo-tee';
select test.eq('the home page gets one product of each kind', (select count(*) = count(distinct x ->> 'type') from jsonb_array_elements(app.home_products()) x), true);
select test.ok('a hand-kept product comes before one from the feed, with at most seven colours', (select x ->> 'slug' from jsonb_array_elements(app.home_products()) x where x ->> 'type' = 't-shirt') = 'gildan-heavy-cotton-t-shirt-g500'
  and not exists (select 1 from jsonb_array_elements(app.home_products()) x where jsonb_array_length(x -> 'colours') > 7));
