select test.suite('97 paying, timeline, artwork and order again');
do $$
declare
  pid uuid := (select id from zil.products where sanmar_style = 'PC61'); fin uuid := test.mk_staff('Fay Help', 'finance');
  p jsonb; o jsonb; oid uuid; tok text; r jsonb; it uuid; o2 jsonb; k text := 'designs/2026/12/' || gen_random_uuid() || '.png';
begin
  p := jsonb_build_object('name', 'Etta Transfer', 'email', 'etta@example.test', 'speed_tier', 'standard', 'notes', 'For the bake sale',
    'shipping_address', '{"line1":"9 Pay St","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'White', 'sizes', '{"M":4}'::jsonb, 'quantity', 4, 'print_method', 'dtg', 'locations', '["front"]'::jsonb, 'specs', '{"print_size":"medium"}'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 6000)));
  perform test.ok('nothing like it yet', app.order_twin(p) is null);
  o := app.order_create(p); oid := (o ->> 'id')::uuid; tok := o ->> 'token';

  -- how to pay
  r := app.order_invoice_by_token(tok);
  perform test.eq('an unpaid order has its invoice, so the page can show how to pay', (r ->> 'balance_cents')::bigint, (o ->> 'total_cents')::bigint);
  perform test.ok('with the e-Transfer address', r ->> 'etransfer_email' = app.setting('invoice') ->> 'etransfer_email');
  perform test.ok('a short token opens nothing', app.order_invoice_by_token(left(tok, 10)) is null);
  perform app.order_etransfer_tell(oid); perform app.order_etransfer_tell(oid);
  perform test.eq('the steps are emailed once', (select count(*) from zil.email_jobs where template = 'customer_etransfer_steps' and to_address = 'etta@example.test'), 1::bigint);
  perform test.ok('with the amount and the address', (select vars ->> 'amount' = app.money((o ->> 'total_cents')::bigint) and vars ->> 'etransfer_email' <> '' from zil.email_jobs where template = 'customer_etransfer_steps' and to_address = 'etta@example.test'));
  perform test.eq('the account lists the unpaid order', app.customer_orders((select id from zil.customers where email = 'etta@example.test')) -> 0 ->> 'number', o ->> 'number');

  -- the same cart again is the same order; any difference makes a new one
  perform test.eq('placing it again gives the same order', app.order_place(p) ->> 'id', o ->> 'id');
  perform test.eq('the same cart sent twice is one order', app.order_twin(p) ->> 'id', o ->> 'id');
  perform test.ok('another address is another order', app.order_twin(jsonb_set(p, '{shipping_address,line1}', '"10 Pay St"')) is null);
  perform test.ok('another size is another order', app.order_twin(jsonb_set(p, '{items,0,sizes}', '{"L":4}')) is null);

  -- reminders: not the card reminder, one e-Transfer reminder after the set days, none once it is said to be sent
  update zil.orders set created_at = now() - interval '3 hours' where id = oid;
  perform app.orders_unpaid_remind();
  perform test.eq('no card reminder for an e-Transfer order', (select count(*) from zil.email_jobs where template = 'customer_continue_order' and to_address = 'etta@example.test'), 0::bigint);
  update zil.orders set created_at = now() - interval '3 days' where id = oid;
  perform app.orders_unpaid_remind(); perform app.orders_unpaid_remind();
  perform test.eq('one e-Transfer reminder', (select count(*) from zil.email_jobs where template = 'customer_etransfer_reminder' and to_address = 'etta@example.test'), 1::bigint);
  perform app.order_etransfer_sent(tok); perform app.order_etransfer_sent(tok);
  perform test.eq('Finance gets one alert to look for the money', (select count(*) from app.alert where staff_id = fin and code = 'etransfer_sent'), 1::bigint);
  perform test.throws('an order said to be paid is not cancelled by a click', format('select app.order_cancel_unpaid(%L)', tok), 'Write to us to cancel');

  -- artwork from the order page
  select id into it from zil.order_items where order_id = oid;
  perform test.throws('only a key this site made', format('select app.order_artwork_add(%L, %L, %L, %L)', tok, it, 'designs/../x.png', 'x'), 'Upload the file again');
  perform app.order_artwork_add(tok, it, k, 'logo.png');
  perform test.eq('the line holds the artwork', (select design_key from zil.order_items where id = it), k);
  perform test.ok('a line with no design of its own is not marked', not (select specs ? 'new_artwork' from zil.order_items where id = it));
  update zil.order_items set specs = specs || '{"sides": [{"location": "front", "files": [], "render": null}]}' where id = it;
  perform app.order_artwork_add(tok, it, k, 'logo.png');
  perform test.ok('new artwork over a design made on the site marks the line, so its old picture is not shown', (select specs ->> 'new_artwork' = 'true' and specs ? 'sides' from zil.order_items where id = it));
  update zil.order_items set specs = specs - 'sides' - 'new_artwork' where id = it;

  -- paid: the timeline and order again
  perform test.ok('an unpaid order is not ordered again', app.order_again(tok) is null);
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_help_1', 'type', 'checkout.session.completed', 'reference', oid, 'amount_cents', (o ->> 'total_cents')::bigint));
  r := app.order_progress(tok);
  perform test.ok('the timeline has the payment and what the buyer said', r ->> 'paid_at' is not null and r ->> 'etransfer_sent_at' is not null and r ->> 'shipped_at' is null);
  r := app.order_again(tok);
  perform test.ok('order again returns the line with its artwork', r #>> '{items,0,design_key}' = k and (r #>> '{items,0,sizes,M}')::int = 4 and (r ->> 'left_out')::int = 0);
  perform test.throws('a paid order is not cancelled here', format('select app.order_cancel_unpaid(%L)', tok), 'is paid');

  -- cancel while nothing is paid
  o2 := app.order_create(p || '{"email":"nix@example.test"}');
  perform app.order_cancel_unpaid(o2 ->> 'token');
  perform test.eq('the buyer cancels an unpaid order', (select status from zil.orders where id = (o2 ->> 'id')::uuid), 'cancelled');
  perform test.eq('the email does not speak of a refund', (select vars ->> 'was_paid' from zil.email_jobs where template = 'customer_order_cancelled' and to_address = 'nix@example.test'), 'false');
end $$;

-- REQ-014: a print shop's store takes an order; the blanks go to the shop, the shop ships, and its statement pays it
do $$
declare
  pid uuid := (select id from zil.products where sanmar_style = 'PC61'); adm uuid := test.mk_staff('Ana Chain', 'admin');
  shop uuid; cust uuid; tid uuid; prov uuid; o jsonb; j zil.fulfilment_jobs; po zil.blank_purchase_orders; st zil.shop_statements; tok text := 'req14-provider-link'; pay app.payout; sid uuid;
begin
  insert into zil.print_shops (slug, name, email, status, capabilities, address, province, agreement_signed_at)
  values ('bay-print', 'Bay Print', 'bay@example.test', 'active', array['screen_print'], '{"line1":"5 Bay Rd","city":"Barrie","province":"ON","postal_code":"L4M 1A1"}', 'ON', now()) returning id into shop;
  insert into zil.print_shop_rates (shop_id, method, unit_cents) values (shop, 'screen_print', 250);
  insert into zil.print_shop_members (shop_id, email, role) values (shop, 'bay@example.test', 'owner');
  insert into zil.customers (email, name) values ('bay@example.test', 'Bo Bay') returning id into cust;
  tid := (app.shop_store_save(cust, '{"slug":"bayprint","name":"Bay Print Co","markup_pct":25}') ->> 'id')::uuid;
  prov := (app.provider_save('{"code":"bay-blanks","name":"Bay Blanks","order_email":"blanks@example.test"}', adm) ->> 'id')::uuid;
  perform app.skus_import(prov, '[{"style":"PC61","color":"White","size":"M","cost_cents":"300","stock":"500"}]'::jsonb);

  o := app.order_create(jsonb_build_object('tenant_id', tid, 'name', 'Sia Store', 'email', 'sia@example.test', 'speed_tier', 'standard', 'shipping_address', '{"line1":"7 Test Ave","city":"Barrie","province":"ON","postal_code":"L4M 2B2"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'White', 'sizes', '{"M":20}'::jsonb, 'quantity', 20, 'print_method', 'screen_print', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 1000, 'decoration_unit_cents', 500, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 30000))));
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_req14_1', 'type', 'checkout.session.completed', 'reference', o ->> 'id', 'amount_cents', (o ->> 'total_cents')::bigint));
  select * into j from zil.fulfilment_jobs where order_id = (o ->> 'id')::uuid;
  perform test.eq('REQ-014: the store order is a job of the store''s shop', j.shop_id, shop);
  select * into po from zil.blank_purchase_orders where job_id = j.id;
  perform test.eq('REQ-014: the blanks are ordered for that job', po.lines -> 0 ->> 'qty', '20');
  perform test.eq('REQ-014: and ship to the print shop, not the customer', po.ship_to ->> 'line1', '5 Bay Rd');
  perform test.eq('REQ-014: the provider is emailed the order', (select count(*) from zil.email_jobs where template = 'provider_purchase_order' and to_address = 'blanks@example.test'), 1::bigint);

  update zil.blank_purchase_orders set token_sha256 = app.sha256_hex(tok), link_expires_at = now() + interval '1 day' where id = po.id;
  perform app.po_provider_act(app.sha256_hex(tok), 'shipped', '{"carrier":"UPS","tracking":"1ZBLANKS"}');
  perform app.shop_job_act(cust, j.id, 'blanks_received');
  update zil.orders set status = 'in_production' where id = (o ->> 'id')::uuid;   -- the customer approved the proof (10_proofs.sql)
  perform app.shop_job_act(cust, j.id, 'printing');
  perform app.shop_qc_add(cust, j.id, 'full_piece', 'qc/2026/12/' || gen_random_uuid() || '.jpg', 'image/jpeg');
  perform app.shop_qc_add(cust, j.id, 'print_closeup', 'qc/2026/12/' || gen_random_uuid() || '.jpg', 'image/jpeg');
  perform app.shop_job_act(cust, j.id, 'printed', '{"checks":["matches_proof","placement","colours","count"]}');
  perform app.shop_qc_add(cust, j.id, 'packed', 'qc/2026/12/' || gen_random_uuid() || '.jpg', 'image/jpeg');
  perform app.shop_job_act(cust, j.id, 'shipped', '{"carrier":"UPS","tracking":"1ZCHAIN"}');
  perform test.eq('REQ-014: the customer''s order ships with the shop''s tracking', (select status || ' ' || tracking from zil.orders where id = (o ->> 'id')::uuid), 'shipped UPS 1ZCHAIN');

  select * into pay from app.payout where party_id = shop and reference = j.number;
  perform test.eq('REQ-014: the shop is owed its line and shipping, less blanks and the platform fee', pay.amount_cents, 30000 + j.shipping_cents - 20 * 300 - 3000);
  sid := app.shop_statement_make(shop, (now() at time zone 'America/Toronto')::date); select * into st from zil.shop_statements where id = sid;
  perform test.eq('REQ-014: its statement shows the job as earned', st.earned_cents, pay.amount_cents);
  perform test.eq('REQ-014: and as still to pay', st.pending_cents, pay.amount_cents);
  update app.payout set status = 'sent', sent_at = now(), transfer_id = 'tr_req14' where id = pay.id;
  sid := app.shop_statement_make(shop, (now() at time zone 'America/Toronto')::date); select * into st from zil.shop_statements where id = sid;
  perform test.eq('REQ-014: once paid, the statement pays the shop in full', st.paid_cents - st.earned_cents, 0::bigint);
  perform test.eq('REQ-014: nothing is left to pay', st.pending_cents, 0::bigint);
end $$;
