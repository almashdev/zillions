select test.suite('04 orders');
do $$
declare
  pid uuid := (select id from zil.products where 'screen_print' = any (available_methods) order by name limit 1);
  base jsonb; o jsonb; o2 jsonb; r jsonb; oid uuid; s uuid := test.mk_staff('Pat', 'production'); n bigint;
begin
  base := jsonb_build_object('name', 'Ora Test', 'email', 'Ora@Example.test', 'phone', '647-555-0102', 'speed_tier', 'standard',
    'shipping_address', '{"line1":"2 Test Ave","city":"Toronto","province":"ON","postal_code":"m5v 2t6"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Black', 'sizes', '{"M":12,"L":12}'::jsonb, 'quantity', 24, 'print_method', 'screen_print', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 450, 'unit_cents', 1250, 'setup_cents', 10000, 'line_total_cents', 40000)));
  o := app.order_create(base); oid := (o ->> 'id')::uuid;
  perform test.eq('subtotal is the sum of the lines', (o ->> 'subtotal_cents')::bigint, 40000::bigint);
  perform test.eq('shipping is the flat rate under the free threshold', (o ->> 'shipping_cents')::bigint, 2500::bigint);
  perform test.eq('Ontario tax is 13% of goods plus shipping', (o ->> 'tax_cents')::bigint, 5525::bigint);
  perform test.eq('total', (o ->> 'total_cents')::bigint, 48025::bigint);
  perform test.ok('order number has the prefix', o ->> 'number' like 'Z-%');
  perform test.ok('token is long and random', length(o ->> 'token') >= 48);
  perform test.eq('email is stored in lower case', o ->> 'customer_email', 'ora@example.test');
  perform test.eq('postal code is tidied', o #>> '{shipping_address,postal_code}', 'M5V 2T6');
  perform test.eq('Alberta charges 5%', (app.order_totals(100000, 0, 'AB') ->> 'tax_cents')::bigint, 5000::bigint);
  perform test.eq('free shipping from the threshold', (app.order_totals(50000, 0, 'ON') ->> 'shipping_cents')::bigint, 0::bigint);
  perform test.eq('provincial sales tax is off until registered (BC is 5%)', (app.order_totals(100000, 0, 'BC') ->> 'tax_rate_bps')::int, 500);
  perform test.throws('a line whose total does not add up is refused', format('select app.order_create(%L)', jsonb_set(base, '{items,0,line_total_cents}', '100')), 'price');
  perform test.throws('sizes must add up to the quantity', format('select app.order_create(%L)', jsonb_set(base, '{items,0,sizes}', '{"M":1}')), 'sizes');
  perform test.throws('an empty cart is refused', format('select app.order_create(%L)', jsonb_set(base, '{items}', '[]')), 'empty');
  perform test.throws('a province outside the list is refused', format('select app.order_create(%L)', jsonb_set(base, '{shipping_address,province}', '"NY"')), 'Canada');
  perform test.throws('a bad postal code is refused', format('select app.order_create(%L)', jsonb_set(base, '{shipping_address,postal_code}', '"90210"')), 'postal');
  perform test.throws('an unknown product is refused', format('select app.order_create(%L)', jsonb_set(base, '{items,0,product_id}', to_jsonb(gen_random_uuid()))), 'no longer');
  perform test.throws('a quantity over the limit is refused', format('select app.order_create(%L)', jsonb_set(jsonb_set(jsonb_set(base, '{items,0,quantity}', '20000'), '{items,0,sizes}', '{"M":20000}'), '{items,0,line_total_cents}', '25010000')), 'quantity');

  perform test.eq('a product is found by its slug', app.product_get((select slug from zil.products where id = pid)) #>> '{product,id}', pid::text);
  perform test.eq('and by its id', app.product_get(pid::text) #>> '{product,id}', pid::text);
  perform test.ok('an unknown product is null', app.product_get('no-such-product') is null);
  perform test.ok('the catalogue filters by type and method', (app.products_list('{"type":"hoodie","method":"embroidery"}') ->> 'total')::int >= 1 and (app.products_list('{"q":"zzzz"}') ->> 'total')::int = 0);

  -- payment: wrong amount, then right amount, then the same event again
  r := app.stripe_event_apply(jsonb_build_object('id', 'evt_bad', 'type', 'checkout.session.completed', 'reference', oid, 'amount_cents', 100));
  perform test.eq('a payment of the wrong amount does not mark the order paid', r ->> 'reason', 'amount_mismatch');
  r := app.stripe_event_apply(jsonb_build_object('id', 'evt_1', 'type', 'checkout.session.completed', 'reference', oid, 'amount_cents', 48025, 'payment_intent', 'pi_test_1'));
  perform test.eq('the paid event is applied', (r ->> 'applied')::boolean, true);
  perform test.eq('order is paid', (select status from zil.orders where id = oid), 'paid');
  r := app.stripe_event_apply(jsonb_build_object('id', 'evt_1', 'type', 'checkout.session.completed', 'reference', oid, 'amount_cents', 48025));
  perform test.eq('the same event again does nothing', r ->> 'reason', 'seen');
  perform test.eq('one payment row', (select count(*) from zil.payments where order_id = oid), 1::bigint);
  perform test.eq('receipt email is queued once', (select count(*) from zil.email_jobs where template = 'customer_payment_receipt' and to_address = 'ora@example.test'), 1::bigint);
  perform test.eq('confirmation email is queued', (select count(*) from zil.email_jobs where template = 'customer_order_confirmed'), 1::bigint);
  perform test.eq('staff email is queued to the team inbox', (select to_address from zil.email_jobs where template = 'staff_order_paid'), 'team@zillions.ink');
  perform test.eq('order by token', app.order_by_token(o ->> 'token') ->> 'number', o ->> 'number');
  perform test.ok('a short token finds nothing', app.order_by_token('abc') is null);

  -- status flow
  perform test.throws('paid cannot jump to delivered', format('select app.order_status_set(%L, %L, %L)', oid, 'delivered', s), 'cannot go');
  perform test.throws('staff cannot mark an order paid', format('select app.order_status_set(%L, %L, %L)', oid, 'paid', s), 'payment provider');
  update zil.settings set value = value || '{"required_before_production": false}' where key = 'proof';   -- proofs: db/tests/10_proofs.sql
  perform app.order_status_set(oid, 'in_production', s);
  update zil.settings set value = value || '{"required_before_production": true}' where key = 'proof';
  perform app.order_status_set(oid, 'shipped', s, null, 'TRACK123');
  perform test.eq('tracking is saved', (select tracking from zil.orders where id = oid), 'TRACK123');
  perform app.order_status_set(oid, 'delivered', s);
  perform test.eq('events are recorded', (select count(*) from zil.order_events where order_id = oid and kind = 'status'), 3::bigint);
  r := app.stripe_event_apply(jsonb_build_object('id', 'evt_r', 'type', 'charge.refunded', 'payment_intent', 'pi_test_1', 'amount_cents', 48025));
  perform test.eq('a full refund moves the order to refunded', (select status from zil.orders where id = oid), 'refunded');
  -- 0026: each step after payment emails the customer once, in the order's own words
  perform test.eq('production, shipped, delivered and refunded each email the customer once',
    (select string_agg(template, ',' order by template) from zil.email_jobs where to_address = 'ora@example.test' and template in ('customer_order_in_production', 'customer_order_shipped', 'customer_order_delivered', 'customer_order_refunded')),
    'customer_order_delivered,customer_order_in_production,customer_order_refunded,customer_order_shipped');
  perform test.eq('the shipped email carries the tracking number', (select vars ->> 'tracking' from zil.email_jobs where template = 'customer_order_shipped' and to_address = 'ora@example.test'), 'TRACK123');

  -- failed payment emails
  o2 := app.order_create(base);
  r := app.stripe_event_apply(jsonb_build_object('id', 'evt_f', 'type', 'payment_intent.payment_failed', 'reference', o2 ->> 'id', 'reason', 'Your card was declined.'));
  perform test.eq('payment failed email is queued', (select count(*) from zil.email_jobs where template = 'customer_payment_failed'), 1::bigint);
  perform test.eq('the order stays new', (select status from zil.orders where id = (o2 ->> 'id')::uuid), 'new');

  -- promo code
  insert into zil.promo_codes (code, percent_bps, max_discount_cents, expires_at) values ('ZTEST10A', 1000, 7500, now() + interval '1 day');
  o2 := app.order_create(base || '{"promo_code":"ztest10a"}');
  perform test.eq('10% off the subtotal', (o2 ->> 'discount_cents')::bigint, 4000::bigint);
  perform test.eq('tax is on the discounted amount', (o2 ->> 'tax_cents')::bigint, round((40000 - 4000 + 2500) * 0.13)::bigint);
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_p', 'type', 'checkout.session.completed', 'reference', o2 ->> 'id', 'amount_cents', (o2 ->> 'total_cents')::bigint));
  perform test.ok('the code is used once the order is paid', (select used_at is not null from zil.promo_codes where code = 'ZTEST10A'));
  perform test.throws('a used code is refused', format('select app.order_create(%L)', base || '{"promo_code":"ZTEST10A"}'), 'already used');
  perform test.throws('an unknown code is refused', format('select app.order_create(%L)', base || '{"promo_code":"NOPE1234"}'), 'not valid');

  -- email queue to outbox
  select count(*) into n from zil.email_jobs where rendered_at is null;
  perform test.ok('jobs wait to be rendered', jsonb_array_length(app.email_jobs_take(100)) = n and n > 0);
  r := app.email_job_done((select id from zil.email_jobs where template = 'customer_payment_receipt' limit 1), 'Your receipt', '<p>hi</p>', 'hi');
  perform test.eq('a rendered job lands in the outbox', (select count(*) from app.notification_outbox where subject = 'Your receipt'), 1::bigint);
  perform app.outbox_result((r ->> 'outbox_id')::uuid, 'sent', 'ses', 'm-1');
  perform test.eq('a sent row is marked', (select status from app.notification_outbox where id = (r ->> 'outbox_id')::uuid), 'sent');
end $$;
