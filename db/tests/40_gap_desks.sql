-- 0069: the Invoices desk, the customer referral and the Company documents desk (REQ-068 rows 26 to 28).
select test.suite('gap desks');
do $$
declare
  pid uuid := (select id from zil.products where 'screen_print' = any (available_methods) order by name limit 1);
  adm uuid := test.mk_staff('Gap Admin', 'admin'); fin uuid := test.mk_staff('Gap Finance', 'finance'); prod uuid := test.mk_staff('Gap Prod', 'production');
  b0 int; o0 int; ow0 int; ra uuid; rb uuid; fa uuid; ia uuid; r jsonb; v_code text; v_oid uuid; v_tok text; v_doc uuid; v_ver uuid; v_bal integer;
  v_items jsonb := jsonb_build_array(jsonb_build_object('product_id', (select id from zil.products where 'screen_print' = any (available_methods) order by name limit 1), 'color', 'Black',
    'sizes', '{"M":12,"L":12}'::jsonb, 'quantity', 24, 'print_method', 'screen_print', 'locations', '["front"]'::jsonb, 'garment_unit_cents', 800, 'decoration_unit_cents', 450,
    'unit_cents', 1250, 'setup_cents', 10000, 'line_total_cents', 40000));
  v_addr jsonb := '{"line1":"2 Test Ave","city":"Toronto","province":"ON","postal_code":"m5v 2t6"}'::jsonb;
begin
  -- invoices desk
  b0 := jsonb_array_length(app.invoices_desk(fin) -> 'rows'); o0 := jsonb_array_length(app.invoices_desk(fin, '{"show":"paid"}') -> 'rows'); ow0 := (app.invoices_desk(fin) ->> 'owing_count')::int;
  r := app.order_create(jsonb_build_object('name', 'Ivy Invoice', 'email', 'ivy.gap@example.test', 'phone', '647-555-0111', 'speed_tier', 'standard', 'shipping_address', v_addr, 'items', v_items));
  v_oid := (r ->> 'id')::uuid;
  perform test.eq('a new order is not an invoice yet', jsonb_array_length(app.invoices_desk(fin) -> 'rows'), b0);
  update zil.orders set status = 'paid', paid_cents = total_cents / 2, paid_at = now() where id = v_oid;
  perform test.eq('a part paid order is on the desk', jsonb_array_length(app.invoices_desk(fin) -> 'rows'), b0 + 1);
  perform test.eq('with what is owed', (app.invoices_desk(fin, '{"q":"ivy.gap","show":"owing"}') -> 'rows' -> 0 ->> 'balance_cents')::bigint, (select total_cents - total_cents / 2 from zil.orders where id = v_oid));
  perform test.eq('the owing tile counts it', (app.invoices_desk(fin) ->> 'owing_count')::int, ow0 + 1);
  perform test.eq('the search finds it by email', jsonb_array_length(app.invoices_desk(fin, '{"q":"ivy.gap"}') -> 'rows'), 1);
  perform test.eq('and finds nothing for a stranger', jsonb_array_length(app.invoices_desk(fin, '{"q":"nobody-here"}') -> 'rows'), 0);
  perform test.eq('paid view leaves it out', jsonb_array_length(app.invoices_desk(fin, '{"show":"paid"}') -> 'rows'), o0);
  perform test.throws('production cannot read the desk', format($q$select app.invoices_desk(%L)$q$, prod), 'Admin, Finance');
  perform test.eq('the door serves it', jsonb_array_length(app.door(adm, 'aal2', 'staff_read', 'invoices', '{}') -> 'rows'), b0 + 1);

  -- referral
  insert into zil.customers (email, name) values ('ref.a@example.test', 'Ann Referrer') returning id into ra;
  r := app.customer_referral(ra); v_code := r ->> 'code';
  perform test.ok('a code is made', v_code ~ '^ZF[A-Z0-9]{8}$');
  perform test.eq('and kept on the second ask', app.customer_referral(ra) ->> 'code', v_code);
  perform test.eq('a friend code takes the set amount off', (app.promo_check(v_code, 40000, 'ref.b@example.test') ->> 'discount_cents')::bigint, 1000);
  perform test.eq('not for the person who owns it', (app.promo_check(v_code, 40000, 'ref.a@example.test') ->> 'ok')::boolean, false);
  perform test.eq('not for a tiny order', (app.promo_check(v_code, 1000, 'ref.b@example.test') ->> 'ok')::boolean, false);
  perform test.eq('not for someone who already ordered', (app.promo_check(v_code, 40000, 'ivy.gap@example.test') ->> 'ok')::boolean, false);
  perform test.eq('an unknown friend code is not valid', (app.promo_check('ZFNOSUCH12', 40000, 'ref.b@example.test') ->> 'ok')::boolean, false);
  r := app.order_create(jsonb_build_object('name', 'Ben Friend', 'email', 'ref.b@example.test', 'phone', '647-555-0112', 'speed_tier', 'standard', 'shipping_address', v_addr, 'items', v_items, 'promo_code', v_code));
  v_oid := (r ->> 'id')::uuid; v_tok := r ->> 'token';
  perform test.eq('the order carries the discount', (select discount_cents from zil.orders where id = v_oid), 1000::bigint);
  perform app.promo_use(v_code, v_oid);
  perform test.eq('the referral is recorded once', (select count(*)::int from zil.customer_referrals where order_id = v_oid), 1);
  perform app.promo_use(v_code, v_oid);
  perform test.eq('and not twice', (select count(*)::int from zil.customer_referrals where order_id = v_oid), 1);
  perform test.eq('nothing is paid before delivery', app.rewards_balance(ra), 0);
  update zil.orders set status = 'paid', paid_cents = total_cents, paid_at = now() where id = v_oid;
  update zil.orders set status = 'in_production' where id = v_oid;
  update zil.orders set status = 'shipped' where id = v_oid;
  update zil.orders set status = 'delivered' where id = v_oid;
  perform test.eq('delivery pays the referrer in points', app.rewards_balance(ra), 500);
  perform test.ok('and the referrer is emailed', exists (select 1 from zil.email_jobs where template = 'customer_rewards_referral' and to_address = 'ref.a@example.test'));
  perform test.eq('the code page counts it', (app.customer_referral(ra) ->> 'earned_points')::int, 500);
  perform test.eq('the friend now cannot use a friend code again', (app.promo_check(v_code, 40000, 'ref.b@example.test') ->> 'ok')::boolean, false);

  -- company documents
  r := app.company_document_save(adm, jsonb_build_object('title', 'Certificate of insurance', 'kind', 'insurance', 'expires_on', to_char((now() at time zone 'America/Toronto')::date + 7, 'YYYY-MM-DD')));
  v_doc := (r ->> 'id')::uuid;
  perform test.throws('a short title is refused', format($q$select app.company_document_save(%L, '{"title":"x","kind":"other"}')$q$, adm), 'Check the title');
  perform test.throws('Finance cannot keep company documents', format($q$select app.company_document_save(%L, '{"title":"Lease","kind":"lease"}')$q$, fin), 'Admins');
  perform test.eq('a document starts with no file', (app.company_documents_desk(adm) -> 'rows' -> 0 ->> 'version')::int, 0);
  perform app.company_document_file_add(adm, jsonb_build_object('document', v_doc, 'key', 'company-documents/2026/12/' || gen_random_uuid() || '.pdf', 'content_type', 'application/pdf', 'size', 1234, 'sha256', repeat('a', 64), 'note', 'First copy'));
  perform app.company_document_file_add(adm, jsonb_build_object('document', v_doc, 'key', 'company-documents/2026/12/' || gen_random_uuid() || '.pdf', 'content_type', 'application/pdf', 'size', 2345, 'sha256', repeat('b', 64)));
  perform test.eq('each file is a new version', (app.company_documents_desk(adm) -> 'rows' -> 0 ->> 'version')::int, 2);
  perform test.eq('the first stays in the history', jsonb_array_length(app.company_documents_desk(adm) -> 'rows' -> 0 -> 'history'), 2);
  v_ver := (app.company_documents_desk(adm) -> 'rows' -> 0 -> 'current' ->> 'id')::uuid;
  perform test.ok('the file key is readable by an Admin', (app.company_document_file(adm, jsonb_build_object('id', v_ver)) ->> 'key') like 'company-documents/%');
  perform test.throws('and by nobody else', format($q$select app.company_document_file(%L, jsonb_build_object('id', %L))$q$, fin, v_ver), 'Admins');
  perform test.throws('a bad key is refused', format($q$select app.company_document_file_add(%L, jsonb_build_object('document', %L, 'key', '../x.pdf', 'content_type', 'application/pdf', 'size', 5, 'sha256', repeat('c', 64)))$q$, adm, v_doc));
  perform app.company_documents_job();
  perform test.eq('no alert 7 days out was missed', (select count(*)::int from app.alert where code = 'company_document_due' and staff_id = adm), 1);
  perform app.company_documents_job();
  perform test.ok('the staff email is sent once a day', (select count(*) from zil.email_jobs where template = 'staff_company_document_due') = 1);
  perform app.company_document_save(adm, jsonb_build_object('id', v_doc, 'title', 'Certificate of insurance', 'kind', 'insurance', 'archived', 'true'));
  perform test.eq('an archived document is marked', (app.company_documents_desk(adm) -> 'rows' -> 0 ->> 'archived')::boolean, true);
end $$;
select test.eq('a browser role cannot read the company documents', has_function_privilege('anon', 'app.company_documents_desk(uuid)', 'execute') or has_table_privilege('anon', 'zil.company_documents', 'select'), false);
select test.eq('or the referral codes', has_table_privilege('authenticated', 'zil.customer_referral_codes', 'select'), false);
