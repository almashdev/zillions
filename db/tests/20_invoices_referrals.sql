select test.suite('20 invoices, test shops and shop referrals');
do $$
declare
  pid uuid := (select id from zil.products where sanmar_style = 'DT6000');
  adm uuid := test.mk_staff('Ada Invoice', 'admin'); fin uuid := test.mk_staff('Fin Invoice', 'finance'); sal uuid := test.mk_staff('Sal Invoice', 'sales');
  o jsonb; oid uuid; inv jsonb; r jsonb; v_items jsonb; ref uuid; tst uuid; newshop uuid; w zil.shop_referral_rewards; j uuid;
begin
  v_items := jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Grey', 'sizes', '{"M":4}'::jsonb, 'quantity', 4, 'print_method', 'dtg', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 6000));
  o := app.order_create(jsonb_build_object('name', 'Ivy Invoice', 'email', 'ivy@example.test', 'speed_tier', 'standard', 'items', v_items,
    'shipping_address', '{"line1":"1 Bill St","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb));
  oid := (o ->> 'id')::uuid;

  -- the invoice: what is owing before payment, then the lines, the tax by name and a payment block that says it is paid
  perform test.eq('an unpaid order''s invoice shows the balance owing', (app.order_invoice_by_token(o ->> 'token') ->> 'balance_cents')::bigint, (o ->> 'total_cents')::bigint);
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_inv_1', 'type', 'checkout.session.completed', 'reference', oid, 'amount_cents', (o ->> 'total_cents')::bigint));
  inv := app.order_invoice_by_token((select token from zil.orders where id = oid));
  perform test.eq('the invoice totals the order', (inv ->> 'total_cents')::bigint, (o ->> 'total_cents')::bigint);
  perform test.eq('nothing is owing once paid', (inv ->> 'balance_cents')::bigint, 0::bigint);
  perform test.ok('the tax is named for the province', inv ->> 'tax_label' like 'HST 13%Ontario%');
  perform test.eq('a Zillions order is invoiced by Zillions', inv ->> 'seller', 'Zillions');
  perform test.ok('the e-Transfer address comes from settings', inv ->> 'etransfer_email' = app.setting('invoice') ->> 'etransfer_email');
  perform test.eq('the invoice lists the lines', jsonb_array_length(inv -> 'items'), 1);
  update zil.settings set value = value || '{"tax_number": "123456789 RT0001"}' where key = 'invoice';
  perform test.eq('the tax number shows once set', app.order_invoice_by_token((select token from zil.orders where id = oid)) ->> 'tax_number', '123456789 RT0001');
  perform test.eq('staff get the same invoice', (app.door(sal, 'aal2', 'staff_read', 'order_invoice', jsonb_build_object('id', oid)) ->> 'total_cents')::bigint, (o ->> 'total_cents')::bigint);
  perform test.ok('the receipt email links the invoice by the order', exists (select 1 from zil.email_jobs where template = 'customer_payment_receipt' and to_address = 'ivy@example.test'));

  -- a test print shop: its email goes to the test inbox, marked, and it is never texted
  r := app.door(adm, 'aal2', 'admin_do', 'print_shop_save', jsonb_build_object('slug', 'trial-press', 'name', 'Trial Press', 'email', 'trial@example.test'));
  tst := (r ->> 'id')::uuid;
  perform app.door(adm, 'aal2', 'admin_do', 'print_shop_save', jsonb_build_object('id', tst, 'is_test', true));
  perform test.ok('Admin marks a test shop', (select is_test from zil.print_shops where id = tst));
  perform app.email_enqueue('shop_statement_ready', 'trial@example.test', '{"month":"May"}'::jsonb, 'transactional', 'test-route-1');
  perform test.eq('its email goes to the test inbox', (select to_address from zil.email_jobs where dedupe_key = 'test-route-1'), app.setting('email') ->> 'test_address');
  perform test.eq('marked with who it was for', (select vars ->> '_test_for' from zil.email_jobs where dedupe_key = 'test-route-1'), 'trial@example.test');
  perform app.email_enqueue('shop_statement_ready', 'other@example.test', '{"month":"May"}'::jsonb, 'transactional', 'test-route-2');
  perform test.eq('another address is untouched', (select to_address from zil.email_jobs where dedupe_key = 'test-route-2'), 'other@example.test');
  insert into zil.customers (email, name, phone) values ('trial@example.test', 'Tia Trial', '+15550100777') on conflict (email) do update set phone = excluded.phone;
  perform app.notice_after('customer_payment_failed', 'trial@example.test', jsonb_build_object('order_number', 'Z-TEST'), 'test-route-3');
  perform test.eq('a test shop account gets its update', (select count(*) from zil.customer_notice where dedupe_key = 'test-route-3'), 1::bigint);
  perform test.eq('but is never texted', (select count(*) from zil.text_outbox where to_phone = '+15550100777'), 0::bigint);
  perform app.door(adm, 'aal2', 'admin_do', 'print_shop_save', jsonb_build_object('id', tst, 'is_test', false));

  -- a shop refers a shop: tied by the link, a reward once the new shop ships its first jobs, paid by Finance
  r := app.door(adm, 'aal2', 'admin_do', 'print_shop_save', jsonb_build_object('slug', 'host-press', 'name', 'Host Press', 'email', 'host@example.test'));
  ref := (r ->> 'id')::uuid;
  update zil.print_shops set status = 'active' where id = ref;
  perform test.ok('every shop has a referral code', (select referral_code ~ '^[a-z0-9]{8}$' from zil.print_shops where id = ref));
  update zil.settings set value = value || '{"after_jobs": 1, "reward_cents": 7500}' where key = 'shop_referral';
  r := app.lead_create(jsonb_build_object('kind', 'supplier', 'name', 'Nia New', 'email', 'nia@example.test', 'detail',
    jsonb_build_object('business_name', 'New Ink Shop', 'location', 'Guelph', 'decoration_types', jsonb_build_array('dtg'), 'ref', (select referral_code from zil.print_shops where id = ref))));
  select id into newshop from zil.print_shops where email = 'nia@example.test';
  perform test.eq('the application is tied to the referring shop', (select referred_by from zil.print_shops where id = newshop), ref);
  select * into w from zil.shop_referral_rewards where referred_id = newshop;
  perform test.eq('a reward waits at the set amount', w.amount_cents, 7500::bigint);
  perform test.eq('the referring shop is told', (select count(*) from zil.email_jobs where template = 'shop_referral_joined' and to_address = 'host@example.test'), 1::bigint);
  perform app.shop_referral_link(newshop, (select referral_code from zil.print_shops where id = tst));
  perform test.eq('a shop is referred once', (select referred_by from zil.print_shops where id = newshop), ref);
  perform app.shop_referral_link(ref, (select referral_code from zil.print_shops where id = ref));
  perform test.ok('a shop cannot refer itself', (select referred_by from zil.print_shops where id = ref) is null);

  update zil.print_shops set status = 'approved' where id = newshop;
  select fj.id into j from zil.fulfilment_jobs fj where fj.order_id = oid limit 1;
  update zil.fulfilment_jobs set shop_id = newshop, status = 'printed' where id = j;
  perform test.throws('a reward that is not due cannot be paid', format('select app.door(%L, ''aal2'', ''staff_do'', ''shop_referral_pay'', %L)', fin, jsonb_build_object('id', w.id, 'reference', 'ET-1')), 'due');
  update zil.fulfilment_jobs set status = 'shipped' where id = j;
  perform test.eq('the reward is due once the first job ships', (select status from zil.shop_referral_rewards where id = w.id), 'due');
  perform test.eq('the referring shop hears it is earned', (select count(*) from zil.email_jobs where template = 'shop_referral_earned' and to_address = 'host@example.test'), 1::bigint);
  perform test.eq('Finance gets a To-do', (select count(*) from app.todo where source = 'shop_referral:' || w.id and done_at is null and role = 'finance'), 1::bigint);
  perform test.eq('and an email', (select count(*) from zil.email_jobs where template = 'staff_shop_referral_due'), 1::bigint);
  perform test.throws('Sales cannot pay it', format('select app.door(%L, ''aal2'', ''staff_do'', ''shop_referral_pay'', %L)', sal, jsonb_build_object('id', w.id, 'reference', 'ET-1')), 'Finance and Admin');
  perform test.throws('a payment needs its reference', format('select app.door(%L, ''aal2'', ''staff_do'', ''shop_referral_pay'', %L)', fin, jsonb_build_object('id', w.id, 'reference', '')), 'reference');
  perform app.door(fin, 'aal2', 'staff_do', 'shop_referral_pay', jsonb_build_object('id', w.id, 'reference', 'ET-4471'));
  perform test.eq('the reward is paid with its reference', (select reference from zil.shop_referral_rewards where id = w.id and status = 'paid'), 'ET-4471');
  perform test.eq('the To-do is done', (select count(*) from app.todo where source = 'shop_referral:' || w.id and done_at is null), 0::bigint);
  perform test.eq('the shop is emailed the reference', (select vars ->> 'reference' from zil.email_jobs where template = 'shop_referral_paid' and to_address = 'host@example.test'), 'ET-4471');
  perform test.ok('the shop sees it in its portal', app.door(sal, 'aal2', 'staff_read', 'shop_referrals', jsonb_build_object('shop_id', ref)) #>> '{rows,0,status}' = 'paid');
  perform test.ok('the paid reward is money out on the company statement', exists (select 1 from jsonb_array_elements(app.statement_lines(date_trunc('month', now() at time zone 'America/Toronto')::date) -> 'lines') x
    where x ->> 'label' = 'Print shop referral rewards paid' and (x ->> 'cents')::bigint = 7500));
  perform test.ok('the new functions are for the server only', not has_function_privilege('anon', 'app.order_invoice_by_token(text)', 'execute') and not has_function_privilege('authenticated', 'app.shop_referral_pay(jsonb)', 'execute'));
end $$;
