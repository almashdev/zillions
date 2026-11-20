select test.suite('17 statements and partners');
do $$
declare
  pid uuid := (select id from zil.products where sanmar_style = 'DT6000');
  adm uuid := test.mk_staff('Ada Ledger', 'admin'); pro uuid := test.mk_staff('Pia Ledger', 'production'); fin uuid := test.mk_staff('Fin Ledger', 'finance'); sal uuid := test.mk_staff('Sal Ledger', 'sales');
  shop uuid; prov uuid; member uuid; o jsonb; oid uuid; oid2 uuid; j zil.fulfilment_jobs; j2 zil.fulfilment_jobs; r jsonb; st zil.shop_statements; v_items jsonb; v_addr jsonb; part uuid; v_c zil.partner_commissions;
  v_month date := date_trunc('month', current_date)::date;
begin
  v_addr := '{"line1":"7 Test Ave","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb;
  v_items := jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Grey', 'sizes', '{"M":5,"L":5}'::jsonb, 'quantity', 10, 'print_method', 'dtg', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 15000));
  r := app.door(adm, 'aal2', 'admin_do', 'print_shop_save', jsonb_build_object('slug', 'ledger-press', 'name', 'Ledger Press', 'email', 'ledger@example.test', 'capabilities', jsonb_build_array('dtg'),
    'address', '{"line1":"3 Shop St","city":"Hamilton","province":"ON","postal_code":"L8P 1A1"}'::jsonb, 'rates', jsonb_build_array(jsonb_build_object('method', 'dtg', 'unit_cents', 400))));
  shop := (r ->> 'id')::uuid;
  update zil.print_shops set agreement_signed_at = now(), status = 'active' where id = shop;
  insert into zil.print_shop_members (shop_id, email, role) values (shop, 'ledger@example.test', 'owner') on conflict do nothing;
  insert into zil.customers (email, name) values ('ledger@example.test', 'Lee Ledger') on conflict (email) do nothing;
  select id into member from zil.customers where email = 'ledger@example.test';
  prov := (app.door(adm, 'aal2', 'admin_do', 'provider_save', '{"code":"ledger-blanks","name":"Ledger Blanks","order_email":"po@ledger.example.test"}') ->> 'id')::uuid;
  perform app.skus_import(prov, jsonb_build_array(jsonb_build_object('style', 'DT6000', 'color', 'Grey', 'size', 'M', 'cost_cents', '300', 'stock', ''), jsonb_build_object('style', 'DT6000', 'color', 'Grey', 'size', 'L', 'cost_cents', '300', 'stock', '')));
  update zil.settings set value = value || '{"required_before_production": false}' where key = 'proof';

  -- a referral partner: Finance adds it, Sales cannot
  perform test.throws('sales cannot add a partner', format('select app.door(%L, ''aal2'', ''staff_do'', ''partner_save'', %L)', sal, jsonb_build_object('code', 'nope', 'name', 'Nope', 'email', 'n@example.test', 'portal_sha256', repeat('a', 64))), 'Finance and Admin');
  r := app.door(fin, 'aal2', 'staff_do', 'partner_save', jsonb_build_object('code', 'teamgear', 'name', 'Team Gear Club', 'email', 'club@example.test', 'commission_pct', 8, 'portal_sha256', app.sha256_hex('portal-key-teamgear'), 'portal_token', 'portal-key-teamgear'));
  part := (r ->> 'id')::uuid;
  perform test.eq('the partner is emailed its link and private page', (select vars ->> 'portal_token' from zil.email_jobs where template = 'partner_welcome' and to_address = 'club@example.test'), 'portal-key-teamgear');
  perform test.ok('only the hash of the private key is kept', (select portal_sha256 from zil.partners where id = part) = app.sha256_hex('portal-key-teamgear'));
  perform test.throws('a link code is used once', format('select app.door(%L, ''aal2'', ''staff_do'', ''partner_save'', %L)', fin, jsonb_build_object('code', 'teamgear', 'name', 'Copy', 'email', 'c@example.test', 'portal_sha256', repeat('b', 64))), 'taken');
  perform test.ok('a click on the link is good', (app.partner_click('TeamGear') ->> 'ok')::boolean);
  perform test.eq('and counted', (select clicks from zil.partners where id = part), 1);
  perform test.ok('an unknown code is not remembered', not (app.partner_click('nobody') ->> 'ok')::boolean);

  -- an order through the link: credited exactly once, at the rate on the order before tax and shipping
  o := app.order_create(jsonb_build_object('name', 'Rae Ref', 'email', 'rae@example.test', 'speed_tier', 'standard', 'shipping_address', v_addr, 'items', v_items));
  oid := (o ->> 'id')::uuid;
  perform app.order_partner_set(oid, 'teamgear');
  perform app.order_partner_set(oid, 'other-code');
  perform test.eq('the order carries the partner', (select partner_id from zil.orders where id = oid), part);
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_ledger_1', 'type', 'checkout.session.completed', 'reference', oid, 'amount_cents', (o ->> 'total_cents')::bigint));
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_ledger_1', 'type', 'checkout.session.completed', 'reference', oid, 'amount_cents', (o ->> 'total_cents')::bigint));
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_ledger_1b', 'type', 'checkout.session.completed', 'reference', oid, 'amount_cents', (o ->> 'total_cents')::bigint));
  perform test.eq('the partner is credited exactly once', (select count(*) from zil.partner_commissions where order_id = oid), 1::bigint);
  select * into v_c from zil.partner_commissions where order_id = oid;
  perform test.eq('commission is 8% of the order before tax and shipping', v_c.amount_cents, round((select subtotal_cents + setup_cents - discount_cents from zil.orders where id = oid) * 0.08)::bigint);
  perform app.order_partner_set(oid, 'teamgear');
  perform test.throws('the partner portal needs its key', 'select 1/0 where app.partner_portal(app.sha256_hex(''wrong'')) is null', 'division');
  perform test.eq('the partner sees the order by number', app.partner_portal(app.sha256_hex('portal-key-teamgear')) #>> '{commissions,0,order_number}', (select number from zil.orders where id = oid));
  perform test.ok('the partner never sees the customer', app.partner_portal(app.sha256_hex('portal-key-teamgear'))::text not like '%rae@example.test%');

  -- a partial refund lowers the commission in proportion
  update zil.orders set refunded_cents = paid_cents / 2 where id = oid;
  perform test.ok('half refunded, about half the commission', abs((select amount_cents from zil.partner_commissions where order_id = oid) - v_c.amount_cents / 2) <= 1);

  -- the job ships: the payout, then the statement totals to the cent
  select * into j from zil.fulfilment_jobs where order_id = oid;
  perform app.order_status_set(oid, 'in_production', pro);
  perform app.door(pro, 'aal2', 'ops_do', 'fulfilment_act', jsonb_build_object('id', j.id, 'do', 'step', 'to', 'shipped', 'carrier', 'UPS', 'tracking', '1ZLEDGER1', 'waive', 'Test: photos sent by email'));
  select * into j from zil.fulfilment_jobs where id = j.id;
  perform test.eq('the payout is the job pay', (select amount_cents from app.payout where reference = j.number), j.payout_cents);
  update app.payout set status = 'sent', sent_at = now(), transfer_id = 'tr_test_ledger_1' where reference = j.number;

  -- a charge (a reprint's blanks at the shop's cost) comes off the next payout
  insert into zil.shop_charges (shop_id, reason, amount_cents) values (shop, 'Blanks at cost for a reprint', 700);
  -- 0053: a charge with no photo waits until an Admin lets it through with a reason
  update zil.shop_charges set evidence_state = 'override', override_reason = 'Agreed in writing with the shop' where shop_id = shop;
  o := app.order_create(jsonb_build_object('name', 'Sam Second', 'email', 'sam@example.test', 'speed_tier', 'standard', 'shipping_address', v_addr, 'items', v_items));
  oid2 := (o ->> 'id')::uuid;
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_ledger_2', 'type', 'checkout.session.completed', 'reference', oid2, 'amount_cents', (o ->> 'total_cents')::bigint));
  perform test.eq('an order without a link credits nobody', (select count(*) from zil.partner_commissions where order_id = oid2), 0::bigint);
  select * into j2 from zil.fulfilment_jobs where order_id = oid2;
  perform app.order_status_set(oid2, 'in_production', pro);
  perform app.door(pro, 'aal2', 'ops_do', 'fulfilment_act', jsonb_build_object('id', j2.id, 'do', 'step', 'to', 'shipped', 'carrier', 'UPS', 'tracking', '1ZLEDGER2', 'waive', 'Test: photos sent by email'));
  select * into j2 from zil.fulfilment_jobs where id = j2.id;
  perform test.eq('the charge is taken from the next payout', (select amount_cents from app.payout where reference = j2.number), j2.payout_cents - 700);
  perform test.eq('and the charge is closed', (select status from zil.shop_charges where shop_id = shop), 'taken');
  perform test.ok('the shop is told the amount after the charge', exists (select 1 from zil.email_jobs where template = 'shop_payout_queued' and vars ->> 'job_number' = j2.number and vars ->> 'amount' = app.money(j2.payout_cents - 700)));

  r := jsonb_build_object('id', app.shop_statement_make(shop, current_date));
  select * into st from zil.shop_statements where id = (r ->> 'id')::uuid;
  perform test.eq('earned is every job shipped in the month', st.earned_cents, j.payout_cents + j2.payout_cents);
  perform test.eq('charges are the month''s charges', st.charges_cents, 700::bigint);
  perform test.eq('paid is the payouts sent in the month', st.paid_cents, j.payout_cents);
  perform test.eq('still to pay is the queued payout', st.pending_cents, j2.payout_cents - 700);
  perform test.eq('the statement ties to the cent: earned less charges is paid plus still to pay', st.earned_cents - st.charges_cents, st.paid_cents + st.pending_cents);
  perform test.eq('the payout line carries its transfer id', st.payouts #>> '{0,transfer_id}', 'tr_test_ledger_1');
  perform app.shop_statement_make(shop, current_date);
  perform test.eq('made again, the same numbers', (select earned_cents from zil.shop_statements where id = st.id), st.earned_cents);
  perform test.eq('one statement per shop and month', (select count(*) from zil.shop_statements where shop_id = shop), 1::bigint);
  perform test.eq('the shop reads its statement', app.shop_statement(member, st.id) ->> 'earned_cents', st.earned_cents::text);
  perform test.ok('another person reads nothing', app.shop_statement((select id from zil.customers where email = 'rae@example.test'), st.id) is null);
  perform test.throws('production cannot read statements', format('select app.door(%L, ''aal2'', ''staff_read'', ''shop_statements'', %L)', pro, jsonb_build_object('shop_id', shop)), 'Finance');

  -- the monthly run on the set day makes last month's statements once and emails each shop
  delete from zil.shop_statements where shop_id = shop;
  perform test.eq('before the set day nothing is made', (app.shop_statements_run((v_month + interval '1 month')::date) ->> 'made')::int, 0);
  perform app.shop_statements_run((v_month + interval '1 month' + interval '2 days')::date);
  perform test.eq('on the day the shop gets its statement', (select count(*) from zil.shop_statements where shop_id = shop and period_start = v_month), 1::bigint);
  perform test.eq('a second run makes none', (app.shop_statements_run((v_month + interval '1 month' + interval '3 days')::date) ->> 'made')::int, 0);
  perform test.eq('the shop is emailed', (select count(*) from zil.email_jobs where template = 'shop_statement_ready' and to_address = 'ledger@example.test'), 1::bigint);
  perform test.ok('finance hears statements are ready', exists (select 1 from zil.email_jobs where template = 'staff_shop_statements_ready'));

  -- commissions are approved after delivery and the set days, then paid by Finance
  update zil.orders set status = 'delivered' where id = oid;
  update zil.order_events set at = now() - interval '31 days' where order_id = oid and to_status = 'delivered';
  insert into zil.order_events (order_id, kind, from_status, to_status, at) select oid, 'status', 'shipped', 'delivered', now() - interval '31 days' where not exists (select 1 from zil.order_events where order_id = oid and to_status = 'delivered');
  perform app.partners_tick();
  perform test.eq('approved after the set days', (select status from zil.partner_commissions where order_id = oid), 'approved');
  perform test.throws('a payment needs its reference', format('select app.door(%L, ''aal2'', ''staff_do'', ''partner_pay'', %L)', fin, jsonb_build_object('id', part, 'reference', '')), 'reference');
  perform test.throws('sales cannot pay a partner', format('select app.door(%L, ''aal2'', ''staff_do'', ''partner_pay'', %L)', sal, jsonb_build_object('id', part, 'reference', 'ET-123')), 'Finance and Admin');
  r := app.door(fin, 'aal2', 'staff_do', 'partner_pay', jsonb_build_object('id', part, 'reference', 'ET-12345'));
  perform test.eq('the approved commission is paid', (select status from zil.partner_commissions where order_id = oid), 'paid');
  perform test.eq('the partner is emailed the payment', (select count(*) from zil.email_jobs where template = 'partner_commission_paid' and to_address = 'club@example.test'), 1::bigint);
  perform test.throws('nothing is paid twice', format('select app.door(%L, ''aal2'', ''staff_do'', ''partner_pay'', %L)', fin, jsonb_build_object('id', part, 'reference', 'ET-99999')), 'Nothing is approved');
  perform test.ok('payments are audited', exists (select 1 from app.audit_log where action = 'partner.pay' and subject = part::text));
end $$;
