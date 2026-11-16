select test.suite('19 company money');
do $$
declare
  pid uuid := (select id from zil.products where sanmar_style = 'DT6000');
  adm uuid := test.mk_staff('Ada Money', 'admin'); fin uuid := test.mk_staff('Fin Money', 'finance'); sal uuid := test.mk_staff('Sal Money', 'sales');
  o jsonb; oid uuid; v jsonb; r jsonb; v_month date := date_trunc('month', now() at time zone 'America/Toronto')::date; v_last date; v_items jsonb; line jsonb; v_id uuid;
begin
  v_last := (v_month - interval '1 month')::date;
  v_items := jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Grey', 'sizes', '{"M":4}'::jsonb, 'quantity', 4, 'print_method', 'dtg', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 6000));
  o := app.order_create(jsonb_build_object('name', 'Mo Money', 'email', 'mo@example.test', 'speed_tier', 'standard', 'items', v_items,
    'shipping_address', '{"line1":"1 Cash St","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb));
  oid := (o ->> 'id')::uuid;
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_money_1', 'type', 'checkout.session.completed', 'reference', oid, 'amount_cents', (o ->> 'total_cents')::bigint));

  -- the statement of this month: the payment is money in, its tax shown inside it
  v := app.door(fin, 'aal2', 'staff_read', 'money', jsonb_build_object('month', v_month));
  perform test.eq('this month is live (not drafted yet)', v ->> 'status', 'live');
  select x into line from jsonb_array_elements(v #> '{statement,lines}') x where x ->> 'gl' = '4000';
  perform test.ok('the paid order is money in on 4000', (line ->> 'cents')::bigint >= (o ->> 'total_cents')::bigint);
  select x into line from jsonb_array_elements(v #> '{statement,lines}') x where x ->> 'gl' = '2200';
  perform test.ok('the sales tax inside it is shown on 2200', (line ->> 'cents')::bigint >= (o ->> 'tax_cents')::bigint and (o ->> 'tax_cents')::bigint > 0);
  perform test.ok('an order paid through the provider ties to its payments', not exists (select 1 from jsonb_array_elements(v #> '{reconcile,order_mismatches}') x where x ->> 'id' = oid::text));
  update zil.orders set paid_cents = paid_cents + 1 where id = oid;
  perform test.ok('an order that does not tie is listed', exists (select 1 from jsonb_array_elements(app.reconcile(v_month) -> 'order_mismatches') x where x ->> 'id' = oid::text));
  update zil.orders set paid_cents = paid_cents - 1 where id = oid;

  -- expenses: Finance and Admin only, checked, by category and ledger account
  perform test.throws('Sales cannot read the money', format('select app.door(%L, ''aal2'', ''staff_read'', ''money'', ''{}'')', sal), 'Finance and Admin');
  perform test.throws('Sales cannot add an expense', format('select app.door(%L, ''aal2'', ''staff_do'', ''expense_add'', %L)', sal, jsonb_build_object('spent_on', (now() at time zone 'America/Toronto')::date, 'category', 'software', 'amount', '10', 'vendor', 'Tool Co')), 'Finance and Admin');
  perform test.throws('an amount is in dollars', format('select app.door(%L, ''aal2'', ''staff_do'', ''expense_add'', %L)', fin, jsonb_build_object('spent_on', (now() at time zone 'America/Toronto')::date, 'category', 'software', 'amount', 'ten', 'vendor', 'Tool Co')), 'in dollars');
  perform test.throws('no expense in the future', format('select app.door(%L, ''aal2'', ''staff_do'', ''expense_add'', %L)', fin, jsonb_build_object('spent_on', current_date + 3, 'category', 'software', 'amount', '10', 'vendor', 'Tool Co')), 'not in the future');
  perform test.throws('a category is needed', format('select app.door(%L, ''aal2'', ''staff_do'', ''expense_add'', %L)', fin, jsonb_build_object('spent_on', (now() at time zone 'America/Toronto')::date, 'category', 'nope', 'amount', '10', 'vendor', 'Tool Co')), 'Choose a category');
  r := app.door(fin, 'aal2', 'staff_do', 'expense_add', jsonb_build_object('spent_on', v_last + 3, 'category', 'software', 'amount', '49.95', 'vendor', 'Design Tool Co', 'note', 'Monthly plan'));
  v_id := (r ->> 'id')::uuid;
  perform test.eq('the expense is kept in cents', (select amount_cents from zil.expenses where id = v_id), 4995::bigint);
  select x into line from jsonb_array_elements(app.statement_lines(v_last) -> 'lines') x where x ->> 'gl' = '6200';
  perform test.eq('the expense is on its ledger account', (line ->> 'cents')::bigint, 4995::bigint);

  -- last month is drafted on the set day with a To-do and an email for Admin, then finalised by Admin only
  update zil.settings set value = jsonb_build_object('statement_day', 1) where key = 'money';
  r := app.statement_draft_job();
  perform test.ok('last month is drafted', (r ->> 'built')::boolean and exists (select 1 from zil.company_statements where month = v_last and status = 'draft'));
  perform test.ok('drafted once', not (app.statement_draft_job() ->> 'built')::boolean);
  perform test.eq('Admin gets a To-do', (select count(*) from app.todo where source = 'statement:' || v_last and done_at is null), 1::bigint);
  perform test.eq('and an email', (select count(*) from zil.email_jobs where template = 'staff_company_statement_ready' and dedupe_key = 'company_statement:' || v_last), 1::bigint);
  perform test.throws('Finance cannot finalise', format('select app.door(%L, ''aal2'', ''admin_do'', ''statement_finalise'', %L)', fin, jsonb_build_object('month', v_last)), 'administrators');
  perform test.throws('the running month cannot be finalised', format('select app.door(%L, ''aal2'', ''admin_do'', ''statement_finalise'', %L)', adm, jsonb_build_object('month', v_month)), 'has ended');
  perform app.door(adm, 'aal2', 'admin_do', 'statement_finalise', jsonb_build_object('month', v_last));
  perform test.eq('the month is final', (select status from zil.company_statements where month = v_last), 'final');
  perform test.eq('its To-do is done', (select count(*) from app.todo where source = 'statement:' || v_last and done_at is null), 0::bigint);
  perform test.throws('a final month takes no new expense', format('select app.door(%L, ''aal2'', ''staff_do'', ''expense_add'', %L)', fin, jsonb_build_object('spent_on', v_last + 4, 'category', 'software', 'amount', '5', 'vendor', 'Tool Co')), 'final');
  perform test.throws('nor a removal', format('select app.door(%L, ''aal2'', ''staff_do'', ''expense_remove'', %L)', fin, jsonb_build_object('id', v_id)), 'final');
  perform test.throws('a month is finalised once', format('select app.door(%L, ''aal2'', ''admin_do'', ''statement_finalise'', %L)', adm, jsonb_build_object('month', v_last)), 'already final');

  -- cancellation refund tiers come from settings
  perform test.eq('before production the whole amount is suggested back', (app.refund_suggestion(oid) ->> 'pct')::numeric, 100::numeric);
  update zil.orders set status = 'in_production' where id = oid;
  perform test.eq('in production half', (app.refund_suggestion(oid) ->> 'cents')::bigint, round((select paid_cents from zil.orders where id = oid) * 0.5)::bigint);
  update zil.settings set value = value || '{"in_production_pct": 40}' where key = 'refunds';
  perform test.eq('the tier is a setting', (app.refund_suggestion(oid) ->> 'pct')::numeric, 40::numeric);
  perform test.ok('the staff order page shows it', (app.order_detail(oid) -> 'refund_suggestion') is not null);

  -- referral partner applications from the public form
  r := app.lead_create(jsonb_build_object('kind', 'partner', 'name', 'Pat Club', 'email', 'pat@example.test', 'detail', jsonb_build_object('organisation', 'North Club')));
  perform test.ok('a partner application needs who they would send', not (r ->> 'ok')::boolean and (r -> 'missing') ? 'who you would send to us');
  r := app.lead_create(jsonb_build_object('kind', 'partner', 'name', 'Pat Club', 'email', 'pat@example.test', 'detail', jsonb_build_object('organisation', 'North Club', 'audience', 'Our 300 members')));
  perform test.ok('a complete application is a lead', (r ->> 'ok')::boolean);
  perform test.eq('the applicant is told it arrived', (select count(*) from zil.email_jobs where template = 'customer_request_received' and to_address = 'pat@example.test'), 1::bigint);
  perform test.ok('Sales and Finance see the applications', exists (select 1 from jsonb_array_elements(app.door(sal, 'aal2', 'staff_read', 'partner_applications', '{}')) x where x ->> 'organisation' = 'North Club'));
  perform test.ok('the money functions are for the server only', not has_function_privilege('authenticated', 'app.money_view(jsonb)', 'execute') and not has_function_privilege('anon', 'app.statement_draft_job()', 'execute'));
end $$;
