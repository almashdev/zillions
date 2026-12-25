-- Promos for holidays and events (0133, REQ-009): planned ahead, one paid order a person, never ended for the others.
do $$
declare adm uuid := test.mk_staff('Ada Promo', 'admin'); sal uuid := test.mk_staff('Sy Promo', 'sales'); fin uuid := test.mk_staff('Fi Promo', 'finance'); v_today date := app.promo_today(); r jsonb; a jsonb; b jsonb; a2 jsonb; a3 jsonb; pid text; p jsonb; prod uuid;
begin
  p := jsonb_build_object('code', 'boxing 15', 'headline', 'Boxing Week', 'percent', '15', 'min_order', '100', 'starts_on', v_today + 2, 'ends_on', v_today + 5);
  perform test.throws('Sales plans no promo', format('select app.door(%L, ''aal2'', ''admin_do'', ''promo_save'', %L)', sal, p));
  perform test.throws('no more than 25 percent', format('select app.door(%L, ''aal2'', ''admin_do'', ''promo_save'', %L)', adm, p || '{"percent": "40"}'), '5 to 25');
  perform test.throws('friend codes stay apart', format('select app.door(%L, ''aal2'', ''admin_do'', ''promo_save'', %L)', adm, p || '{"code": "ZFBOXING"}'), 'friend codes');
  perform test.throws('the days are in order', format('select app.door(%L, ''aal2'', ''admin_do'', ''promo_save'', %L)', adm, p || jsonb_build_object('ends_on', v_today + 1)), 'before the first');
  pid := app.door(adm, 'aal2', 'admin_do', 'promo_save', p) ->> 'id';
  perform test.throws('a code is planned once', format('select app.door(%L, ''aal2'', ''admin_do'', ''promo_save'', %L)', adm, p), 'used before');
  perform test.ok('a planned promo is not on the site yet', app.settings_public() -> 'promo' = 'null'::jsonb and app.promo_check('BOXING15', 50000) ->> 'message' like 'That code starts on%');
  update zil.promos set starts_on = v_today where id = pid::uuid;
  perform test.eq('on its first day the site shows it', app.settings_public() #>> '{promo,code}', 'BOXING15');
  perform test.eq('15 percent off', (app.promo_check('boxing15', 50000) ->> 'discount_cents')::bigint, 7500::bigint);
  perform test.ok('a small order is told the minimum', app.promo_check('BOXING15', 5000) ->> 'message' like '%$100.00 or more%');

  select id into prod from zil.products where sanmar_style = 'PC61';
  p := jsonb_build_object('name', 'Pam', 'email', 'pam@example.test', 'promo_code', 'boxing15', 'speed_tier', 'standard', 'shipping_address', '{"line1": "1 A St", "city": "Ottawa", "province": "ON", "postal_code": "K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', prod, 'color', 'White', 'sizes', '{"M": 20}'::jsonb, 'quantity', 20, 'print_method', 'dtg', 'locations', '["front"]'::jsonb, 'specs', '{"print_size":"medium"}'::jsonb, 'garment_unit_cents', 1000, 'decoration_unit_cents', 1000, 'setup_cents', 0, 'unit_cents', 2000, 'line_total_cents', 40000)));
  a := app.order_create(p); a2 := app.order_create(p); a3 := app.order_create(p || '{"email": "pam+two@example.test"}'); b := app.order_create(p || '{"email": "bob@example.test", "name": "Bob"}');
  perform test.eq('the order carries the discount', (a ->> 'discount_cents')::bigint, 6000::bigint);
  perform app.order_settled((a ->> 'id')::uuid, (a ->> 'total_cents')::bigint, 'etransfer', 'PROMO-1');
  perform test.eq('another person keeps the code on an unpaid order', (select promo_code from zil.orders where id = (b ->> 'id')::uuid), 'BOXING15');
  perform test.ok('the same person''s other unpaid order goes back to the full price', (select promo_code is null and discount_cents = 0 from zil.orders where id = (a2 ->> 'id')::uuid));
  perform test.ok('also when that order has another spelling of the address', (select promo_code is null and discount_cents = 0 from zil.orders where id = (a3 ->> 'id')::uuid));
  perform test.ok('once for each person, also with another spelling', app.promo_check('BOXING15', 50000, 'PAM+again@example.test') ->> 'message' like 'You used that code%' and (app.promo_check('BOXING15', 50000, 'new@example.test') ->> 'ok')::boolean);
  -- a part of Bob's order: his code stays, and Pam's next order is untouched
  perform app.door(fin, 'aal2', 'staff_do', 'order_payment', jsonb_build_object('id', b ->> 'id', 'amount', '10', 'reference', 'PROMO-2', 'accepted', 'on'));
  perform test.ok('a part paid uses it for that person', app.promo_check('BOXING15', 50000, 'bob@example.test') ->> 'message' like 'You used that code%');
  r := app.door(adm, 'aal2', 'admin_read', 'promos') -> 0;
  perform test.ok('Admin sees what it brought', r ->> 'state' = 'on' and (r ->> 'orders')::integer = 1 and (r ->> 'given_cents')::bigint = 6000);
  perform app.door(adm, 'aal2', 'admin_do', 'promo_save', jsonb_build_object('what', 'end', 'id', pid));
  perform test.ok('ended: off the site, and an unpaid order keeps its price', app.settings_public() -> 'promo' = 'null'::jsonb and app.promo_check('BOXING15', 50000) ->> 'message' like 'That code ended%' and (select discount_cents from zil.orders where id = (b ->> 'id')::uuid) = 6000);
  perform test.throws('it cannot end twice', format('select app.door(%L, ''aal2'', ''admin_do'', ''promo_save'', %L)', adm, jsonb_build_object('what', 'end', 'id', pid)), 'over already');
end $$;
