-- 0236 (REQ-001): two accounts of one person become one, a second address opens it only by its own link, and a customer changes the sign-in email.
select test.suite('account merge');
select test.mk_staff('Am Support', 'support'), test.mk_staff('Am Sales', 'sales'), test.mk_staff('Am Admin', 'admin');
create function pg_temp.cid(p text) returns uuid language sql as $$ select id from zil.customers where email = p || '@example.test' $$;
create function pg_temp.ord(p_mail text) returns uuid language sql as $$
  select (app.order_create(jsonb_build_object('name', 'Mia Merge', 'email', p_mail || '@example.test', 'speed_tier', 'standard', 'shipping_address', '{"line1":"9 Pay St","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', (select id from zil.products where sanmar_style = 'PC61'), 'color', 'White', 'sizes', '{"M":10}'::jsonb, 'quantity', 10, 'print_method', 'dtg', 'locations', '["front"]'::jsonb, 'specs', '{}'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 15000)))) ->> 'id')::uuid $$;
create function pg_temp.m(p jsonb, p_who text default 'Am Support') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', 'staff_do', 'customer_merge', p) $$;
create function pg_temp.sess(p_mail text, p_key text) returns void language plpgsql as $$ begin perform app.signin_request(p_mail || '@example.test', app.sha256_hex('t-' || p_key)); perform app.signin_verify(app.sha256_hex('t-' || p_key), app.sha256_hex('s-' || p_key)); end $$;

select pg_temp.ord('mia1'), pg_temp.ord('mia2'), pg_temp.ord('mia2');
select pg_temp.sess('mia1', 'am1'), pg_temp.sess('mia2', 'am2');
update zil.customers set phone = '+14165550150', notes = 'Likes navy' where id in (pg_temp.cid('mia1'), pg_temp.cid('mia2'));
insert into zil.reward_ledger (customer_id, kind, points, label, source_key) values (pg_temp.cid('mia1'), 'earn', 100, 'Test', 'am:1'), (pg_temp.cid('mia2'), 'earn', 250, 'Test', 'am:2');
select app.consent_set('mia2@example.test', null, true, 'express');
select app.lead_create('{"kind": "contact", "name": "Mia Merge", "email": "mia2@example.test", "message": "Do you have mugs?"}');
create temp table s as select pg_temp.cid('mia1') k, pg_temp.cid('mia2') g;

select test.throws('Sales does not join accounts', format($$ select pg_temp.m(%L, 'Am Sales') $$, jsonb_build_object('id', k, 'email', 'mia2@example.test', 'do', 'merge', 'sure', 'on')), 'Support and Admins') from s;
select test.throws('no account with that address', format($$ select pg_temp.m(%L) $$, jsonb_build_object('id', k, 'email', 'nobody@example.test', 'do', 'look')), 'No account has that email') from s;
select test.throws('not with itself', format($$ select pg_temp.m(%L) $$, jsonb_build_object('id', k, 'email', 'mia1@example.test', 'do', 'look')), 'That is this account') from s;
select test.ok('the look says what moves', (select pg_temp.m(jsonb_build_object('id', k, 'email', ' Mia2@Example.test', 'do', 'look')) ->> 'message' like '%2 orders, 1 request, 250 points%' from s), (select pg_temp.m(jsonb_build_object('id', k, 'email', 'mia2@example.test', 'do', 'look')) ->> 'message' from s));
select test.eq('and moves nothing', (select count(*) from zil.orders, s where customer_id = g), 2::bigint);
select test.eq('the page offers the account with the same phone', (select app.customer_page(k) #>> '{twins,0,email}' from s), 'mia2@example.test');
select test.throws('a tick is needed', format($$ select pg_temp.m(%L) $$, jsonb_build_object('id', k, 'email', 'mia2@example.test', 'do', 'merge')), 'Tick that you checked') from s;
insert into zil.print_shops (slug, name, email, status) values ('tied99', 'Tied Press', 'tied99@example.test', 'active');
select app.customer_upsert('tied99@example.test', 'Tia Tied');
select test.throws('the way in of a print shop is not joined', format($$ select pg_temp.m(%L) $$, jsonb_build_object('id', k, 'email', 'tied99@example.test', 'do', 'look')), 'way in of a print shop') from s;
select test.throws('nor the other way round', format($$ select pg_temp.m(%L) $$, jsonb_build_object('id', pg_temp.cid('tied99'), 'email', 'mia2@example.test', 'do', 'look')), 'way in of a print shop');

select pg_temp.m(jsonb_build_object('id', k, 'email', 'mia2@example.test', 'do', 'merge', 'sure', 'on')) from s;
select test.eq('three orders, all points and the request are in one account', (select (select count(*) from zil.orders where customer_id = k) || ' ' || app.rewards_balance(k) || ' ' || (select count(*) from app.lead where customer_id = k) from s), '3 350 1');
select test.eq('the other session ended, this one goes on', (app.session_customer(app.sha256_hex('s-am2')) is null) || ' ' || (app.session_customer(app.sha256_hex('s-am1')) ->> 'email'), 'true mia1@example.test');
select test.eq('both addresses are told once', (select string_agg(to_address, ',' order by to_address) from zil.email_jobs where template = 'account_merged'), 'mia1@example.test,mia2@example.test');
select test.eq('no news for the second address, and no yes was made up for the first', (select count(*) from app.contact_consent where email in ('mia1@example.test', 'mia2@example.test') and status <> 'withdrawn'), 0::bigint);
select test.ok('nothing personal is left on the closed account', (select c.email like 'merged-%' and c.name is null and c.phone is null and c.deleted_at is not null and c.merged_into = k from zil.customers c, s where c.id = g));
select test.throws('a second press finds no such account', format($$ select pg_temp.m(%L) $$, jsonb_build_object('id', k, 'email', 'mia2@example.test', 'do', 'merge', 'sure', 'on')), 'No account has that email') from s;

-- the second address: no way in without its own link, and it proves only itself
update zil.customers set email_verified = false where id = (select k from s);
select test.eq('it is not proven yet', (select app.customer_page(k) #>> '{emails,0,proven}' from s), 'false');
select pg_temp.sess('mia2', 'am3');
select test.eq('its link opens the joined account', (select (app.session_customer(app.sha256_hex('s-am3')) ->> 'id')::uuid = k from s), true);
select test.eq('it is proven now, the first address is not by it', (select (app.customer_page(k) #>> '{emails,0,proven}') || ' ' || c.email_verified from zil.customers c, s where c.id = k), 'true false');
create temp table late as select pg_temp.ord('mia2') id;
select test.eq('an order typed with it lands in the account, and no new account is made', (select (select customer_id from zil.orders join late using (id)) = k from s), true);
select test.eq('an email from it is that person', (select person from app._mail_people('mia2@example.test')), (select 'customer:' || k from s));
select pg_temp.m(jsonb_build_object('id', k, 'email', 'mia2@example.test', 'do', 'drop_email')) from s;
select pg_temp.sess('mia2', 'am4');
select test.ok('taken away: it opens an account of its own', (select (app.session_customer(app.sha256_hex('s-am4')) ->> 'id')::uuid <> k and app.session_customer(app.sha256_hex('s-am3')) is null from s));

-- a customer changes the email
select pg_temp.sess('mia1', 'am5'), pg_temp.sess('mia1', 'am6');
select test.throws('the same address', $$ select app.email_change_ask(pg_temp.cid('mia1'), 'MIA1@example.test', 'h0', null) $$, 'your email already');
select test.throws('not an address', $$ select app.email_change_ask(pg_temp.cid('mia1'), 'mia', 'h0', null) $$, 'valid email');
select test.throws('a print shop''s way in is changed with us', $$ select app.email_change_ask(pg_temp.cid('tied99'), 'x9@example.test', 'h0', null) $$, 'Write to us');
select test.eq('an address with an account is not told apart on the page', app.email_change_ask(pg_temp.cid('mia1'), 'mia2@example.test', 'h1', app.sha256_hex('s-am5')) ->> 'taken', 'true');
select test.throws('and its link changes nothing', $$ select app.email_change_confirm('h1') $$, 'account of its own');
select app.email_change_ask(pg_temp.cid('mia1'), 'mia.new@example.test', 'h2', app.sha256_hex('s-am5'));
select test.throws('only the newest link works', $$ select app.email_change_confirm('h1') $$, 'expired or was already used');
select test.eq('nothing changed by asking', (select email from zil.customers, s where id = k), 'mia1@example.test');
select app.email_change_confirm('h2');
select test.eq('changed, this session stays, the other ends, the old address is told', (select c.email || ' ' || (app.session_customer(app.sha256_hex('s-am5')) is not null) || ' ' || (app.session_customer(app.sha256_hex('s-am6')) is null) || ' ' || (select count(*) from zil.email_jobs where template = 'account_email_changed' and to_address = 'mia1@example.test') from zil.customers c, s where c.id = k), 'mia.new@example.test true true 1');
select test.throws('once', $$ select app.email_change_confirm('h2') $$, 'already used');
select test.ok('the old address opens nothing of it', (select app.customer_upsert('mia1@example.test') <> k from s));
select app.email_change_ask(pg_temp.cid('mia.new'), 'mia.late@example.test', 'h3', null);
update zil.email_changes set expires_at = now() - interval '1 minute' where token_hash = 'h3';
select test.throws('not after an hour', $$ select app.email_change_confirm('h3') $$, 'expired');
select app.email_change_ask(pg_temp.cid('mia.new'), 'm' || x || '@example.test', 'hx' || x, null) from generate_series(1, 2) x;
select test.throws('five tries an hour', $$ select app.email_change_ask(pg_temp.cid('mia.new'), 'm9@example.test', 'hx9', null) $$, 'a few times already');
select test.ok('the web role reaches only the two steps of the customer', has_function_privilege('service_role', 'app.email_change_confirm(text)', 'execute') and not has_function_privilege('service_role', 'app.customer_merge(jsonb,uuid)', 'execute') and not has_table_privilege('anon', 'zil.customer_emails', 'select'));
update zil.print_shops set status = 'paused' where slug = 'tied99';
