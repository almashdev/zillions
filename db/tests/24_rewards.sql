select test.suite('24 rewards');
do $$
declare
  pid uuid := (select id from zil.products where sanmar_style = 'DT6000');
  adm uuid := test.mk_staff('Ada Rewards', 'admin'); sal uuid := test.mk_staff('Sal Rewards', 'sales');
  o jsonb; oid uuid; cid uuid; r jsonb; v_items jsonb; v_today date := (now() at time zone 'America/Toronto')::date; v_code text; v_far date; v_bal integer;
begin
  perform test.eq('Victoria Day 2026 is May 18', (select day from app.ontario_holidays(2026) where name = 'Victoria Day'), '2026-05-18'::date);
  perform test.eq('Good Friday 2027 is March 26', (select day from app.ontario_holidays(2027) where name = 'Good Friday'), '2027-03-26'::date);
  perform test.eq('Thanksgiving 2026 is October 12', (select day from app.ontario_holidays(2026) where name = 'Thanksgiving'), '2026-10-12'::date);

  v_items := jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Grey', 'sizes', '{"M":40}'::jsonb, 'quantity', 40, 'print_method', 'dtg', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 60000));
  o := app.order_create(jsonb_build_object('name', 'Rory Points', 'email', 'rory.points@example.test', 'speed_tier', 'standard', 'items', v_items,
    'shipping_address', '{"line1":"1 Points St","city":"Toronto","province":"ON","postal_code":"M5V 2T6"}'::jsonb));
  oid := (o ->> 'id')::uuid; cid := (select customer_id from zil.orders where id = oid);
  perform test.eq('a Member gets no occasion discount', (o ->> 'discount_cents')::bigint, 0::bigint);

  -- points when the order is delivered: one a dollar of products, plus the first order
  update zil.orders set status = 'paid', paid_cents = total_cents where id = oid;
  update zil.orders set status = 'in_production' where id = oid;
  update zil.orders set status = 'shipped' where id = oid;
  update zil.orders set status = 'delivered' where id = oid;
  perform test.eq('points for the products and the first order', app.rewards_balance(cid), 600 + 100);
  perform app.rewards_award(cid, 600, 'Again', 'order:' || oid, oid);
  perform test.eq('given once', app.rewards_balance(cid), 700);
  perform test.ok('the customer is emailed and it is in Updates', exists (select 1 from zil.email_jobs where template = 'customer_rewards_earned' and to_address = 'rory.points@example.test')
    and exists (select 1 from zil.customer_notice where customer_id = cid and template = 'customer_rewards_earned'));

  -- redeeming: a code bound to the email, used like a promo code, given back for the points
  perform test.throws('at least 500 points', format('select app.customer_rewards_redeem(%L, 400)', cid), 'at least 500');
  perform test.throws('in hundreds', format('select app.customer_rewards_redeem(%L, 550)', cid), 'hundreds');
  r := app.customer_rewards_redeem(cid, 500);
  v_code := r ->> 'code';
  perform test.eq('500 points make $5', (r ->> 'value_cents')::integer, 500);
  perform test.eq('the balance drops', app.rewards_balance(cid), 200);
  perform test.ok('another email cannot use it', not (app.promo_check(v_code, 10000, 'other@example.test') ->> 'ok')::boolean);
  perform test.eq('the owner can', (app.promo_check(v_code, 10000, 'rory.points@example.test') ->> 'discount_cents')::bigint, 500::bigint);
  perform app.customer_rewards_cancel(cid, v_code);
  perform test.eq('a code given back returns its points', app.rewards_balance(cid), 700);
  perform test.eq('the tier did not drop', (app.rewards_tier_of(cid)).code, 'member');

  -- Platinum: 10% around the birthday or a holiday; Black 20%; the bigger of code and occasion, never both
  insert into zil.reward_ledger (customer_id, kind, points, label) values (cid, 'adjust', 5000, 'Test move to Platinum');
  perform test.eq('5,000 points in 12 months is Platinum', (app.rewards_tier_of(cid)).code, 'platinum');
  -- a day far from every holiday window: find one in the next 60 days
  select d::date into v_far from generate_series(v_today, v_today + 60, interval '1 day') d
   where not exists (select 1 from app.ontario_holidays(extract(year from d)::integer) h where abs(h.day - d::date) <= 3)
     and not exists (select 1 from app.ontario_holidays(extract(year from d)::integer + 1) h where abs(h.day - d::date) <= 3) limit 1;
  perform test.ok('no birthday on file and no holiday: no occasion', app.rewards_occasion(cid, v_far) is null);
  update zil.customers set birthday = make_date(1990, extract(month from v_far + 5)::integer, extract(day from v_far + 5)::integer) where id = cid;
  perform test.eq('5 days before the birthday is in the window', app.rewards_occasion(cid, v_far) ->> 'why', 'birthday');
  perform test.eq('Platinum gets 10%', (app.rewards_occasion(cid, v_far) ->> 'pct')::integer, 10);
  perform test.ok('8 days away is not', app.rewards_occasion(cid, v_far + 13) is null or app.rewards_occasion(cid, v_far + 13) ->> 'why' = 'holiday');
  update zil.customers set birthday = null where id = cid; -- the birthday above sat near Dec 23 when the suite ran on Dec 11 (the test read today's date)
  perform test.eq('Christmas Eve is in the holiday window', app.rewards_occasion(cid, make_date(2026, 12, 23)) ->> 'why', 'holiday');
  perform test.eq('so is Canada Day plus 3', app.rewards_occasion(cid, make_date(2026, 7, 4)) ->> 'name', 'Canada Day');
  perform test.ok('Canada Day plus 4 is not', app.rewards_occasion(cid, make_date(2026, 7, 5)) is null or app.rewards_occasion(cid, make_date(2026, 7, 5)) ->> 'why' = 'birthday');
  insert into zil.reward_ledger (customer_id, kind, points, label) values (cid, 'adjust', 15000, 'Test move to Black');
  perform test.eq('Black gets 20%', (app.rewards_occasion(cid, make_date(2026, 12, 25)) ->> 'pct')::integer, 20);
  -- today: an order placed in the window gets the discount, the promo code is set aside when smaller
  update zil.customers set birthday = make_date(1990, extract(month from v_today)::integer, least(extract(day from v_today)::integer, 28)) where id = cid;
  insert into zil.promo_codes (code, amount_cents, expires_at, source) values ('SMALLCODE1', 1000, now() + interval '1 day', 'test');
  o := app.order_create(jsonb_build_object('name', 'Rory Points', 'email', 'rory.points@example.test', 'speed_tier', 'standard', 'items', v_items, 'promo_code', 'SMALLCODE1', 'member', cid,
    'shipping_address', '{"line1":"1 Points St","city":"Toronto","province":"ON","postal_code":"M5V 2T6"}'::jsonb));
  perform test.eq('the 20% occasion beats a $10 code', (o ->> 'discount_cents')::bigint, 12000::bigint);
  perform test.ok('the code is not used and the order names the occasion', (select promo_code is null and reward_occasion is not null from zil.orders where id = (o ->> 'id')::uuid));
  -- checkout shows what the order takes; a stranger with the email neither gets it nor learns of it (0177)
  perform test.eq('checkout shows the same discount', (app.checkout_reward(cid, '', 60000, 1000) #>> '{discount,cents}')::bigint, 12000::bigint);
  perform test.eq('and its reason', app.checkout_reward(cid, 'Rory.Points@example.test', 60000, 0) #>> '{discount,name}', 'your birthday');
  perform test.ok('not signed in: the same line for every email', app.checkout_reward(null, 'rory.points@example.test', 60000, 0) = app.checkout_reward(null, 'nobody@example.test', 60000, 0));
  perform test.ok('another email: told which one, no discount', app.checkout_reward(cid, 'sam@example.test', 60000, 0) ->> 'note' like '%email of your account%' and app.member_discount(cid, 'sam@example.test', 60000, 0) is null);
  r := jsonb_build_object('name', 'Rory Points', 'email', 'rory.points@example.test', 'speed_tier', 'standard', 'items', jsonb_build_array(v_items -> 0 || '{"specs":{}}'), 'shipping_address', '{"line1":"2 Points St","city":"Toronto","province":"ON","postal_code":"M5V 2T6"}'::jsonb);
  o := app.order_place(r);
  perform test.eq('an order with the email alone pays the full price', (o ->> 'discount_cents')::bigint, 0::bigint);
  perform test.ok('the same cart signed in is a new order at the price shown', app.order_place(r || jsonb_build_object('member', cid)) ->> 'discount_cents' = '12000');
  perform test.ok('sent twice it is one order', app.order_place(r || jsonb_build_object('member', cid)) ->> 'id' = app.order_place(r || jsonb_build_object('member', cid)) ->> 'id' and app.order_place(r) ->> 'id' = o ->> 'id');
  perform test.ok('a smaller code typed twice is one order too', app.order_place(r || jsonb_build_object('member', cid, 'promo_code', 'SMALLCODE1')) ->> 'id' = app.order_place(r || jsonb_build_object('member', cid, 'promo_code', 'SMALLCODE1')) ->> 'id');
  declare v_store uuid;
  begin
    insert into zil.tenants (slug, name, contact_email, is_active, is_zillions) values ('twin-store', 'Twin Store', 'twin-store@example.test', true, false) returning id into v_store;
    perform test.ok('a member in a store that has no member discount: twice is one order', app.order_place(r || jsonb_build_object('member', cid, 'tenant_id', v_store)) ->> 'id' = app.order_place(r || jsonb_build_object('member', cid, 'tenant_id', v_store)) ->> 'id');
  end;
  insert into zil.promo_codes (code, amount_cents, expires_at, source) values ('BIGCODE001', 20000, now() + interval '1 day', 'test');
  o := app.order_create(jsonb_build_object('name', 'Rory Points', 'email', 'rory.points@example.test', 'speed_tier', 'standard', 'items', v_items, 'promo_code', 'BIGCODE001', 'member', cid,
    'shipping_address', '{"line1":"1 Points St","city":"Toronto","province":"ON","postal_code":"M5V 2T6"}'::jsonb));
  perform test.eq('a bigger code wins, never both', (o ->> 'discount_cents')::bigint, 20000::bigint);
  perform test.ok('and no occasion is named', (select promo_code = 'BIGCODE001' and reward_occasion is null from zil.orders where id = (o ->> 'id')::uuid));

  -- the birthday is set once; the daily job sends the birthday email and points once
  update zil.customers set birthday = null where id = cid;
  perform test.throws('a date of birth is checked', format('select app.customer_birthday_set(%L, %L)', cid, v_today), 'date of birth');
  perform app.customer_birthday_set(cid, make_date(1990, extract(month from v_today)::integer, extract(day from v_today)::integer));
  perform test.throws('only once', format('select app.customer_birthday_set(%L, ''1991-01-01'')', cid), 'on file');
  v_bal := app.rewards_balance(cid);
  perform app.rewards_job(); perform app.rewards_job();
  perform test.eq('birthday points once', app.rewards_balance(cid), v_bal + 100);
  perform test.eq('one birthday email', (select count(*) from zil.email_jobs where template = 'customer_rewards_birthday' and to_address = 'rory.points@example.test'), 1::bigint);

  -- ended codes return points; Admin adjusts with a reason, edits tiers; Sales cannot
  r := app.customer_rewards_redeem(cid, 500);
  update zil.promo_codes set expires_at = now() - interval '1 minute' where code = r ->> 'code';
  v_bal := app.rewards_balance(cid);
  perform app.rewards_job();
  perform test.eq('an ended code gives its points back', app.rewards_balance(cid), v_bal + 500);
  perform test.throws('Sales cannot adjust points', format('select app.door(%L, ''aal2'', ''admin_do'', ''rewards_do'', %L)', sal, '{"what":"adjust","email":"rory.points@example.test","points":"10","reason":"Thanks"}'), 'administrators');
  perform test.throws('a reason is needed', format('select app.door(%L, ''aal2'', ''admin_do'', ''rewards_do'', %L)', adm, '{"what":"adjust","email":"rory.points@example.test","points":"10","reason":""}'), 'reason');
  v_bal := app.rewards_balance(cid);
  perform app.door(adm, 'aal2', 'admin_do', 'rewards_do', '{"what":"adjust","email":"rory.points@example.test","points":"-50","reason":"Correction"}');
  perform test.eq('Admin takes points', app.rewards_balance(cid), v_bal - 50);
  perform test.throws('tiers stay in order', format('select app.door(%L, ''aal2'', ''admin_do'', ''rewards_do'', %L)', adm, '{"what":"tier","code":"gold","name":"Gold","min_points":"90000","occasion_pct":"0","perks":"x"}'), 'more points');
  perform app.door(adm, 'aal2', 'admin_do', 'rewards_do', '{"what":"tier","code":"platinum","name":"Platinum","min_points":"5000","occasion_pct":"12","perks":"12% off"}');
  perform test.eq('Admin edits a tier rate', (select occasion_pct from zil.reward_tiers where code = 'platinum'), 12);
  r := app.door(adm, 'aal2', 'admin_read', 'rewards', '{}');
  perform test.ok('the Admin view lists the member', exists (select 1 from jsonb_array_elements(r -> 'members') x where x ->> 'email' = 'rory.points@example.test'));
  r := app.customer_rewards(cid);
  perform test.eq('the customer sees their tier', r #>> '{tier,name}', 'Black');
end $$;
