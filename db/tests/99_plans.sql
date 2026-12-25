-- 0110 (REQ-039, almash REQ-115): Free and Pro for print shop stores: who may buy, never two plans, the price, the books.
select test.suite('plans');
-- a payment of the pay page as the server records it: the link's intent went through
create function pg_temp.pay(b jsonb, p_intent text, p_amount bigint default null) returns jsonb language plpgsql as $$
begin
  perform app.payreq_attach((b ->> 'payreq_id')::uuid, p_intent);
  perform app.payreq_settle((b ->> 'payreq_id')::uuid, jsonb_build_object('id', p_intent, 'status', 'succeeded', 'amount', coalesce(p_amount, (b ->> 'amount_cents')::bigint), 'amount_received', coalesce(p_amount, (b ->> 'amount_cents')::bigint),
    'currency', 'cad', 'customer_id', 'cus_' || p_intent, 'method_id', 'pm_' || p_intent, 'card', '{"brand":"visa","last4":"4242"}'::jsonb));
  return app.plan_settle(b ->> 'reference');
end $$;
do $$
declare
  adm uuid := test.mk_staff('Ada Plan', 'admin'); fin uuid := test.mk_staff('Fay Plan', 'finance'); sup uuid := test.mk_staff('Sue Plan', 'support');
  shop uuid; cust uuid; helper uuid; other uuid; tid uuid; r jsonb; b jsonb; c jsonb; v jsonb; n bigint; old jsonb; y uuid;
begin
  insert into zil.print_shops (slug, name, email, status, capabilities, agreement_signed_at) values ('lake-plan', 'Lake Plan', 'lakeplan@example.test', 'active', array['dtg'], now()) returning id into shop;
  insert into zil.print_shop_members (shop_id, email, role) values (shop, 'lakeplan@example.test', 'owner'), (shop, 'lakeplanner@example.test', 'staff');
  cust := app.customer_upsert('lakeplan@example.test', 'Lee Lake'); helper := app.customer_upsert('lakeplanner@example.test'); other := app.customer_upsert('planless@example.test');
  tid := (app.shop_store_save(cust, '{"slug":"lakeplan","name":"Lake Plan Store","custom_domain":"shop.lakeplan.example.test"}') ->> 'id')::uuid;

  -- what the shop sees first
  v := app.shop_store(cust) #> '{store,plans}';
  perform test.ok('a new store is on Free, and Pro is CA$15 a month', v ->> 'current' = 'free' and v #>> '{plans,1,key}' = 'pro' and (v #>> '{plans,1,price_cents}')::integer = 1500 and v #>> '{plans,1,period}' = 'month');
  perform test.ok('Pro names only what exists: the own domain', v #> '{plans,1,features}' = '["own_domain"]' and v #> '{plans,1,limits}' = '{}');

  -- who may buy, and when
  perform test.throws('only the owner of the shop', format('select app.store_domain_context(%L, %L)', helper, '{"for":"choose"}'), 'Only the shop owner');
  perform test.throws('not a stranger', format('select app.store_domain_context(%L, %L)', other, '{"for":"choose"}'), 'print shop account');
  perform test.throws('not before the DNS record is seen', format('select app.store_domain_context(%L, %L)', cust, '{"for":"choose"}'), 'DNS record first');
  perform app.store_domain_result(tid, true);
  perform test.throws('an overdue payment only when there is one', format('select app.store_domain_context(%L, %L)', cust, '{"for":"pay"}'), 'no overdue');
  perform test.throws('nothing else', format('select app.store_domain_context(%L, %L)', cust, '{"for":"free"}'), 'Choose what to do');
  perform test.eq('then the owner may', app.store_domain_context(cust, '{"for":"choose"}') ->> 'tenant_id', tid::text);

  -- never two plans: the old one of 0038 blocks the new one in every state it can still charge or run in, whoever asks
  b := jsonb_build_object('subject', tid, 'plan', 'pro', 'party_id', tid, 'email', 'lakeplan@example.test', 'name', 'Lake Plan', 'token_sha256', repeat('1', 64));
  foreach old in array array['{"s":"active"}', '{"s":"canceling"}', '{"s":"past_due"}']::jsonb[] loop
    update zil.tenants set domain_sub_id = 'sub_plan_1', domain_sub_status = old ->> 's' where id = tid;
    perform test.throws('no Pro while the old plan is ' || (old ->> 's'), format('select app.plan_start(%L)', b), 'paid already');
    perform test.throws('not by the table itself (' || (old ->> 's') || ')', format($q$insert into app.plan_subscription (subject, family, plan, source, status, party_id, price_cents) values (%L, 'site', 'pro', 'card', 'pending', %L, 1500)$q$, tid, tid), 'paid already');
    perform test.throws('not from the shop''s page (' || (old ->> 's') || ')', format('select app.store_domain_context(%L, %L)', cust, '{"for":"choose"}'), 'already on');
    perform test.throws('not as a gift (' || (old ->> 's') || ')', format('select app.store_set(%L, %L)', jsonb_build_object('id', tid, 'include_domain', true), adm), 'still pays');
  end loop;
  perform test.eq('nothing was started', (select count(*) from app.plan_subscription where subject = tid), 0::bigint);
  perform test.throws('no plan for the site itself', format('select app.plan_start(%L)', b || jsonb_build_object('subject', (select id from zil.tenants where is_zillions))), 'does not exist');
  perform test.throws('no plan for a store that does not exist', format('select app.plan_start(%L)', b || jsonb_build_object('subject', gen_random_uuid())), 'does not exist');
  update zil.tenants set domain_sub_status = 'ended' where id = tid;

  -- buy: the money decides, not the click
  r := app.plan_start(b);
  perform test.ok('a pay link for the price of the setting', (r ->> 'amount_cents')::bigint = 1500 and r ->> 'reference' like 'PLAN-%');
  perform test.ok('the domain is not on before the money is in', not app.store_domain_live((select x from zil.tenants x where id = tid)));
  c := app.store_domain_event(jsonb_build_object('sub_id', 'sub_plan_2', 'tenant_id', tid, 'status', 'active'));
  perform test.ok('and no other subscription can start meanwhile', (c ->> 'ignored')::boolean and (select domain_sub_status from zil.tenants where id = tid) = 'ended');
  perform test.ok('a payment of another amount pays nothing', not (pg_temp.pay(r, 'pi_lplan_0', 100) ->> 'paid')::boolean);
  r := app.plan_start(b || jsonb_build_object('token_sha256', repeat('2', 64)));
  perform test.ok('paid', (pg_temp.pay(r, 'pi_lplan_1') ->> 'paid')::boolean);
  perform test.ok('the domain is on, and its host gets its certificate', exists (select 1 from jsonb_array_elements(app.tenant_map()) x where x ->> 'custom_domain' = 'shop.lakeplan.example.test'));
  select vars into v from zil.email_jobs where template = 'shop_domain_on' and to_address = 'lakeplan@example.test';
  perform test.ok('one email with the receipt', v ->> 'receipt' = r ->> 'reference' and v ->> 'amount' = '$15.00' and v ->> 'store_url' = 'https://shop.lakeplan.example.test' and (select count(*) from zil.email_jobs where template = 'shop_domain_on' and to_address = 'lakeplan@example.test') = 1);
  perform test.ok('settled again, nothing changes', (app.plan_settle(r ->> 'reference') ->> 'repeat')::boolean and (select count(*) from zil.email_jobs where template = 'shop_domain_on' and to_address = 'lakeplan@example.test') = 1);
  perform test.throws('not twice', format('select app.plan_start(%L)', b || jsonb_build_object('token_sha256', repeat('3', 64))), 'already');

  -- the price is an Admin's setting; a running plan keeps its own
  perform test.throws('not for support', format('select app.door(%L, %L, %L, %L, %L)', sup, 'aal2', 'admin_do', 'shop_plan_price', '{"price":"20"}'), 'dministrator');
  perform test.throws('a price in words', format('select app.shop_plan_price(%L, %L)', '{"price":"free"}', adm), 'in dollars');
  perform test.throws('a price of nothing', format('select app.shop_plan_price(%L, %L)', '{"price":"0"}', adm), 'from $1');
  perform test.throws('the settings page follows the same rule', format('select app.setting_set(%L, %L, %L)', 'white_label', app.setting('white_label') || '{"domain_price_cents":null}', adm), 'from $1');
  perform app.door(adm, 'aal2', 'admin_do', 'shop_plan_price', '{"price":"$18.50"}');
  v := app.shop_store(cust) #> '{store,plans}';
  perform test.ok('the new price shows, the running plan keeps the old', (v #>> '{plans,1,price_cents}')::integer = 1850 and (v #>> '{subscription,price_cents}')::integer = 1500);
  perform test.ok('and the change is in the log', exists (select 1 from app.audit_log where action = 'plan.price' and actor = adm::text and (detail ->> 'cents')::integer = 1850));
  perform app.shop_plan_price('{"price":"15"}', adm);

  -- a month later: renewed once from the card on file, by one tick only
  update app.plan_subscription set anchor = anchor - interval '1 month 1 day', period_end = now() - interval '1 day' where subject = tid;
  c := app.plan_renew_claim(5);
  perform test.ok('one renewal of the price it was bought at', jsonb_array_length(c) = 1 and (c #>> '{0,amount_cents}')::bigint = 1500 and c #>> '{0,method_id}' = 'pm_pi_lplan_1');
  perform test.eq('a second tick gets none', jsonb_array_length(app.plan_renew_claim(5)), 0);
  perform app.payment_record(jsonb_build_object('reference', c #>> '{0,reference}', 'party_id', tid, 'kind', 'charge', 'intent', jsonb_build_object('id', 'pi_lplan_2', 'status', 'failed', 'amount', 1500, 'error', 'The card was declined.')));
  perform test.eq('a refused card is a refusal', app.plan_renew_result(jsonb_build_object('charge_id', c #>> '{0,charge_id}', 'attempt', 1, 'reason', 'card_declined', 'error', 'The card was declined.')) ->> 'result', 'refused');
  perform test.ok('the domain stays on in the days of grace, and the shop is told', app.store_domain_live((select x from zil.tenants x where id = tid)) and exists (select 1 from zil.email_jobs where template = 'shop_domain_payment_failed' and to_address = 'lakeplan@example.test'));
  perform test.eq('now the owner may pay the month with another card', app.store_domain_context(cust, '{"for":"pay"}') ->> 'tenant_id', tid::text);
  r := app.plan_start(b || jsonb_build_object('token_sha256', repeat('4', 64)));
  perform test.ok('and it is the same month at the same price', r ->> 'reference' = c #>> '{0,reference}' and (r ->> 'amount_cents')::bigint = 1500 and (pg_temp.pay(r, 'pi_lplan_3') ->> 'paid')::boolean);
  perform test.ok('told as a late payment', (select (vars ->> 'resumed')::boolean from zil.email_jobs where template = 'shop_domain_on' and to_address = 'lakeplan@example.test' order by created_at desc, (vars ->> 'resumed')::boolean desc limit 1));

  -- a second payment of a paid month goes to Finance to give back
  perform app.payment_record(jsonb_build_object('reference', r ->> 'reference', 'party_id', tid, 'kind', 'charge', 'intent', jsonb_build_object('id', 'pi_lplan_4', 'status', 'succeeded', 'amount', 1500, 'amount_received', 1500)));
  perform app.plan_sweep();
  perform test.eq('one To do for Finance', (select count(*) from app.todo where role = 'finance' and kind = 'money' and title like 'Give back $15.00%'), 1::bigint);
  y := app.refund_event('{"refund_id":"rf_lplan_1","intent_id":"pi_lplan_4","amount":1500,"status":"succeeded"}');

  -- the books: revenue line 4020, refunds taken off, in the ledger, the statement and the hub's totals alike
  perform app.ledger_sweep(100000);
  select coalesce(sum(l.credit_cents - l.debit_cents), 0) into n from zil.journal_lines l join zil.journal j on j.id = l.journal_id where l.account_code = '4020' and j.source_key like 'plan:%';
  perform test.eq('the ledger has what came in less what went back', n, (select sum(captured_cents - refunded_cents) from app.payment where party_id = tid and status = 'succeeded' and kind = 'charge')::bigint);
  perform test.eq('nothing is left for a second sweep', (app.ledger_sweep(100000) ->> 'posted')::integer, 0);
  select sum((x ->> 'cents')::bigint * case x ->> 'side' when 'in' then 1 else -1 end) into n from jsonb_array_elements(app.statement_lines(date_trunc('month', now() at time zone 'America/Toronto')::date) -> 'lines') x where x ->> 'gl' = '4020';
  perform test.eq('the monthly statement says the same', n, (select sum(captured_cents - refunded_cents) from app.payment where party_id = tid and status = 'succeeded' and kind = 'charge')::bigint);

  -- stop and go on
  perform app.plan_cancel(tid);
  perform test.ok('stopped: on to the end of the month, nothing more is charged', app.store_domain_live((select x from zil.tenants x where id = tid)) and exists (select 1 from zil.email_jobs where template = 'shop_domain_ending' and to_address = 'lakeplan@example.test'));
  perform app.plan_resume(tid);
  perform test.ok('kept: told with the next payment day', exists (select 1 from zil.email_jobs where template = 'shop_domain_renewed' and to_address = 'lakeplan@example.test' and (vars ->> 'kept')::boolean));
  -- a store we switch off is not charged again
  perform app.store_set(jsonb_build_object('id', tid, 'is_active', false), adm);
  perform test.ok('a store that is switched off is not charged again', (select cancel_at_period_end from app.plan_subscription where subject = tid and status = 'active'));
  perform test.throws('and cannot buy', format('select app.store_domain_context(%L, %L)', cust, '{"for":"pay"}'), 'shop and store are active');
  perform app.store_set(jsonb_build_object('id', tid, 'is_active', true), adm);
  update app.plan_subscription set period_end = now() - interval '1 minute' where subject = tid and status = 'active';
  perform app.plan_sweep();
  perform test.ok('over: Free, on its free address, products and prices as they were', app.plan_of(tid) ->> 'key' = 'free' and (app.shop_store(cust) #>> '{store,origin}') like 'https://lakeplan.%' and exists (select 1 from zil.email_jobs where template = 'shop_domain_ended' and to_address = 'lakeplan@example.test'));

  -- Admin includes it, with no money
  perform app.door(adm, 'aal2', 'admin_do', 'store_set', jsonb_build_object('id', tid, 'include_domain', true));
  perform test.ok('included: on, and never charged', app.store_domain_live((select x from zil.tenants x where id = tid)) and jsonb_array_length(app.plan_renew_claim(5)) = 0 and exists (select 1 from zil.email_jobs where template = 'shop_domain_included' and to_address = 'lakeplan@example.test'));
  perform test.throws('support cannot give it', format('select app.door(%L, %L, %L, %L, %L)', sup, 'aal2', 'admin_do', 'store_set', jsonb_build_object('id', tid, 'include_domain', true)), 'dministrator');

  -- the plan follows the store: domain given up, store off, shop ended
  perform app.plan_grant_end(adm, jsonb_build_object('subject', tid));
  r := app.plan_start(b || jsonb_build_object('token_sha256', repeat('5', 64)));
  perform test.ok('bought again', (pg_temp.pay(r, 'pi_lplan_5') ->> 'paid')::boolean);
  update zil.tenants set custom_domain = null where id = tid;
  perform test.ok('a domain given up is not charged again', (select cancel_at_period_end from app.plan_subscription where subject = tid and status = 'active'));
  perform test.throws('and Pro cannot go on without one', format('select app.store_domain_context(%L, %L)', cust, '{"for":"resume"}'), 'Write your domain first');
  update zil.tenants set custom_domain = 'shop.lakeplan.example.test' where id = tid;
  perform app.plan_resume(tid);
  -- a charge nobody answered: no second way to pay that month until the bank is asked again
  update app.plan_subscription set anchor = now() - interval '1 month 1 day', period_end = now() - interval '1 day' where subject = tid and status = 'active';
  c := app.plan_renew_claim(5);
  perform app.plan_refused((c #>> '{0,charge_id}')::uuid, 'The card was declined.');
  update app.plan_charge set doubt_since = now() where id = (c #>> '{0,charge_id}')::uuid;
  perform test.throws('no pay link while the last charge is in doubt', format('select app.plan_start(%L)', b || jsonb_build_object('token_sha256', repeat('6', 64))), 'asking the bank');
  update app.plan_charge set doubt_since = null where id = (c #>> '{0,charge_id}')::uuid;
  -- the link closes in the second the bank takes the money: kept on record, and the month is paid
  r := app.plan_start(b || jsonb_build_object('token_sha256', repeat('7', 64)));
  perform app.payreq_attach((r ->> 'payreq_id')::uuid, 'pi_lplan_7');
  update app.payment_request set status = 'expired' where id = (r ->> 'payreq_id')::uuid;
  v := app.payreq_settle((r ->> 'payreq_id')::uuid, jsonb_build_object('id', 'pi_lplan_7', 'status', 'succeeded', 'amount', 1500, 'amount_received', 1500));
  perform test.ok('money on a link that closed is on record and pays the month', v ->> 'reason' = 'expired' and (app.plan_settle(r ->> 'reference') ->> 'paid')::boolean);
  -- a refund the bank returns
  perform app.refund_event('{"refund_id":"rf_lplan_7","intent_id":"pi_lplan_7","amount":1500,"status":"succeeded"}');
  perform app.ledger_sweep(100000);
  perform app.refund_event('{"refund_id":"rf_lplan_7","intent_id":"pi_lplan_7","amount":1500,"status":"failed"}');
  perform app.refund_event('{"refund_id":"rf_lplan_7","intent_id":"pi_lplan_7","amount":1500,"status":"failed"}');
  perform app.ledger_sweep(100000);
  perform test.ok('it counts as not given back, and Finance is told once', (select refunded_cents from app.payment where intent_id = 'pi_lplan_7') = 0 and (select count(*) from app.todo where source like 'plan:refund_back:%') = 1);
  select coalesce(sum(l.credit_cents - l.debit_cents), 0) into n from zil.journal_lines l join zil.journal j on j.id = l.journal_id where l.account_code = '4020' and j.source_key like 'plan:%';
  perform test.eq('and the ledger says so too', n, (select sum(captured_cents - refunded_cents) from app.payment where party_id = tid and status = 'succeeded' and kind = 'charge')::bigint);
  -- a first payment that is open when the store goes off never starts a plan; a shop that ended has none
  update zil.print_shops set status = 'ended' where id = (select print_shop_id from zil.tenants where id = tid);
  perform test.ok('a shop that ended has no plan and is never charged', not exists (select 1 from app.plan_subscription where subject = tid and status <> 'ended') and jsonb_array_length(app.plan_renew_claim(5)) = 0);
  update zil.print_shops set status = 'active' where id = (select print_shop_id from zil.tenants where id = tid);
  r := app.plan_start(b || jsonb_build_object('token_sha256', repeat('8', 64)));
  perform app.payreq_attach((r ->> 'payreq_id')::uuid, 'pi_lplan_8');
  update zil.tenants set is_active = false where id = tid;
  perform app.payreq_settle((r ->> 'payreq_id')::uuid, jsonb_build_object('id', 'pi_lplan_8', 'status', 'succeeded', 'amount', 1500, 'amount_received', 1500));
  v := app.plan_settle(r ->> 'reference');
  perform test.ok('money for a store that went off meanwhile goes back', (v ->> 'refund')::boolean and not exists (select 1 from app.plan_subscription where subject = tid and status = 'active'));

  perform test.ok('closed to browsers', not has_table_privilege('anon', 'app.plan_subscription', 'select') and not has_table_privilege('authenticated', 'app.plan_charge', 'select')
    and not has_function_privilege('authenticated', 'app.plan_start(jsonb)', 'execute') and not has_function_privilege('anon', 'app.shop_plan_price(jsonb, uuid)', 'execute'));
end $$;
