select test.suite('15 white-label stores');
do $$
declare
  pid uuid := (select id from zil.products where sanmar_style = 'DT6000');
  adm uuid := test.mk_staff('Ada Label', 'admin'); sal uuid := test.mk_staff('Sid Label', 'sales');
  shop uuid; cust uuid; st jsonb; tid uuid; o jsonb; j zil.fulfilment_jobs; prov uuid; v_items jsonb; map jsonb;
begin
  insert into zil.print_shops (slug, name, email, status, capabilities, address, province, agreement_signed_at)
  values ('lake-print', 'Lake Print', 'lake@example.test', 'active', array['screen_print'], '{"line1":"5 Shore Rd","city":"Barrie","province":"ON","postal_code":"L4M 1A1"}', 'ON', now()) returning id into shop;
  insert into zil.print_shop_rates (shop_id, method, unit_cents) values (shop, 'screen_print', 250);
  insert into zil.print_shop_members (shop_id, email, role) values (shop, 'lake@example.test', 'owner'), (shop, 'helper@example.test', 'staff');
  insert into zil.customers (email, name) values ('lake@example.test', 'Lee Lake') returning id into cust;
  insert into zil.customers (email, name) values ('helper@example.test', 'Hal Helper');

  -- the owner opens the store; a shop staff member cannot
  perform test.throws('shop staff cannot open the store', format('select app.shop_store_save(%L, %L)', (select id from zil.customers where email = 'helper@example.test'), '{"slug":"lakeprint"}'), 'Only the shop owner');
  perform test.throws('a reserved address is refused', format('select app.shop_store_save(%L, %L)', cust, '{"slug":"admin"}'), 'taken');
  perform test.throws('a markup below the Zillions price is refused', format('select app.shop_store_save(%L, %L)', cust, '{"slug":"lakeprint","markup_pct":-5}'), 'cannot be below');
  perform test.throws('a markup above the limit is refused', format('select app.shop_store_save(%L, %L)', cust, '{"slug":"lakeprint","markup_pct":900}'), 'at most 200 percent');
  perform test.throws('a colour must be a hex code', format('select app.shop_store_save(%L, %L)', cust, '{"slug":"lakeprint","primary":"red"}'), 'six-digit');
  perform test.throws('a logo must be a file this site stored', format('select app.shop_store_save(%L, %L)', cust, '{"slug":"lakeprint","logo_url":"https://evil.example.test/x.png"}'), 'PNG or JPEG');
  st := app.shop_store_save(cust, '{"slug":"lakeprint","name":"Lake Print Co","primary":"#0055aa","secondary":"#111111","markup_pct":30,"custom_domain":"shop.lakeprint.example.test"}');
  tid := (st ->> 'id')::uuid;
  perform test.eq('the store belongs to the shop', (select print_shop_id from zil.tenants where id = tid), shop);
  perform test.eq('the platform fee comes from the setting', (select platform_fee_pct from zil.tenants where id = tid), 10.00::numeric);
  perform test.eq('a new custom domain waits for its DNS check', st ->> 'domain_status', 'pending');
  perform test.ok('it gets a verification token', length(st ->> 'domain_token') = 32);
  perform test.throws('a domain naming Zillions is refused', format('select app.shop_store_save(%L, %L)', cust, '{"custom_domain":"zillions-shop.example.test"}'), 'like shop.example.com');

  -- the host map: the subdomain at once, the custom domain only once verified (Caddy asks the same map for a certificate)
  map := app.tenant_map();
  perform test.ok('the subdomain store is in the map', exists (select 1 from jsonb_array_elements(map) x where x ->> 'slug' = 'lakeprint' and (x ->> 'markup_pct')::numeric = 30));
  perform test.ok('an unverified domain is not served', exists (select 1 from jsonb_array_elements(map) x where x ->> 'slug' = 'lakeprint' and x ->> 'custom_domain' is null));
  perform test.eq('the domain is due for a check', (select count(*) from jsonb_array_elements(app.store_domains_due()) x where x ->> 'domain' = 'shop.lakeprint.example.test'), 1::bigint);
  perform app.store_domain_result(tid, true);
  perform test.ok('a verified domain waits for its paid plan (0038)', not exists (select 1 from jsonb_array_elements(app.tenant_map()) x where x ->> 'custom_domain' = 'shop.lakeprint.example.test'));
  perform app.store_domain_event(jsonb_build_object('sub_id', 'sub_lake_1', 'tenant_id', tid, 'status', 'active', 'period_end', now() + interval '30 days'));
  perform test.ok('a verified and paid domain is served', exists (select 1 from jsonb_array_elements(app.tenant_map()) x where x ->> 'custom_domain' = 'shop.lakeprint.example.test'));
  perform test.eq('the shop is told the domain is live', (select count(*) from zil.email_jobs where template = 'shop_store_domain_live'), 1::bigint);

  -- an order in the store goes to the store's own shop; Zillions keeps the platform fee and the blanks
  prov := (app.provider_save('{"code":"wl-blanks","name":"WL Blanks","order_email":"wl@example.test"}', adm) ->> 'id')::uuid;
  perform app.skus_import(prov, jsonb_build_array(jsonb_build_object('style', 'DT6000', 'color', 'Black', 'size', 'M', 'cost_cents', '400', 'stock', '100')));
  -- a cheaper shop exists, but the store's order still goes to its own shop
  insert into zil.print_shops (slug, name, email, status, capabilities, address, province, agreement_signed_at)
  values ('cheap-ink', 'Cheap Ink', 'cheap@example.test', 'active', array['screen_print'], '{"line1":"1 Low St","city":"Oshawa","province":"ON","postal_code":"L1H 1A1"}', 'ON', now());
  insert into zil.print_shop_rates (shop_id, method, unit_cents) select id, 'screen_print', 50 from zil.print_shops where slug = 'cheap-ink';
  v_items := jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Black', 'sizes', '{"M":20}'::jsonb, 'quantity', 20, 'print_method', 'screen_print', 'locations', '["front"]'::jsonb,
    'garment_unit_cents', 1040, 'decoration_unit_cents', 585, 'unit_cents', 1625, 'setup_cents', 0, 'line_total_cents', 32500));
  o := app.order_create(jsonb_build_object('tenant_id', tid, 'name', 'Wes Store', 'email', 'wes@example.test', 'speed_tier', 'standard',
    'shipping_address', '{"line1":"7 Test Ave","city":"Barrie","province":"ON","postal_code":"L4M 2B2"}'::jsonb, 'items', v_items));
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_wl_1', 'type', 'checkout.session.completed', 'reference', o ->> 'id', 'amount_cents', (o ->> 'total_cents')::bigint));
  select * into j from zil.fulfilment_jobs where order_id = (o ->> 'id')::uuid;
  perform test.eq('the store order goes to the store''s own shop', j.shop_id, shop);
  perform test.ok('the job is marked white label', j.white_label);
  perform test.eq('the platform fee is the store''s percent of the line', j.platform_fee_cents, 3250::bigint);
  perform test.eq('the shop gets the line plus shipping, less blanks and fee', j.payout_cents, 32500 + j.shipping_cents - 8000 - 3250);
  perform test.eq('Zillions keeps the fee', j.margin_cents, 3250::bigint);
  perform test.ok('the shop sees its own sale price on a store job', (app.shop_home(cust) -> 'jobs' -> 0) ? 'revenue_cents');
  perform test.eq('the store lists its customer''s order', app.shop_store(cust) -> 'orders' -> 0 ->> 'email', 'wes@example.test');

  -- customer email of a store order carries the store's brand, never the Zillions one
  perform test.eq('the receipt carries the store brand', (select vars #>> '{_brand,name}' from zil.email_jobs where template = 'customer_payment_receipt' and to_address = 'wes@example.test'), 'Lake Print Co');
  perform test.eq('links in it use the store''s own domain', (select vars #>> '{_brand,origin}' from zil.email_jobs where template = 'customer_payment_receipt' and to_address = 'wes@example.test'), 'https://shop.lakeprint.example.test');
  perform test.ok('a Zillions order carries no brand', not exists (select 1 from zil.email_jobs j2 join zil.orders o2 on o2.token = j2.vars ->> 'order_token' join zil.tenants t2 on t2.id = o2.tenant_id where t2.is_zillions and j2.vars ? '_brand'));
  perform test.ok('staff email is never re-branded', not exists (select 1 from zil.email_jobs where category = 'staff' and vars ? '_brand'));
  perform app.email_job_done((select id from zil.email_jobs where template = 'customer_payment_receipt' and to_address = 'wes@example.test'), 'Receipt', '<p>x</p>', 'x', null, null);
  perform test.eq('the outbox row is sent from the store''s name', (select from_name from app.notification_outbox where to_address = 'wes@example.test' order by created_at desc limit 1), 'Lake Print Co');
  perform test.ok('the due list carries the sender name', exists (select 1 from jsonb_array_elements(app.outbox_due(200) -> 'rows') x where x ->> 'fromName' = 'Lake Print Co'));

  -- Admin
  perform test.throws('sales cannot change a store', format('select app.door(%L, ''aal2'', ''admin_do'', ''store_set'', %L)', sal, jsonb_build_object('id', tid, 'is_active', false)), 'administrators');
  perform app.door(adm, 'aal2', 'admin_do', 'store_set', jsonb_build_object('id', tid, 'platform_fee_pct', 8));
  perform test.eq('admin sets the fee', (select platform_fee_pct from zil.tenants where id = tid), 8.00::numeric);
  perform test.ok('staff list stores with their sales', (select (x ->> 'orders')::int from jsonb_array_elements(app.door(sal, 'aal2', 'staff_read', 'stores', '{}')) x where x ->> 'id' = tid::text) = 1);
  perform app.door(adm, 'aal2', 'admin_do', 'store_set', jsonb_build_object('id', tid, 'is_active', false));
  perform test.ok('a switched-off store has no brand (its mail falls back to nothing it could show)', app.tenant_brand((select t from zil.tenants t where id = tid)) is null);
end $$;
