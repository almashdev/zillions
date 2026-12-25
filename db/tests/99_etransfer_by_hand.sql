-- e-Transfers accepted by hand (0131, REQ-047)
do $$
declare
  pid uuid := (select id from zil.products where sanmar_style = 'PC61'); fin uuid := test.mk_staff('Ina Hand', 'finance'); prod uuid := test.mk_staff('Pru Hand', 'production');
  p jsonb; o jsonb; o2 jsonb; oid uuid; tok text; ans text; src text; r jsonb;
begin
  p := jsonb_build_object('name', 'Hana Byhand', 'email', 'hana@example.test', 'speed_tier', 'standard',
    'shipping_address', '{"line1":"9 Pay St","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'White', 'sizes', '{"M":4}'::jsonb, 'quantity', 4, 'print_method', 'dtg', 'locations', '["front"]'::jsonb, 'specs', '{"print_size":"medium"}'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 6000)));
  o := app.order_create(p); oid := (o ->> 'id')::uuid; tok := o ->> 'token'; src := 'etransfer_in:' || oid;
  ans := app.order_pay_facts(tok) ->> 'etransfer_answer';
  perform test.ok('the order page gives an answer a bank accepts', ans ~ '^Z[0-9A-F]{7}$' and ans = app.order_pay_facts(tok) ->> 'etransfer_answer');
  o2 := app.order_create(jsonb_set(p, '{email}', '"hana2@example.test"'));
  perform test.ok('another order has another answer', app.order_pay_facts(o2 ->> 'token') ->> 'etransfer_answer' <> ans);
  perform app.order_etransfer_tell(oid);
  perform test.ok('no email carries the answer', not exists (select 1 from zil.email_jobs where vars::text like '%' || ans || '%'));

  -- who reads it
  perform test.eq('Finance reads the answer on the order', app.door(fin, 'aal2', 'staff_read', 'order', jsonb_build_object('id', oid)) ->> 'etransfer_answer', ans);
  perform test.ok('Production does not', app.door(prod, 'aal2', 'staff_read', 'order', jsonb_build_object('id', oid)) ->> 'etransfer_answer' is null);
  perform test.ok('nor does an agent', not app._agent_view('order', jsonb_build_object('etransfer_answer', ans)) ? 'etransfer_answer');

  -- the To do
  update zil.orders set created_at = now() - interval '3 days' where id = oid;
  perform app.orders_unpaid_remind();
  perform test.ok('nothing seen after two days: a To do to look for it', (select title like 'Look for an e-Transfer%' and role = 'finance' from app.todo where source = src and done_at is null));
  perform app.order_etransfer_sent(tok, ' blue dog '); perform app.order_etransfer_sent(tok);
  perform test.ok('said to be sent: the same To do says accept it', (select count(*) = 1 and bool_and(title like 'Accept the e-Transfer%' and url like '/staff/orders/' || oid || '%') from app.todo where source = src and done_at is null));
  perform test.eq('the answer the buyer typed is the one Finance reads', app.door(fin, 'aal2', 'staff_read', 'order', jsonb_build_object('id', oid)) ->> 'etransfer_answer', 'blue dog');
  perform test.throws('a very long answer is refused', format('select app.order_etransfer_sent(%L, %L)', tok, repeat('x', 61)), 'too long');
  perform test.eq('saying it was sent does not pay the order', (select status from zil.orders where id = oid), 'new');

  -- a part, then the rest
  perform test.throws('no payment without the tick', format('select app.door(%L, ''aal2'', ''staff_do'', ''order_payment'', %L)', fin, jsonb_build_object('id', oid, 'do', 'payment', 'amount', '10.00', 'reference', 'HAND-0')), 'money is in the bank');
  perform app.door(fin, 'aal2', 'staff_do', 'order_payment', jsonb_build_object('id', oid, 'accepted', 'on', 'do', 'payment', 'amount', '10.00', 'reference', 'HAND-1'));
  perform test.ok('money recorded closes the To do and drops the typed answer', not exists (select 1 from app.todo where source = src and done_at is null) and (select etransfer_answer is null from zil.orders where id = oid));
  update zil.payments set at = now() - interval '1 minute' where order_id = oid;
  update zil.order_events set at = now() - interval '2 minutes' where order_id = oid;
  perform app.order_etransfer_sent(tok);
  perform test.eq('the second part has its own To do', (select count(*) from app.todo where source = src and done_at is null), 1::bigint);
  perform app.door(fin, 'aal2', 'staff_do', 'order_payment', jsonb_build_object('id', oid, 'accepted', 'on', 'do', 'payment', 'amount', ((select total_cents - paid_cents from zil.orders where id = oid) / 100.0)::numeric(10,2)::text, 'reference', 'HAND-2'));
  perform test.ok('paid in full closes it', (select status from zil.orders where id = oid) = 'paid' and not exists (select 1 from app.todo where source = src and done_at is null));
  perform test.ok('a paid order shows no answer', app.door(fin, 'aal2', 'staff_read', 'order', jsonb_build_object('id', oid)) ->> 'etransfer_answer' is null);

  -- an order that ends without money
  perform app.order_etransfer_todo((select x from zil.orders x where id = (o2 ->> 'id')::uuid), false);
  perform app.order_cancel_unpaid(o2 ->> 'token');
  perform test.ok('a cancelled order closes its To do', not exists (select 1 from app.todo where source = 'etransfer_in:' || (o2 ->> 'id') and done_at is null));
  perform test.ok('the new functions are for the server only', not has_function_privilege('anon', 'app.order_etransfer_sent(text,text)', 'execute') and not has_function_privilege('service_role', 'app.order_answer(zil.orders)', 'execute'));
end $$;
