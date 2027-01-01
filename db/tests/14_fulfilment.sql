select test.suite('14 fulfilment chain');
do $$
declare
  pid uuid := (select id from zil.products where sanmar_style = 'DT6000');
  adm uuid := test.mk_staff('Ada Chain', 'admin'); pro uuid := test.mk_staff('Pia Chain', 'production'); fin uuid := test.mk_staff('Finn Chain', 'finance'); sal uuid := test.mk_staff('Sal Chain', 'sales');
  shop uuid; shop2 uuid; prov1 uuid; prov2 uuid; cust uuid; other uuid; o jsonb; oid uuid; j zil.fulfilment_jobs; r jsonb; tok text; req uuid; v_items jsonb; v_addr jsonb;
  v_rate bigint;
begin
  v_addr := '{"line1":"3 Test Ave","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb;
  v_items := jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Navy', 'sizes', '{"M":10,"L":14}'::jsonb, 'quantity', 24, 'print_method', 'screen_print', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 450, 'unit_cents', 1250, 'setup_cents', 10000, 'line_total_cents', 40000));

  -- an application from the public form becomes a shop in "applied", with its owner as a member
  perform app.lead_create(jsonb_build_object('kind', 'supplier', 'name', 'Remy Press', 'email', 'remy@example.test', 'detail', jsonb_build_object('business_name', 'Remy Press Co', 'location', 'Hamilton', 'decoration_types', jsonb_build_array('screen_print', 'dtg'))));
  select id into shop from zil.print_shops where email = 'remy@example.test';
  perform test.ok('a print shop application makes a shop', shop is not null);
  perform test.eq('it starts as an application', (select status from zil.print_shops where id = shop), 'applied');
  perform test.eq('the applicant is the owner member', (select role from zil.print_shop_members where shop_id = shop and email = 'remy@example.test'), 'owner');
  perform test.ok('the methods from the form are kept', (select capabilities from zil.print_shops where id = shop) = array['screen_print', 'dtg']);

  -- staff rights
  perform test.throws('sales cannot approve a shop', format('select app.door(%L, ''aal2'', ''admin_do'', ''print_shop_status'', %L)', sal, jsonb_build_object('id', shop, 'status', 'approved')), 'administrators');
  perform test.throws('finance cannot route a job', format('select app.door(%L, ''aal2'', ''ops_do'', ''fulfilment_act'', %L)', fin, jsonb_build_object('id', gen_random_uuid(), 'do', 'route')), 'production staff');
  perform test.throws('sales cannot read shop payouts', format('select app.door(%L, ''aal2'', ''staff_read'', ''shop_payouts'', ''{}'')', sal), 'Finance');

  perform app.door(adm, 'aal2', 'admin_do', 'print_shop_status', jsonb_build_object('id', shop, 'status', 'approved'));
  perform test.eq('approval emails the shop', (select count(*) from zil.email_jobs where template = 'shop_approved' and to_address = 'remy@example.test'), 1::bigint);
  perform app.door(adm, 'aal2', 'admin_do', 'print_shop_save', jsonb_build_object('id', shop, 'address', v_addr || '{"city":"Hamilton","postal_code":"L8P 1A1"}', 'capacity_per_day', 200, 'turnaround_days', 4,
    'rates', jsonb_build_array(jsonb_build_object('method', 'screen_print', 'unit_cents', 300, 'setup_cents', 2500), jsonb_build_object('method', 'dtg', 'unit_cents', 650))));
  perform test.throws('a shop is not active before it signs', format('select app.door(%L, ''aal2'', ''admin_do'', ''print_shop_status'', %L)', adm, jsonb_build_object('id', shop, 'status', 'active')), 'not signed');

  -- the shop signs the agreement in its portal: an approved shop with methods, rates and an address becomes active
  insert into zil.customers (email, name) values ('remy@example.test', 'Remy Press') on conflict (email) do nothing; select id into cust from zil.customers where email = 'remy@example.test';
  insert into zil.customers (email, name) values ('nosy@example.test', 'Nora Nosy') returning id into other;
  perform test.eq('the agreement fields carry the shop and its rates', app.shop_agreement_fields(cust) ->> 'shop_name', 'Remy Press Co');
  perform test.ok('rates appear in the agreement text', app.shop_agreement_fields(cust) ->> 'rates' like '%screen printing $3.00 a piece plus $25.00 setup%');
  req := app.sign_request_create(null, jsonb_build_object('token_sha256', app.sha256_hex('shop-agreement-token-aaaaaaaaaaaaaaaa'), 'kind', 'print_shop_agreement', 'subject', 'print_shop:' || shop,
    'party_id', shop, 'signer_name', 'Remy Press', 'signer_email', 'remy@example.test', 'fields', app.shop_agreement_fields(cust), 'content_sha256', repeat('d', 64)));
  perform test.throws('another person cannot attach the link', format('select app.shop_agreement_link(%L, %L)', other, req), 'does not belong');
  perform app.shop_agreement_link(cust, req);
  update app.sign_request set status = 'signed', closed_at = now() where id = req;
  perform test.eq('signing makes the shop active', (select status from zil.print_shops where id = shop), 'active');
  perform test.eq('the team hears of the signature', (select count(*) from zil.email_jobs where template = 'staff_shop_agreement_signed'), 1::bigint);

  -- a second shop that serves Quebec only
  r := app.door(adm, 'aal2', 'admin_do', 'print_shop_save', jsonb_build_object('slug', 'quebec-ink', 'name', 'Quebec Ink', 'email', 'qi@example.test', 'capabilities', jsonb_build_array('screen_print'),
    'service_provinces', jsonb_build_array('QC'), 'address', '{"line1":"1 Rue Test","city":"Laval","province":"QC","postal_code":"H7A 1A1"}'::jsonb, 'rates', jsonb_build_array(jsonb_build_object('method', 'screen_print', 'unit_cents', 100))));
  shop2 := (r ->> 'id')::uuid;
  update zil.print_shops set agreement_signed_at = now(), status = 'active' where id = shop2;

  -- two providers: the cheaper one has no size L in stock
  prov1 := (app.door(adm, 'aal2', 'admin_do', 'provider_save', '{"code":"north-blanks","name":"North Blanks","order_email":"orders@north.example.test","lead_days":2}') ->> 'id')::uuid;
  prov2 := (app.door(adm, 'aal2', 'admin_do', 'provider_save', '{"code":"cheap-blanks","name":"Cheap Blanks","order_email":"po@cheap.example.test"}') ->> 'id')::uuid;
  r := app.door(adm, 'aal2', 'admin_do', 'skus_import', jsonb_build_object('provider_id', prov1, 'rows', jsonb_build_array(
    jsonb_build_object('style', 'DT6000', 'color', 'Navy', 'size', 'M', 'cost_cents', '420', 'stock', '500'),
    jsonb_build_object('style', 'DT6000', 'color', 'Navy', 'size', 'L', 'cost_cents', '430', 'stock', ''),
    jsonb_build_object('style', 'DT6000', 'color', 'Red', 'size', 'M', 'cost_cents', '420', 'stock', '0'),
    jsonb_build_object('style', '', 'color', 'Navy', 'size', 'M', 'cost_cents', 'x'))));
  perform test.eq('the readable rows are saved', (r ->> 'saved')::int, 3);
  perform test.eq('an unreadable row is listed by number', r -> 'skipped_rows', '[4]'::jsonb);
  perform test.ok('a style matching a product links to it', (select bool_and(product_id = pid) from zil.blank_skus where provider_id = prov1));
  perform app.skus_import(prov2, jsonb_build_array(jsonb_build_object('style', 'DT6000', 'color', 'Navy', 'size', 'M', 'cost_cents', '300', 'stock', '900'),
    jsonb_build_object('style', 'DT6000', 'color', 'Navy', 'size', 'L', 'cost_cents', '300', 'stock', '3')));

  -- a paid order is routed: shop, provider, purchase order, emails
  o := app.order_create(jsonb_build_object('name', 'Cara Chain', 'email', 'cara@example.test', 'speed_tier', 'standard', 'shipping_address', v_addr, 'items', v_items));
  oid := (o ->> 'id')::uuid;
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_chain_1', 'type', 'checkout.session.completed', 'reference', oid, 'amount_cents', (o ->> 'total_cents')::bigint));
  select * into j from zil.fulfilment_jobs where order_id = oid;
  perform test.eq('the paid line has a job routed to the active shop for Ontario', j.shop_id, shop);
  perform test.eq('the provider with every size in stock is chosen', j.provider_id, prov1);
  perform test.eq('blanks cost is the sizes times the provider cost', j.blanks_cost_cents, 10 * 420 + 14 * 430::bigint);
  v_rate := 300 * 24 + 2500;
  perform test.eq('the shop is paid its rate plus the line''s shipping share', j.payout_cents, v_rate + j.shipping_cents);
  perform test.eq('margin = line + shipping share - blanks - payout', j.margin_cents, 40000 + j.shipping_cents - j.blanks_cost_cents - j.payout_cents);
  perform test.eq('the purchase order went out at once', j.status, 'blanks_ordered');
  perform test.ok('the purchase order ships to the shop', (select ship_to ->> 'line1' = '3 Test Ave' and ship_to ->> 'name' = 'Remy Press Co' and total_cents = j.blanks_cost_cents from zil.blank_purchase_orders where job_id = j.id));
  perform test.eq('the provider is emailed the order with a link', (select count(*) from zil.email_jobs where template = 'provider_purchase_order' and to_address = 'orders@north.example.test' and length(vars ->> 'po_token') = 48), 1::bigint);
  perform test.eq('the shop is emailed the new job', (select count(*) from zil.email_jobs where template = 'shop_job_new' and to_address = 'remy@example.test'), 1::bigint);
  perform test.ok('only the hash of the provider link is kept', (select token_sha256 is not null from zil.blank_purchase_orders where job_id = j.id));

  -- what the shop sees
  r := app.shop_home(cust);
  perform test.eq('the shop sees its job', jsonb_array_length(r -> 'jobs'), 1);
  perform test.ok('the shop never sees the retail price or margin of a Zillions order', not ((r -> 'jobs' -> 0) ? 'revenue_cents') and not ((r -> 'jobs' -> 0) ? 'margin_cents'));
  perform test.ok('the shop does not get the customer address before the artwork is approved', app.shop_job(cust, j.id) -> 'ship_to' = 'null'::jsonb);
  perform test.ok('another signed-in person sees nothing', app.shop_home(other) is null and app.shop_job(other, j.id) is null);
  perform test.throws('another person cannot act on the job', format('select app.shop_job_act(%L, %L, ''blanks_received'')', other, j.id), 'not in your list');
  perform test.ok('no artwork file before approval', app.shop_job_file(cust, j.id, 'proof') is null);

  -- the provider confirms and ships through its link
  tok := (select vars ->> 'po_token' from zil.email_jobs where template = 'provider_purchase_order' and to_address = 'orders@north.example.test');
  perform test.eq('the link opens the purchase order', app.po_for_token(app.sha256_hex(tok)) ->> 'provider_name', 'North Blanks');
  perform test.ok('a wrong link opens nothing', app.po_for_token(app.sha256_hex('nope')) is null);
  perform app.po_provider_act(app.sha256_hex(tok), 'confirm', '{"expected_on":"2030-01-02","provider_ref":"SO-77"}');
  perform test.throws('shipped needs the tracking number', format('select app.po_provider_act(%L, ''shipped'', ''{}'')', app.sha256_hex(tok)), 'tracking number');
  perform app.po_provider_act(app.sha256_hex(tok), 'shipped', '{"carrier":"Canada Post","tracking":"CP123"}');
  perform test.eq('blanks shipped moves the job', (select status from zil.fulfilment_jobs where id = j.id), 'blanks_shipped');
  perform test.eq('the shop hears the blanks are coming', (select count(*) from zil.email_jobs where template = 'shop_blanks_shipped' and to_address = 'remy@example.test'), 1::bigint);

  -- the shop works the job
  perform test.ok('the shop sees the blanks, not what we pay for them', app.shop_job(cust, j.id) #>> '{blanks,lines,0,qty}' is not null and app.shop_job(cust, j.id)::text !~ '"cost_cents"');
  perform app.shop_job_act(cust, j.id, 'blanks_received');
  perform test.throws('printing waits for the approved artwork', format('select app.shop_job_act(%L, %L, ''printing'')', cust, j.id), 'not approved yet');
  update zil.settings set value = value || '{"required_before_production": false}' where key = 'proof';
  perform app.order_status_set(oid, 'in_production', pro);
  perform test.eq('the shop is told it may print', (select count(*) from zil.email_jobs where template = 'shop_job_ready' and to_address = 'remy@example.test'), 1::bigint);
  perform test.ok('the shop now sees where to ship', app.shop_job(cust, j.id) #>> '{ship_to,city}' = 'Ottawa');
  perform test.throws('steps go in order', format('select app.shop_job_act(%L, %L, ''shipped'', ''{"carrier":"UPS","tracking":"1Z"}'')', cust, j.id), 'in order');
  perform app.shop_job_act(cust, j.id, 'printing');
  -- the quality check (0034): two photos and the ticks before printed, the packed photo before shipped
  perform app.shop_qc_add(cust, j.id, 'full_piece', 'qc/2026/11/' || gen_random_uuid() || '.jpg', 'image/jpeg');
  perform app.shop_qc_add(cust, j.id, 'print_closeup', 'qc/2026/11/' || gen_random_uuid() || '.jpg', 'image/jpeg');
  perform app.shop_job_act(cust, j.id, 'printed', '{"checks":["matches_proof","placement","colours","count"]}');
  perform app.shop_qc_add(cust, j.id, 'packed', 'qc/2026/11/' || gen_random_uuid() || '.png', 'image/png');
  perform test.throws('shipping needs carrier and tracking', format('select app.shop_job_act(%L, %L, ''shipped'', ''{"carrier":"UPS"}'')', cust, j.id), 'carrier and the tracking');
  perform app.shop_job_act(cust, j.id, 'shipped', '{"carrier":"UPS","tracking":"1Z999"}');
  perform test.eq('the order ships when its only job ships', (select status from zil.orders where id = oid), 'shipped');
  perform test.ok('the order carries the tracking', (select tracking from zil.orders where id = oid) like '%1Z999%');
  perform test.eq('the customer gets the shipped email', (select count(*) from zil.email_jobs where template = 'customer_order_shipped' and to_address = 'cara@example.test'), 1::bigint);
  perform test.eq('a payout is queued for the job amount', (select amount_cents from app.payout where party_id = shop and reference = j.number), j.payout_cents);
  perform test.ok('the payout waits the hold days', (select eligible_at > now() + interval '6 days' from app.payout where party_id = shop and reference = j.number));
  perform test.ok('the job links its payout', (select payout_id is not null from zil.fulfilment_jobs where id = j.id));
  perform app.shop_job_act(cust, j.id, 'delivered');
  perform test.eq('the order is delivered when every job is', (select status from zil.orders where id = oid), 'delivered');

  -- finance holds and releases a payout
  r := (select jsonb_build_object('id', id) from app.payout where party_id = shop and reference = j.number);
  perform app.door(fin, 'aal2', 'staff_do', 'shop_payout_hold', r || '{"hold": true, "reason": "Customer complaint"}');
  perform test.eq('finance can hold a payout', (select status from app.payout where id = (r ->> 'id')::uuid), 'held');
  perform test.throws('production cannot hold a payout', format('select app.door(%L, ''aal2'', ''staff_do'', ''shop_payout_hold'', %L)', pro, r || '{"hold": false}'), 'Finance');
  perform app.door(fin, 'aal2', 'staff_do', 'shop_payout_hold', r || '{"hold": false}');
  perform test.eq('and release it', (select status from app.payout where id = (r ->> 'id')::uuid), 'pending');

  -- a misprint from the shop: To-do, alert, team email
  perform test.throws('an issue needs words', format('select app.shop_job_act(%L, %L, ''issue'', ''{"kind":"misprint","note":""}'')', cust, j.id), 'few words');
  perform app.shop_job_act(cust, j.id, 'issue', '{"kind":"misprint","note":"Two shirts printed off centre"}');
  perform test.eq('a misprint makes a To-do for Production', (select count(*) from app.todo where source = 'job:' || j.id || ':misprint' and role = 'production' and done_at is null), 1::bigint);
  perform test.ok('production is alerted', exists (select 1 from app.alert where staff_id = pro and code = 'job_issue'));
  perform test.ok('the team inbox is emailed', exists (select 1 from zil.email_jobs where template = 'staff_fulfilment_issue'));
  perform app.door(pro, 'aal2', 'ops_do', 'fulfilment_act', jsonb_build_object('id', j.id, 'do', 'clear', 'note', 'Reprinted two'));
  perform test.eq('clearing closes the To-do', (select count(*) from app.todo where source like 'job:' || j.id || ':%' and done_at is null), 0::bigint);

  -- out of stock: Red has none
  o := app.order_create(jsonb_build_object('name', 'Rory Red', 'email', 'rory@example.test', 'speed_tier', 'standard', 'shipping_address', v_addr,
    'items', jsonb_set(v_items, '{0,color}', '"Red"')));
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_chain_2', 'type', 'checkout.session.completed', 'reference', o ->> 'id', 'amount_cents', (o ->> 'total_cents')::bigint));
  select * into j from zil.fulfilment_jobs where order_id = (o ->> 'id')::uuid;
  perform test.eq('no stock: the job is flagged', j.issue, 'out_of_stock');
  perform test.eq('and waits at routed with no purchase order', (select count(*) from zil.blank_purchase_orders where job_id = j.id), 0::bigint);
  perform test.eq('a To-do asks Production to find blanks', (select count(*) from app.todo where source = 'job:' || j.id || ':out_of_stock'), 1::bigint);
  -- the stock arrives, staff route again
  perform app.skus_import(prov1, jsonb_build_array(jsonb_build_object('style', 'DT6000', 'color', 'Red', 'size', 'M', 'cost_cents', '420', 'stock', '50'), jsonb_build_object('style', 'DT6000', 'color', 'Red', 'size', 'L', 'cost_cents', '420', 'stock', '50')));
  perform app.door(pro, 'aal2', 'ops_do', 'fulfilment_act', jsonb_build_object('id', j.id, 'do', 'route'));
  perform test.ok('rerouting orders the blanks and closes the issue', (select status = 'blanks_ordered' and issue is null from zil.fulfilment_jobs where id = j.id));

  -- no shop for British Columbia (Ontario shop serves all, so pause it first)
  update zil.print_shops set status = 'paused' where id = shop;
  o := app.order_create(jsonb_build_object('name', 'Bea West', 'email', 'bea@example.test', 'speed_tier', 'standard', 'shipping_address', '{"line1":"9 Test Rd","city":"Victoria","province":"BC","postal_code":"V8W 1A1"}'::jsonb, 'items', v_items));
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_chain_3', 'type', 'checkout.session.completed', 'reference', o ->> 'id', 'amount_cents', (o ->> 'total_cents')::bigint));
  perform test.ok('no shop serves BC: the job is unrouted with an issue', (select status = 'unrouted' and issue = 'no_shop' from zil.fulfilment_jobs where order_id = (o ->> 'id')::uuid));
  update zil.print_shops set status = 'active' where id = shop;

  -- cancelling an order stops its jobs and purchase orders
  perform app.order_status_set((o ->> 'id')::uuid, 'cancelled', adm);
  perform test.eq('a cancelled order cancels its jobs', (select status from zil.fulfilment_jobs where order_id = (o ->> 'id')::uuid), 'cancelled');

  -- the tick: a purchase order nobody confirmed makes a To-do once
  update zil.blank_purchase_orders set sent_at = now() - interval '2 days' where job_id = j.id;
  perform app.fulfilment_tick(); perform app.fulfilment_tick();
  perform test.eq('an unconfirmed purchase order makes one To-do', (select count(*) from app.todo where source like 'po_confirm:%'), 1::bigint);
  update zil.fulfilment_jobs set ship_due = app.today() - 5 where id = j.id;
  perform app.fulfilment_tick();
  perform test.eq('a late job is flagged late', (select issue from zil.fulfilment_jobs where id = j.id), 'late');
  perform test.eq('the customer is told of the delay once', (select count(*) from zil.email_jobs where template = 'customer_order_delayed' and to_address = 'rory@example.test'), 1::bigint);

  -- an item made from a quote has no colour: its words leave it out (0111)
  perform test.eq('a job of an item with no colour has no empty brackets', app.job_item_text(jsonb_populate_record(null::zil.order_items, '{"quantity":3,"product_name":"Tote","color":"","print_method":"dtf","locations":["front"]}')), '3 x Tote, DTF transfers, front / sizes OS x 3');
  perform test.eq('a job of an item with a colour names it', app.job_item_text(jsonb_populate_record(null::zil.order_items, '{"quantity":3,"product_name":"Tote","color":"Navy","print_method":"dtf","locations":["front"]}')), '3 x Tote (Navy), DTF transfers, front / sizes OS x 3');
  perform test.eq('a job says how many of each size, so a count is never read as a size', app.job_item_text(jsonb_populate_record(null::zil.order_items, '{"quantity":3,"product_name":"Tote","color":"Navy","print_method":"dtf","locations":["front"],"sizes":{"L":1,"M":2}}')) like '% / sizes L x 1, M x 2', true);
  o := app.order_create(jsonb_build_object('name', 'Cam Plain', 'email', 'cam@example.test', 'speed_tier', 'standard', 'shipping_address', '{"line1":"9 Test Rd","city":"Toronto","province":"ON","postal_code":"M5V 1A1"}'::jsonb, 'items', v_items));
  update zil.order_items set color = '' where order_id = (o ->> 'id')::uuid;
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_chain_4', 'type', 'checkout.session.completed', 'reference', o ->> 'id', 'amount_cents', (o ->> 'total_cents')::bigint));
  perform test.ok('a problem about an item with no colour reads as a sentence', (select issue_note ~ '^No provider (lists|has every size of) .*[a-z]( in stock)?\. ?' and issue_note !~ ' in ( |\.)' from zil.fulfilment_jobs where order_id = (o ->> 'id')::uuid limit 1),
    (select issue_note from zil.fulfilment_jobs where order_id = (o ->> 'id')::uuid limit 1));

  -- reads for staff
  perform test.ok('the board lists issues', jsonb_array_length(app.door(pro, 'aal2', 'staff_read', 'fulfilment', '{"filter":"issues"}') -> 'rows') >= 1);
  perform test.ok('finance reads shop payouts', jsonb_array_length(app.door(fin, 'aal2', 'staff_read', 'shop_payouts', '{}')) = 1);
  perform test.ok('the shop list shows open pieces', (select (x ->> 'open_pieces')::int from jsonb_array_elements(app.door(adm, 'aal2', 'staff_read', 'print_shops', '{}') -> 'rows') x where x ->> 'id' = shop::text) >= 24);
  update zil.settings set value = value || '{"required_before_production": true}' where key = 'proof';
end $$;
