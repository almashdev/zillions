-- 0109 (REQ-038, almash REQ-114): what a proven email address opens.
select test.suite('almash login');
do $$
declare
  r jsonb; h text := repeat('a', 64); h2 text := repeat('b', 64); cid uuid; shop uuid; n bigint;
begin
  -- a new address: the account is made, confirmed, signed in, and welcomed once
  r := app.almash_signin(' Ann.New@Example.test ', h);
  perform test.ok('a new address gets an account and a session', (r ->> 'ok')::boolean and app.session_customer(h) ->> 'email' = 'ann.new@example.test');
  perform test.ok('the address counts as confirmed', (select email_verified from zil.customers where email = 'ann.new@example.test'));
  perform test.eq('one welcome email', (select count(*) from zil.email_jobs where template = 'customer_account_created' and to_address = 'ann.new@example.test'), 1::bigint);
  -- the same person again: the same account, a security notice, no second welcome
  r := app.almash_signin('ann.new@example.test', h2);
  perform test.eq('the same account is opened', r ->> 'customer_id', app.session_customer(h) ->> 'id');
  perform test.eq('told about the new sign-in', (select count(*) from zil.email_jobs where template = 'account_security_notice' and to_address = 'ann.new@example.test'), 1::bigint);
  r := app.almash_signin('ann.new@example.test', repeat('d', 64));
  perform test.eq('a second sign-in on the same day sends no second email (0222)', (select count(*) || ' ' || bool_and(vars ->> 'when' ~ ' at [1-9]\d?:\d\d [ap]m$') from zil.email_jobs where template = 'account_security_notice' and to_address = 'ann.new@example.test'), '1 true');
  perform test.ok('the session lasts 30 days, as with the email link', (select expires_at between now() + interval '29 days' and now() + interval '31 days' from zil.customer_sessions where token_hash = h2));
  -- an account made by a guest checkout, never confirmed: the owner of the address gets it, nobody else had a session
  cid := app.customer_upsert('gus@example.test', 'Gus Guest');
  r := app.almash_signin('gus@example.test', repeat('c', 64));
  perform test.ok('a guest account opens for the owner of its address', (r ->> 'customer_id')::uuid = cid and (select email_verified from zil.customers where id = cid));

  -- refused, and nothing is written
  perform test.mk_staff('Stan Staff', 'support');
  update app.staff set email = 'stan@example.test' where name = 'Stan Staff';
  insert into zil.print_shops (slug, name, email, status) values ('almash-shop', 'Almash Shop', 'desk@shop.example.test', 'active') returning id into shop;
  insert into zil.print_shop_members (shop_id, email, role) values (shop, 'owner@shop.example.test', 'owner'), (shop, 'hand@shop.example.test', 'staff');
  perform app.customer_upsert('owner@shop.example.test'); perform app.customer_upsert('stan@example.test');
  cid := app.customer_upsert('gone@example.test'); update zil.customers set deleted_at = now() where id = cid;
  select count(*) into n from zil.customer_sessions;
  perform test.eq('a staff address keeps its own way in', app.almash_signin('Stan@example.test', repeat('d', 64)) ->> 'reason', 'own_way_in');
  update app.staff set active = false where email = 'stan@example.test';
  perform test.eq('a former staff address too', app.almash_signin('stan@example.test', repeat('d', 64)) ->> 'reason', 'own_way_in');
  perform test.eq('a print shop owner uses the email link', app.almash_signin('OWNER@shop.example.test', repeat('d', 64)) ->> 'reason', 'own_way_in');
  perform test.eq('so does its staff', app.almash_signin('hand@shop.example.test', repeat('d', 64)) ->> 'reason', 'own_way_in');
  perform test.eq('and the shop''s own address', app.almash_signin('desk@shop.example.test', repeat('d', 64)) ->> 'reason', 'own_way_in');
  perform test.eq('a closed account stays closed', app.almash_signin('gone@example.test', repeat('d', 64)) ->> 'reason', 'closed');
  perform test.eq('no address, no account', app.almash_signin('not an address', repeat('d', 64)) ->> 'reason', 'no_account');
  perform test.eq('an address with a look-alike letter is not matched', app.almash_signin('аnn.new@example.test', repeat('d', 64)) ->> 'reason', 'no_account');
  perform test.eq('no refusal wrote a session', (select count(*) from zil.customer_sessions), n);
  perform test.throws('a session is a hash, never a raw token', format('select app.almash_signin(%L, %L)', 'ann.new@example.test', 'raw'), 'token_hash');
  perform test.throws('one session hash opens once', format('select app.almash_signin(%L, %L)', 'ann.new@example.test', h), 'duplicate key');
  perform test.ok('for the server only', has_function_privilege('service_role', 'app.almash_signin(text, text)', 'execute')
    and not has_function_privilege('anon', 'app.almash_signin(text, text)', 'execute') and not has_function_privilege('authenticated', 'app.almash_signin(text, text)', 'execute'));
end $$;
