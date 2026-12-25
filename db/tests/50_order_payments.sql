select test.suite('50 order payments');
do $$
declare
  pid uuid := (select id from zil.products where sanmar_style = 'DT6000');
  fin uuid := test.mk_staff('Fin Pay', 'finance'); sal uuid := test.mk_staff('Sal Pay', 'sales'); pro uuid := test.mk_staff('Pia Pay', 'production');
  o jsonb; o2 jsonb; oid uuid; oid2 uuid; r jsonb; base jsonb; tot bigint; v_ev text := 'evt_op_';
begin
  base := jsonb_build_object('name', 'Eva Transfer', 'email', 'eva@example.test', 'speed_tier', 'standard',
    'shipping_address', '{"line1":"1 Pay St","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Grey', 'sizes', '{"M":40}'::jsonb, 'quantity', 40, 'print_method', 'dtg', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 60000)));

  -- an unpaid order says how to pay it; a paid one does not
  o := app.order_create(base); oid := (o ->> 'id')::uuid; tot := (o ->> 'total_cents')::bigint;
  r := app.order_pay_facts(o ->> 'token');
  perform test.eq('an unpaid order says what it owes', (r ->> 'balance_cents')::bigint, tot);
  perform test.ok('and where the e-Transfer goes', nullif(r ->> 'etransfer_email', '') is not null);
  perform test.ok('a wrong token says nothing', app.order_pay_facts('short') is null and app.order_pay_facts(repeat('0', 48)) is null);

  -- Finance records an e-Transfer, in parts
  perform test.throws('Sales cannot record money', format('select app.door(%L, ''aal2'', ''staff_do'', ''order_payment'', %L)', sal, jsonb_build_object('id', oid, 'accepted', 'on', 'amount', '10', 'reference', 'CA111')), 'Finance and Admin');
  perform test.throws('an amount is dollars', format('select app.door(%L, ''aal2'', ''staff_do'', ''order_payment'', %L)', fin, jsonb_build_object('id', oid, 'accepted', 'on', 'amount', '-5', 'reference', 'CA111')), 'in dollars');
  perform test.throws('a reference is needed', format('select app.door(%L, ''aal2'', ''staff_do'', ''order_payment'', %L)', fin, jsonb_build_object('id', oid, 'accepted', 'on', 'amount', '5', 'reference', '')), 'reference');
  perform test.throws('never more than it owes', format('select app.door(%L, ''aal2'', ''staff_do'', ''order_payment'', %L)', fin, jsonb_build_object('id', oid, 'accepted', 'on', 'amount', '99999', 'reference', 'CA111')), 'owes');
  r := app.door(fin, 'aal2', 'staff_do', 'order_payment', jsonb_build_object('id', oid, 'accepted', 'on', 'amount', '100', 'reference', 'CA 111'));
  perform test.eq('a part leaves the order waiting', r ->> 'status', 'new');
  perform test.eq('for the rest', (app.order_pay_facts(o ->> 'token') ->> 'balance_cents')::bigint, tot - 10000);
  perform test.throws('one e-Transfer is recorded once', format('select app.door(%L, ''aal2'', ''staff_do'', ''order_payment'', %L)', fin, jsonb_build_object('id', oid, 'accepted', 'on', 'amount', '100', 'reference', 'ca111')), 'already recorded');
  -- a part sent back is owed again
  r := app.door(fin, 'aal2', 'staff_do', 'order_payment', jsonb_build_object('id', oid, 'do', 'refund', 'amount', '40', 'reference', 'OUT0'));
  perform test.ok('a part given back is owed again', r ->> 'status' = 'new' and (app.order_pay_facts(o ->> 'token') ->> 'balance_cents')::bigint = tot - 6000 and (app.order_card(oid) ->> 'due_cents')::bigint = tot - 6000);
  perform app.door(fin, 'aal2', 'staff_do', 'order_payment', jsonb_build_object('id', oid, 'accepted', 'on', 'amount', '40', 'reference', 'CA111B'));
  -- the buyer can say it was sent again for the rest, and Finance hears it each time
  perform app.order_etransfer_sent(o ->> 'token');
  perform test.ok('the rest can be announced', app.order_progress(o ->> 'token') ->> 'etransfer_sent_at' is not null);
  perform test.throws('a part-paid order is not cancelled by its buyer', format('select app.order_cancel_unpaid(%L)', o ->> 'token'), 'is paid');
  -- a card form open for the rest is left behind when the order is paid by e-Transfer
  perform app.order_set_session(oid, 'int_op_old');
  r := app.door(fin, 'aal2', 'staff_do', 'order_payment', jsonb_build_object('id', oid, 'accepted', 'on', 'amount', ((tot - 10000) / 100.0)::numeric(12, 2)::text, 'reference', 'CA112'));
  perform test.eq('the last part pays it', r ->> 'status', 'paid');
  perform test.eq('paid in full', (select paid_cents from zil.orders where id = oid), tot);
  perform test.ok('the customer gets a receipt', exists (select 1 from zil.email_jobs where dedupe_key = 'receipt:' || oid));
  perform test.ok('the shop has a job', exists (select 1 from zil.fulfilment_jobs where order_id = oid));
  r := app.card_forms_due(oid);
  perform test.eq('its card form is due to be closed', r #>> '{0,intent_id}', 'int_op_old');
  perform test.ok('and not kept', not (r #>> '{0,keep}')::boolean);

  -- a card payment that still comes in is not lost: Finance gives it back
  r := app.stripe_event_apply(jsonb_build_object('id', v_ev || '1', 'type', 'payment_intent.succeeded', 'reference', oid, 'payment_intent', 'int_op_old', 'amount_cents', tot));
  perform test.eq('a second payment is an extra payment', r ->> 'reason', 'extra_payment');
  perform test.eq('kept as double', (select reason || amount_cents from zil.extra_payments where stripe_ref = 'int_op_old'), 'double' || tot);
  perform test.eq('the order is still paid once', (select paid_cents from zil.orders where id = oid), tot);
  perform test.eq('Finance has one To do', (select count(*) from app.todo where source like 'extra_payment:%' and object_id = oid::text and done_at is null and role = 'finance'), 1::bigint);
  perform app.stripe_event_apply(jsonb_build_object('id', v_ev || '1b', 'type', 'payment_intent.succeeded', 'reference', oid, 'payment_intent', 'int_op_old', 'amount_cents', tot));
  perform test.eq('told again, still one', (select count(*) from zil.extra_payments where order_id = oid), 1::bigint);
  -- a dispute of the second payment reaches the desk with its order; a payment nobody here has does not (the card account is shared)
  perform app.dispute_event(jsonb_build_object('dispute_id', 'dp_op_old', 'intent_id', 'int_op_old', 'status', 'needs_response', 'amount', tot));
  perform app.dispute_event(jsonb_build_object('dispute_id', 'dp_op_none', 'intent_id', 'int_op_other_site', 'status', 'needs_response', 'amount', 100));
  perform test.ok('a dispute of a second payment is kept with its order, one of another site is not', (select app.dispute_order(d) = oid from app.payment_dispute d where d.dispute_id = 'dp_op_old')
    and not exists (select 1 from app.payment_dispute where dispute_id = 'dp_op_none'));
  perform test.eq('its form is closed', jsonb_array_length(app.card_forms_due(oid)), 0);
  r := app.stripe_event_apply(jsonb_build_object('id', v_ev || '2', 'type', 'charge.refunded', 'payment_intent', 'int_op_old', 'amount_cents', tot));
  perform test.ok('given back: the To do closes and the order keeps its money', (r ->> 'extra')::boolean and not exists (select 1 from app.todo where source like 'extra_payment:%' and object_id = oid::text and done_at is null)
    and (select refunded_cents = 0 from zil.orders where id = oid));

  -- cancelled after payment: Finance is told how much to send back, and records it
  perform app.order_status_set(oid, 'cancelled', pro);
  perform test.eq('the refund to make is a To do', (select count(*) from app.todo where source = 'order_refund:' || oid and done_at is null and title like 'Refund ' || app.money(tot) || ' on %'), 1::bigint);
  perform test.throws('a cancelled order takes no payment', format('select app.door(%L, ''aal2'', ''staff_do'', ''order_payment'', %L)', fin, jsonb_build_object('id', oid, 'accepted', 'on', 'amount', '5', 'reference', 'CA113')), 'cancelled');
  r := app.stripe_event_apply(jsonb_build_object('id', v_ev || '3', 'type', 'payment_intent.succeeded', 'reference', oid, 'payment_intent', 'int_op_late', 'amount_cents', tot));
  perform test.eq('a card payment on a cancelled order is kept to give back', (select reason from zil.extra_payments where stripe_ref = 'int_op_late'), 'cancelled');
  perform test.throws('no more than came in', format('select app.door(%L, ''aal2'', ''staff_do'', ''order_payment'', %L)', fin, jsonb_build_object('id', oid, 'do', 'refund', 'amount', '99999', 'reference', 'OUT1')), 'At most');
  perform app.door(fin, 'aal2', 'staff_do', 'order_payment', jsonb_build_object('id', oid, 'do', 'refund', 'amount', (tot / 100.0)::numeric(12, 2)::text, 'reference', 'OUT1'));
  perform test.eq('refunded in full', (select refunded_cents from zil.orders where id = oid), tot);
  perform test.eq('the To do is done', (select count(*) from app.todo where source = 'order_refund:' || oid and done_at is null), 0::bigint);

  -- a card order: a wrong amount, a refund, a refund the bank sent back
  o2 := app.order_create(base); oid2 := (o2 ->> 'id')::uuid;
  perform app.order_set_session(oid2, 'int_op_card');
  perform test.ok('an open form is not read again at once', not exists (select 1 from jsonb_array_elements(app.card_forms_due(null, 100)) x where x ->> 'intent_id' = 'int_op_card'));
  update zil.card_forms set opened_at = now() - interval '10 minutes' where intent_id = 'int_op_card';
  r := (select x from jsonb_array_elements(app.card_forms_due(null, 100)) x where x ->> 'intent_id' = 'int_op_card');
  perform test.ok('after some minutes it is, and it stays open', (r ->> 'keep')::boolean and (r ->> 'due_cents')::bigint = tot);
  perform test.ok('once per turn', not exists (select 1 from jsonb_array_elements(app.card_forms_due(null, 100)) x where x ->> 'intent_id' = 'int_op_card'));
  r := app.stripe_event_apply(jsonb_build_object('id', v_ev || '4', 'type', 'payment_intent.succeeded', 'reference', oid2, 'payment_intent', 'int_op_wrong', 'amount_cents', 500));
  perform test.eq('a wrong amount does not pay the order', r ->> 'reason', 'amount_mismatch');
  perform test.eq('and is kept to give back', (select reason from zil.extra_payments where stripe_ref = 'int_op_wrong'), 'amount');
  perform app.stripe_event_apply(jsonb_build_object('id', v_ev || '5', 'type', 'payment_intent.succeeded', 'reference', oid2, 'payment_intent', 'int_op_card', 'amount_cents', tot));
  perform test.eq('the right one pays it', (select status from zil.orders where id = oid2), 'paid');
  perform test.eq('a declined card after that changes nothing', app.stripe_event_apply(jsonb_build_object('id', v_ev || '6', 'type', 'payment_intent.payment_failed', 'reference', oid2, 'reason', 'Declined')) ->> 'reason', 'not_waiting');
  perform app.stripe_event_apply(jsonb_build_object('id', v_ev || '7', 'type', 'charge.refunded', 'payment_intent', 'int_op_card', 'amount_cents', 1000));
  perform test.eq('a card refund is on the order', (select refunded_cents from zil.orders where id = oid2), 1000::bigint);
  r := app.stripe_event_apply(jsonb_build_object('id', v_ev || '8', 'type', 'charge.refunded', 'payment_intent', 'int_op_card', 'amount_cents', 0));
  perform test.eq('a refund the bank sent back is seen', r ->> 'reason', 'refund_failed');
  perform test.eq('and Finance sends it again', (select count(*) from app.todo where source = 'refund_failed:' || oid2 and done_at is null), 1::bigint);
  perform app.stripe_event_apply(jsonb_build_object('id', v_ev || '9', 'type', 'charge.refunded', 'payment_intent', 'int_op_card', 'amount_cents', 1000));
  perform test.eq('sent again: done, and counted once', (select count(*) from app.todo where source = 'refund_failed:' || oid2 and done_at is null) + (select refunded_cents from zil.orders where id = oid2), 1000::bigint);
  perform test.throws('an order paid by card has no e-Transfer to refund', format('select app.door(%L, ''aal2'', ''staff_do'', ''order_payment'', %L)', fin, jsonb_build_object('id', oid2, 'do', 'refund', 'amount', '5', 'reference', 'OUT2')), 'card account');
  perform test.ok('the new functions are for the server only', not has_function_privilege('anon', 'app.order_pay_facts(text)', 'execute') and not has_function_privilege('service_role', 'app.order_payment(jsonb, uuid)', 'execute')
    and not has_function_privilege('service_role', 'app.order_settled(uuid, bigint, text, text, text, uuid)', 'execute') and not has_table_privilege('service_role', 'zil.extra_payments', 'select'));
end $$;
