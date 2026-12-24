select test.suite('51 code abuse');
do $$
declare
  pid uuid := (select id from zil.products where sanmar_style = 'DT6000');
  a jsonb; b jsonb; r jsonb; base jsonb; cid uuid; v_code text; tid uuid; shop uuid; ptn uuid; tok text; tok2 text; frc text;
begin
  base := jsonb_build_object('name', 'Dee Double', 'email', 'dee.double@example.test', 'phone', '416 555 0141', 'speed_tier', 'standard',
    'shipping_address', '{"line1":"1 Code St","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Grey', 'sizes', '{"M":10}'::jsonb, 'quantity', 10, 'print_method', 'dtg', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 15000)));

  -- a single-use code on two unpaid orders is worth one discount
  insert into zil.promo_codes (code, amount_cents, email, expires_at) values ('ZONCE001', 2000, 'dee.double@example.test', now() + interval '10 days');
  a := app.order_create(base || '{"promo_code":"ZONCE001"}'); b := app.order_create(base || '{"promo_code":"ZONCE001"}');
  cid := (select customer_id from zil.orders where id = (a ->> 'id')::uuid);
  perform app.order_set_session((b ->> 'id')::uuid, 'int_abuse_b');
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_ab_1', 'type', 'payment_intent.succeeded', 'reference', a ->> 'id', 'payment_intent', 'int_abuse_a', 'amount_cents', (a ->> 'total_cents')::bigint));
  perform test.eq('the first order keeps its discount', (select status || discount_cents from zil.orders where id = (a ->> 'id')::uuid), 'paid2000');
  perform test.ok('the second lost it and owes the full price', (select discount_cents = 0 and promo_code is null and total_cents > (b ->> 'total_cents')::bigint and stripe_session_id is null from zil.orders where id = (b ->> 'id')::uuid));
  perform test.eq('its old card form is closed next', (select (x ->> 'keep') from jsonb_array_elements(app.card_forms_due((b ->> 'id')::uuid)) x), 'false');
  perform test.eq('paid at the old price: not paid, Finance gives it back', app.stripe_event_apply(jsonb_build_object('id', 'evt_ab_2', 'type', 'payment_intent.succeeded', 'reference', b ->> 'id', 'payment_intent', 'int_abuse_b', 'amount_cents', (b ->> 'total_cents')::bigint)) ->> 'reason', 'amount_mismatch');

  -- rewards points: given back means off the order
  perform app.rewards_award(cid, 1000, 'Test points', 'test:abuse');
  v_code := app.customer_rewards_redeem(cid, 1000) ->> 'code';
  perform test.ok('the check asks for the email first', app.promo_check(v_code, 15000) ->> 'message' like 'Enter your email%');
  a := app.order_create(base || jsonb_build_object('promo_code', v_code));
  perform test.ok('the code is on the order', (a ->> 'discount_cents')::bigint > 0);
  perform app.customer_rewards_cancel(cid, v_code);
  perform test.eq('the points came back, so the discount is gone', (select discount_cents from zil.orders where id = (a ->> 'id')::uuid), 0::bigint);
  v_code := app.customer_rewards_redeem(cid, 1000) ->> 'code';
  a := app.order_create(base || jsonb_build_object('promo_code', v_code));
  update zil.promo_codes set expires_at = now() - interval '1 minute' where code = v_code;
  perform app.rewards_job();
  perform test.eq('the same when the code ends', (select discount_cents from zil.orders where id = (a ->> 'id')::uuid), 0::bigint);

  -- one mailbox, one person
  perform test.eq('a tag is the same mailbox', app.email_person('Dee.Double+a@Example.test'), 'dee.double@example.test');
  perform test.eq('dots mean nothing at Gmail', app.email_person('d.e.e+x@gmail.com'), 'dee@gmail.com');
  tok := repeat('a1', 32); tok2 := repeat('b2', 32);
  insert into zil.game_plays (token, visitor, kind, prize) values (tok, 'v1', 'wheel', '{"amount_cents": 500}'), (tok2, 'v2', 'wheel', '{"amount_cents": 500}');
  perform test.ok('a game code', (app.game_claim(jsonb_build_object('token', tok, 'email', 'gia.alias@example.test', 'first_name', 'Gia')) ->> 'ok')::boolean);
  perform test.ok('not a second one for a tagged address', not (app.game_claim(jsonb_build_object('token', tok2, 'email', 'gia.alias+2@example.test', 'first_name', 'Gia')) ->> 'ok')::boolean);
  frc := 'ZFABCD2345';
  insert into zil.customer_referral_codes (customer_id, code) values (cid, frc);
  perform test.ok('nobody is their own friend', app.promo_check(frc, 15000, 'dee.double+me@example.test') ->> 'message' like 'You cannot use your own%');

  -- two first orders with a friend code: one discount
  base := base || '{"name":"Fay Friend","email":"fay@example.test"}';
  a := app.order_create(base || jsonb_build_object('promo_code', frc)); b := app.order_create(base || jsonb_build_object('promo_code', frc));
  perform test.ok('a friend saves on a first order', (a ->> 'discount_cents')::bigint > 0);
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_ab_3', 'type', 'payment_intent.succeeded', 'reference', a ->> 'id', 'payment_intent', 'int_abuse_f', 'amount_cents', (a ->> 'total_cents')::bigint));
  perform test.eq('and only on the first', (select discount_cents from zil.orders where id = (b ->> 'id')::uuid), 0::bigint);

  -- a code that covers everything, and a code on a print shop's store
  insert into zil.promo_codes (code, amount_cents, expires_at) values ('ZALLOFIT', 100000, now() + interval '10 days');
  perform test.throws('an online order needs an amount to pay', format('select app.order_create(%L)', jsonb_set(base, '{items,0}', (base #> '{items,0}') || '{"sizes":{"M":40},"quantity":40,"line_total_cents":60000}') || '{"promo_code":"ZALLOFIT"}'), 'covers the whole order');
  insert into zil.print_shops (slug, name, email, status) values ('abuse-press', 'Abuse Press', 'abuse@example.test', 'active') returning id into shop;
  insert into zil.tenants (slug, name, contact_email, print_shop_id) values ('abuse-press', 'Abuse Press', 'abuse@example.test', shop) returning id into tid;
  perform test.throws('a Zillions code is not for a store', format('select app.order_create(%L)', base || jsonb_build_object('promo_code', 'ZALLOFIT', 'tenant_id', tid)), 'cannot be used in this store');

  -- a partner's own order
  insert into zil.partners (code, name, email, commission_pct, portal_sha256) values ('selfie', 'Sel Fie', 'sel@example.test', 10, encode(sha256('selfie'::bytea), 'hex')) returning id into ptn;
  a := app.order_create(base || '{"name":"Sel Fie","email":"sel+shop@example.test"}');
  perform app.order_partner_set((a ->> 'id')::uuid, 'selfie');
  perform test.ok('a partner earns nothing on an own order', (select partner_id is null from zil.orders where id = (a ->> 'id')::uuid));

  -- an account is changed only by its owner
  perform test.ok('paying does not prove an address', (select not email_verified from zil.customers where id = cid));
  update zil.customers set email_verified = true where id = cid;
  perform app.order_create(base || '{"name":"Somebody Else","email":"dee.double@example.test","phone":"416 555 0199"}');
  perform test.eq('a checkout by a stranger leaves the name and phone', (select name || phone from zil.customers where id = cid), 'Dee Double+14165550141');
end $$;
