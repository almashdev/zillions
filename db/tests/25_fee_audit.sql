select test.suite('25 fee audit');
do $$
declare
  pid uuid := (select id from zil.products where sanmar_style = 'DT6000'); fin uuid := test.mk_staff('Fin Fees', 'finance');
  o jsonb; oid uuid; a jsonb; v_month date := date_trunc('month', now() at time zone 'America/Toronto')::date; v_items jsonb;
begin
  v_items := jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Grey', 'sizes', '{"M":4}'::jsonb, 'quantity', 4, 'print_method', 'dtg', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 6000));
  o := app.order_create(jsonb_build_object('name', 'Fay Fees', 'email', 'fay.fees@example.test', 'speed_tier', 'standard', 'items', v_items,
    'shipping_address', '{"line1":"1 Fee St","city":"Toronto","province":"ON","postal_code":"M5V 2T6"}'::jsonb));
  oid := (o ->> 'id')::uuid;
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_fees_1', 'type', 'checkout.session.completed', 'reference', oid, 'payment_intent', 'pi_fees_1', 'amount_cents', (o ->> 'total_cents')::bigint));
  a := app.fee_audit(v_month);
  perform test.ok('an order priced by the rules is not listed', (a ->> 'orders_checked')::integer >= 1 and not exists (select 1 from jsonb_array_elements(a -> 'problems') x where x ->> 'ref' = o ->> 'number'));
  -- a wrong tax is listed (the order is changed here only to test the check)
  alter table zil.orders disable trigger user;
  update zil.orders set tax_cents = tax_cents + 50, total_cents = total_cents + 50 where id = oid;
  alter table zil.orders enable trigger user;
  a := app.fee_audit(v_month);
  perform test.ok('a tax that does not match the province is listed', exists (select 1 from jsonb_array_elements(a -> 'problems') x where x ->> 'kind' = 'tax' and x ->> 'ref' = o ->> 'number'));
  perform test.ok('the deploy line names it by reference', app.fee_audit_report() like '%tax ' || (o ->> 'number') || '%');
  perform test.ok('and never a name', app.fee_audit_report() not like '%Fay%');
  insert into zil.payout_files (name) values ('fees file');
  insert into zil.payout_lines (balance_txn, file_id, paid_out_on, category, gross_cents, fee_cents, net_cents, intent_ref)
  values ('txn_fees_1', (select id from zil.payout_files where name = 'fees file'), (now() at time zone 'America/Toronto')::date, 'charge', 10000, 900, 9100, 'pi_fees_1');
  perform test.ok('a card fee above the expected rate is listed', exists (select 1 from jsonb_array_elements(app.fee_audit(v_month) -> 'problems') x where x ->> 'kind' = 'card_fee' and x ->> 'ref' = 'pi_fees_1'));
  perform test.ok('Money shows the fee check', (app.door(fin, 'aal2', 'staff_read', 'money', '{}') -> 'fee_check' -> 'problems') is not null);
end $$;
