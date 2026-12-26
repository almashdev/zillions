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

-- Holiday greetings (0168, REQ-048): the code is a capped promo by email, once a person; points once and outside the tier; the right people only.
create function pg_temp.at(p text) returns timestamptz language sql as $$ select p::timestamp at time zone 'America/Toronto' $$;
do $$
declare v_today date := app.promo_today(); adm uuid := test.mk_staff('Ada Greet', 'admin'); prod uuid := (select id from zil.products where sanmar_style = 'PC61'); p jsonb; o jsonb; o2 jsonb; w jsonb; c uuid; c2 uuid; x text; v_tier integer; v_set jsonb := app.setting('email');
begin
  -- without a full mailing address nothing may go out
  perform test.eq('no greeting without a full mailing address', app.greeting_room(), 0);
  update zil.settings set value = value || '{"footer_address": "Zillions, 1 Test St, Toronto, ON M5V 2T6"}' where key = 'email';
  perform test.ok('with the address there is room', app.greeting_room() = 25);
  update zil.settings set value = value || jsonb_build_object('daily_cap', 0) where key = 'email';
  perform test.eq('the day''s emails for orders are kept free', app.greeting_room(), 0);

  -- the code at checkout
  perform test.ok('a code is made once', app.greeting_code('TESTGIFT30', 'Test greeting', 750, 1000, now(), now() + interval '5 days') and not app.greeting_code('TESTGIFT30', 'Test greeting', 750, 1000, now(), now() + interval '5 days'));
  perform test.ok('it is not shown on the site', coalesce(app.settings_public() #>> '{promo,code}', '') <> 'TESTGIFT30');
  perform test.eq('percent off below the cap', (app.promo_check('testgift30', 10000) ->> 'discount_cents')::bigint, 750::bigint);
  perform test.eq('and never more than the cap', (app.promo_check('testgift30', 90000) ->> 'discount_cents')::bigint, 1000::bigint);
  p := jsonb_build_object('name', 'Gwen', 'email', 'gwen@example.test', 'promo_code', 'testgift30', 'speed_tier', 'standard', 'shipping_address', '{"line1": "1 A St", "city": "Ottawa", "province": "ON", "postal_code": "K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', prod, 'color', 'White', 'sizes', '{"M": 20}'::jsonb, 'quantity', 20, 'print_method', 'dtg', 'locations', '["front"]'::jsonb, 'specs', '{"print_size":"medium"}'::jsonb, 'garment_unit_cents', 1000, 'decoration_unit_cents', 1000, 'setup_cents', 0, 'unit_cents', 2000, 'line_total_cents', 40000)));
  o := app.order_create(p); o2 := app.order_create(p);
  perform app.order_settled((o ->> 'id')::uuid, (o ->> 'total_cents')::bigint, 'etransfer', 'GREET-1');
  perform test.ok('one paid order a person, and it comes off the other one', app.promo_check('TESTGIFT30', 50000, 'gwen+2@example.test') ->> 'message' like 'You used that code%' and (select discount_cents = 0 from zil.orders where id = (o2 ->> 'id')::uuid));
  c := (select id from zil.customers where email = 'gwen@example.test');
  -- Platinum: 10 percent on a holiday or birthday. The bigger one is taken, not both.
  insert into zil.reward_ledger (customer_id, kind, points, label) values (c, 'adjust', 6000, 'Test tier');
  update zil.customers set birthday = v_today - interval '30 years' where id = c;
  update zil.promos set code = 'TESTGIFT31' where code = 'TESTGIFT30';
  o := app.order_create(p || jsonb_build_object('promo_code', 'TESTGIFT31', 'member', c));
  perform test.ok('never added to the birthday or holiday discount', (o ->> 'discount_cents')::bigint = 400 * (app.rewards_occasion(c, v_today) ->> 'pct')::integer and (select promo_code is null and reward_occasion is not null from zil.orders where id = (o ->> 'id')::uuid));

  -- the points
  v_tier := app.rewards_points_12m(c);
  perform test.eq('points are added', app.greeting_points('Gwen@example.test', 100, 'greeting:test:1', 'Test: a gift'), 100);
  perform test.eq('once', app.greeting_points('gwen@example.test', 100, 'greeting:test:1', 'Test: a gift'), 0);
  perform test.eq('nobody without a profile', app.greeting_points('nobody@example.test', 100, 'greeting:test:2', 'Test: a gift'), 0);
  perform test.ok('they can be used and count toward no tier', app.rewards_balance(c) = 6100 and app.rewards_points_12m(c) = v_tier);
  update zil.customers set birthday = null where id = c;   -- birthday points would be activity
  update zil.reward_ledger set created_at = now() - interval '13 months' where customer_id = c and kind = 'adjust';
  perform app.rewards_job();
  perform test.eq('older points still end on their day; the new gift stays', app.rewards_balance(c), 100);
  update zil.reward_ledger set created_at = now() - interval '13 months' where customer_id = c and kind = 'gift';
  perform app.greeting_points('gwen@example.test', 40, 'greeting:test:3', 'Test: a gift');
  perform app.rewards_job(); perform app.rewards_job();
  perform test.eq('that gift ends on its own day too, once, and a newer one stays', app.rewards_balance(c), 40);
  update zil.reward_ledger set created_at = now() - interval '12 months 1 day' where source_key = 'greeting:test:3';
  perform app.rewards_job();
  perform test.eq('and so does the last one', app.rewards_balance(c), 0);

  -- the people: each one agreed; only Ann and Gwen may be greeted
  foreach x in array array['ann', 'ann+b', 'part', 'claim', 'shopper', 'noreward', 'silent', 'gone'] loop
    c2 := app.customer_upsert(x || '.greet@example.test', initcap(x) || ' Greet');
    if x = 'ann+b' then update zil.customers set email = 'ann.greet+b@example.test' where id = c2; end if;
    if x <> 'silent' then perform app.consent_set((select email from zil.customers where id = c2), null, true); end if;
    if x in ('part', 'claim', 'shopper') then
      o := app.order_create((p - 'promo_code') || jsonb_build_object('email', x || '.greet@example.test'));
      if x = 'part' then update zil.orders set paid_cents = 100 where id = (o ->> 'id')::uuid; end if;
      if x = 'claim' then insert into zil.order_claims (number, order_id, customer_id, kind, note) values ('P-GREET', (o ->> 'id')::uuid, c2, 'damaged', 'A tear at the seam'); end if;
      if x = 'shopper' then update zil.orders set tenant_id = (select id from zil.tenants where not is_zillions limit 1) where id = (o ->> 'id')::uuid; end if;
    end if;
    if x = 'noreward' then insert into zil.notify_pref (who, topic, channel, enabled) values ('customer:noreward.greet@example.test', 'rewards', 'email', false); end if;
    if x = 'gone' then perform app.consent_set('gone.greet@example.test', null, false); end if;
  end loop;
  perform app.consent_set('gwen@example.test', null, true);
  perform test.eq('who agreed, once a person, and nobody who owes, complains, switched it off or belongs to a shop',
    (select string_agg(email, ',' order by email) from app.greeting_people() where email like '%greet%' or email like 'gwen%'), 'ann.greet@example.test,gwen@example.test');

  -- a whole greeting
  perform test.eq('off as it ships', (select enabled from app.greeting_settings), false);
  update app.greeting_settings set enabled = true where id;
  perform app.text_stops_set('[]');   -- the hub sent the STOP list: greetings wait for it (0169)
  perform test.ok('it opens on the day', app.greeting_open(pg_temp.at('2031-10-13 10:30')) like 'thanksgiving: %');
  w := (select e from jsonb_array_elements(app.greeting_next(200, pg_temp.at('2031-10-13 10:31'))) e where e ->> 'email' = 'ann.greet@example.test');
  perform test.ok('with the code and the points', w #>> '{offer,code}' = 'THANKSGIVINGGIFT31' and (w ->> 'points')::integer = 100 and (select by_email and percent = 5 and max_discount_cents = 5000 and ends_on = '2031-10-27' from zil.promos where code = 'THANKSGIVINGGIFT31'));
  perform test.ok('one email a person', app.greeting_queue((w ->> 'run_id')::uuid, w ->> 'email', 's', 'h', 't', 'https://example.test/u', pg_temp.at('2031-10-13 10:32')) and not app.greeting_queue((w ->> 'run_id')::uuid, w ->> 'email', 's', 'h', 't', 'https://example.test/u', pg_temp.at('2031-10-13 10:32')));
  insert into app.notification_outbox (to_address, subject, html, body_text, category, send_after) values ('late.receipt@example.test', 's', 'h', 't', 'transactional', now() - interval '1 second');
  update app.notification_outbox set send_after = now() - interval '1 day' where template = 'holiday_greeting';
  perform test.ok('a receipt goes before a greeting that waits', (select max(n) filter (where r ->> 'category' <> 'marketing') < min(n) filter (where r ->> 'category' = 'marketing') from jsonb_array_elements(app.outbox_due(200) -> 'rows') with ordinality y(r, n)));


  -- a greeting that was held back never leaves after its day: not at night, not with the switch off, not without an address
  perform test.ok('it waits on its own day', app.greeting_start(pg_temp.at('2031-10-13 20:00')) = 'outside the hours' and exists (select 1 from app.notification_outbox where template = 'holiday_greeting' and status = 'queued'));
  foreach x in array array['at night', 'switched off', 'no address'] loop
    update app.notification_outbox set status = 'queued' where template = 'holiday_greeting';
    update app.greeting_settings set enabled = x <> 'switched off' where id;
    if x = 'no address' then update zil.settings set value = value || '{"footer_address": "Zillions, Toronto"}' where key = 'email'; end if;
    perform app.greeting_start(pg_temp.at(case x when 'at night' then '2031-10-14 00:01' else '2031-11-11 10:30' end));
    perform test.ok('closed after its day: ' || x, not exists (select 1 from app.notification_outbox where template = 'holiday_greeting' and status = 'queued'));
  end loop;
  perform test.ok('and no holiday is opened without the address or the switch', not exists (select 1 from app.greeting_run where on_date = '2031-11-11'));
  update app.greeting_settings set enabled = true where id;

  perform test.throws('only an Admin changes it', format('select app.door(%L, ''aal2'', ''admin_do'', ''greeting_save'', ''{"enabled": false}'')', test.mk_staff('Sy Greet', 'sales')));
  perform app.door(adm, 'aal2', 'admin_do', 'greeting_save', '{"points": 150}');
  perform test.ok('and the log says so', (select points = 150 from app.greeting_settings) and exists (select 1 from app.audit_log where action = 'greeting.save' and actor = adm::text));
  update zil.settings set value = v_set where key = 'email';
end $$;
