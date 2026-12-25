select test.suite('18 own domain plan');
do $$
declare
  adm uuid := test.mk_staff('Ada Domain', 'admin');
  shop uuid; cust uuid; helper uuid; tid uuid; t zil.tenants; r jsonb; map jsonb;
begin
  insert into zil.print_shops (slug, name, email, status, capabilities, address, province, agreement_signed_at)
  values ('dock-print', 'Dock Print', 'dock@example.test', 'active', array['dtg'], '{"line1":"9 Pier Rd","city":"Kingston","province":"ON","postal_code":"K7L 1A1"}', 'ON', now()) returning id into shop;
  insert into zil.print_shop_members (shop_id, email, role) values (shop, 'dock@example.test', 'owner'), (shop, 'dockhand@example.test', 'staff');
  insert into zil.customers (email, name, phone) values ('dock@example.test', 'Dee Dock', '+15550100123') returning id into cust;
  insert into zil.customers (email, name) values ('dockhand@example.test', 'Hank Dock') returning id into helper;
  tid := (app.shop_store_save(cust, '{"slug":"dockprint","name":"Dock Print Store","custom_domain":"store.dockprint.example.test"}') ->> 'id')::uuid;

  -- the free address works at once; the own domain needs its DNS record, then its plan
  perform test.ok('the free address is the store origin', (app.shop_store(cust) #>> '{store,origin}') like 'https://dockprint.%');
  perform test.eq('the plan price comes from settings (CA$15)', (app.shop_store(cust) #>> '{store,domain_price_cents}')::bigint, 1500::bigint);
  perform test.throws('shop staff cannot start the plan', format('select app.store_domain_context(%L, %L)', helper, '{"for":"choose"}'), 'Only the shop owner');
  perform test.throws('no plan before the DNS record is seen', format('select app.store_domain_context(%L, %L)', cust, '{"for":"choose"}'), 'DNS record first');
  perform app.store_domain_result(tid, true);
  perform test.ok('a verified domain without a plan is not served (no certificate)', not exists (select 1 from jsonb_array_elements(app.tenant_map()) x where x ->> 'custom_domain' = 'store.dockprint.example.test'));
  perform test.ok('the DNS email says the plan switches it on', (select (vars ->> 'live')::boolean is false from zil.email_jobs where template = 'shop_store_domain_live' and to_address = 'dock@example.test'));
  r := app.store_domain_context(cust, '{"for":"choose"}');
  perform test.eq('the context names the store', r ->> 'tenant_id', tid::text);

  -- paid: served, the shop told by email and in Updates
  perform app.store_domain_event(jsonb_build_object('sub_id', 'sub_dock_1', 'tenant_id', tid, 'status', 'active', 'period_end', now() + interval '30 days'));
  perform test.ok('a paid domain is served', exists (select 1 from jsonb_array_elements(app.tenant_map()) x where x ->> 'custom_domain' = 'store.dockprint.example.test'));
  perform test.ok('the store origin is its own domain', (app.shop_store(cust) #>> '{store,origin}') = 'https://store.dockprint.example.test');
  perform test.eq('the shop is emailed the domain is on', (select count(*) from zil.email_jobs where template = 'shop_domain_on' and to_address = 'dock@example.test'), 1::bigint);
  perform test.eq('and sees it in Updates', (select count(*) from zil.customer_notice where customer_id = cust and template = 'shop_domain_on'), 1::bigint);
  perform test.throws('Pro is refused while the old plan runs', format('select app.store_domain_context(%L, %L)', cust, '{"for":"choose"}'), 'already on');
  perform test.ok('a second subscription for the store is ignored', (app.store_domain_event(jsonb_build_object('sub_id', 'sub_dock_2', 'tenant_id', tid, 'status', 'active')) ->> 'ignored')::boolean);

  -- a failed payment: still served for the grace days, then a last-days reminder (urgent: a text too), then off
  perform app.store_domain_event(jsonb_build_object('sub_id', 'sub_dock_1', 'status', 'past_due'));
  select * into t from zil.tenants where id = tid;
  perform test.ok('grace runs 7 days from the failed payment', t.domain_grace_until between now() + interval '6 days 23 hours' and now() + interval '7 days 1 hour');
  perform test.ok('still served in the grace', app.store_domain_live(t));
  perform test.eq('the shop is told the payment failed', (select count(*) from zil.email_jobs where template = 'shop_domain_payment_failed'), 1::bigint);
  perform app.store_domain_event(jsonb_build_object('sub_id', 'sub_dock_1', 'status', 'past_due'));
  perform test.ok('a repeated failure keeps the first grace date', (select domain_grace_until from zil.tenants where id = tid) = t.domain_grace_until);
  update zil.tenants set domain_grace_until = now() + interval '1 day' where id = tid;
  perform app.store_domains_plan_tick();
  perform test.eq('two days before the end, a last reminder', (select count(*) from zil.email_jobs where template = 'shop_domain_last_days'), 1::bigint);
  perform test.eq('the last reminder is also a text (urgent)', (select count(*) from zil.text_outbox where template = 'shop_domain_last_days' and to_phone = '+15550100123'), 1::bigint);
  perform test.ok('no text names the platform', not exists (select 1 from zil.text_outbox where template = 'shop_domain_last_days' and body ilike '%zillions%'));
  perform app.store_domains_plan_tick();
  perform test.eq('the reminder is sent once', (select count(*) from zil.email_jobs where template = 'shop_domain_last_days'), 1::bigint);
  update zil.tenants set domain_grace_until = now() - interval '1 minute' where id = tid;
  r := app.store_domains_plan_tick();
  perform test.eq('past its grace the plan ends', (select domain_sub_status from zil.tenants where id = tid), 'ended');
  perform test.ok('and the provider subscription is listed to cancel', r -> 'cancel' ? 'sub_dock_1');
  perform test.ok('the domain is no longer served', not exists (select 1 from jsonb_array_elements(app.tenant_map()) x where x ->> 'custom_domain' = 'store.dockprint.example.test'));
  perform test.ok('the store is back on its free address', (app.shop_store(cust) #>> '{store,origin}') like 'https://dockprint.%');
  perform test.eq('the shop is told', (select count(*) from zil.email_jobs where template = 'shop_domain_ended'), 1::bigint);
  perform test.ok('a late event about an ended plan changes nothing', (app.store_domain_event(jsonb_build_object('sub_id', 'sub_dock_1', 'status', 'active')) ->> 'ignored')::boolean);

  -- a new plan, then a cancel: on to the end of the paid month, then off
  perform app.store_domain_event(jsonb_build_object('sub_id', 'sub_dock_3', 'tenant_id', tid, 'status', 'active', 'period_end', now() + interval '20 days'));
  perform app.store_domain_event(jsonb_build_object('sub_id', 'sub_dock_3', 'status', 'active', 'cancel_at_period_end', true, 'period_end', now() + interval '20 days'));
  perform test.eq('a cancel keeps the month', (select domain_sub_status from zil.tenants where id = tid), 'canceling');
  perform test.ok('served to the end of the month', exists (select 1 from jsonb_array_elements(app.tenant_map()) x where x ->> 'custom_domain' = 'store.dockprint.example.test'));
  perform test.eq('the shop is told the end date', (select count(*) from zil.email_jobs where template = 'shop_domain_ending'), 1::bigint);
  update zil.tenants set domain_period_end = now() - interval '1 minute' where id = tid;
  r := app.store_domains_plan_tick();
  perform test.ok('a stopped month that ran out ends without a cancel call', (select domain_sub_status from zil.tenants where id = tid) = 'ended' and jsonb_array_length(r -> 'cancel') = 0);

  -- Admin includes the domain at no charge; a switched-off store serves no domain
  perform app.door(adm, 'aal2', 'admin_do', 'store_set', jsonb_build_object('id', tid, 'include_domain', true));
  perform test.ok('an included domain is served', exists (select 1 from jsonb_array_elements(app.tenant_map()) x where x ->> 'custom_domain' = 'store.dockprint.example.test'));
  r := app.store_domain_event(jsonb_build_object('sub_id', 'sub_dock_4', 'tenant_id', tid, 'status', 'canceled'));
  perform test.ok('an old subscription that ended elsewhere changes nothing', (r ->> 'ignored')::boolean and not exists (select 1 from app.todo where source = 'plan:second:sub_dock_4'));
  r := app.store_domain_event(jsonb_build_object('sub_id', 'sub_dock_4', 'tenant_id', tid, 'status', 'active'));
  perform test.ok('a second subscription at the provider is not applied, and Finance stops it there', (r ->> 'ignored')::boolean and (select domain_sub_id from zil.tenants where id = tid) = 'sub_dock_3' and exists (select 1 from app.todo where source = 'plan:second:sub_dock_4' and role = 'finance'));
  perform app.door(adm, 'aal2', 'admin_do', 'store_set', jsonb_build_object('id', tid, 'is_active', false));
  perform test.ok('a switched-off store serves no own domain', not exists (select 1 from jsonb_array_elements(app.tenant_map()) x where x ->> 'custom_domain' = 'store.dockprint.example.test'));
  perform app.door(adm, 'aal2', 'admin_do', 'store_set', jsonb_build_object('id', tid, 'is_active', true, 'include_domain', false));
  perform test.ok('taking the inclusion back leaves no plan', app.plan_of(tid) ->> 'key' = 'free' and not app.store_domain_live((select x from zil.tenants x where id = tid)));
  perform test.ok('the agreement a new shop signs carries the store terms', (select body from app.agreement_version where kind = 'print_shop_agreement' order by version desc limit 1) like '%monthly add-on%');
  perform test.ok('the plan functions are for the server only', not has_function_privilege('authenticated', 'app.store_domain_event(jsonb)', 'execute') and not has_function_privilege('anon', 'app.store_domains_plan_tick()', 'execute'));
end $$;
