select test.suite('06 accounts and the door');
do $$
declare m jsonb; r jsonb; h text := encode(sha256('tok-1'), 'hex'); sh text := encode(sha256('sess-1'), 'hex');
  adm uuid := test.mk_staff('Ada', 'admin'); sal uuid := test.mk_staff('Sol', 'sales'); pro uuid := test.mk_staff('Pru', 'production'); i int;
begin
  r := app.signin_request('New.Person@Example.test', h, '/account/orders');
  perform test.eq('a sign-in link is made', (r ->> 'sent')::boolean, true);
  perform test.eq('a bad address is refused', (app.signin_request('nope', encode(sha256('x'), 'hex')) ->> 'ok')::boolean, false);
  r := app.signin_verify(h, sh);
  perform test.eq('the link signs the person in', (r ->> 'ok')::boolean, true);
  perform test.eq('the next page is kept', r ->> 'next', '/account/orders');
  perform test.eq('the link works once', (app.signin_verify(h, encode(sha256('sess-2'), 'hex')) ->> 'ok')::boolean, false);
  perform test.eq('the session finds the customer', app.session_customer(sh) ->> 'email', 'new.person@example.test');
  perform test.eq('a new account gets the welcome email', (select count(*) from zil.email_jobs where template = 'customer_account_created' and to_address = 'new.person@example.test'), 1::bigint);
  perform app.session_end(sh);
  perform test.ok('a signed-out session finds nobody', app.session_customer(sh) is null);
  perform app.signin_request('late@example.test', encode(sha256('late'), 'hex'));
  update zil.sign_in_tokens set expires_at = now() - interval '1 minute' where email = 'late@example.test';
  perform test.eq('an expired link is refused', (app.signin_verify(encode(sha256('late'), 'hex'), encode(sha256('s3'), 'hex')) ->> 'ok')::boolean, false);
  for i in 1..6 loop r := app.signin_request('many@example.test', encode(sha256(('m' || i)::bytea), 'hex')); end loop;
  perform test.eq('at most 5 links in 15 minutes', (r ->> 'sent')::boolean, false);
  perform app.signin_request('n2@example.test', encode(sha256('n2'), 'hex'), '//evil.example.test');
  perform test.ok('an unsafe next path is dropped', (select next_path is null from zil.sign_in_tokens where email = 'n2@example.test'));
  perform test.ok('customers only see paid orders of their own', jsonb_array_length(app.customer_orders(gen_random_uuid())) = 0);

  -- the door
  perform test.eq('whoami', app.door(sal, 'aal2', 'staff_read', 'whoami') ->> 'role', 'sales');
  perform test.throws('no second factor, no door', format('select app.door(%L, %L, %L, %L)', sal, 'aal1', 'staff_read', 'whoami'), 'second step');
  perform test.throws('a stranger is refused', format('select app.door(%L, %L, %L, %L)', gen_random_uuid(), 'aal2', 'staff_read', 'whoami'), 'access');
  perform test.throws('sales cannot read settings', format('select app.door(%L, %L, %L, %L)', sal, 'aal2', 'admin_read', 'settings'), 'administrators');
  perform test.throws('sales cannot move production status', format('select app.door(%L, %L, %L, %L)', sal, 'aal2', 'ops_do', 'order_status'), 'production');
  perform test.ok('admin reads settings', app.door(adm, 'aal2', 'admin_read', 'settings') ? 'settings');
  perform test.ok('production reads orders', app.door(pro, 'aal2', 'staff_read', 'orders') ? 'rows');
  perform test.throws('a name off the list is refused', format('select app.door(%L, %L, %L, %L)', adm, 'aal2', 'admin_do', 'drop_everything'), 'not available');
  perform app.door(adm, 'aal2', 'admin_do', 'setting_set', '{"key":"lead","value":{"unassigned_minutes":5,"waiting_hours":24}}');
  perform test.eq('a setting change is saved', app.setting('lead') ->> 'unassigned_minutes', '5');
  perform test.ok('and audited', (select count(*) from app.audit_log where actor = adm::text and action = 'admin_do' and subject = 'setting_set') = 1);
  perform test.throws('the audit log cannot be edited', 'update app.audit_log set action = ''x'' where true', 'cannot be changed');
  -- staff access follows the hub's list (0255): the message as the hub sends it
  m := jsonb_build_object('staff_id', sal, 'email', (select email from app.staff where id = sal), 'name', 'Sal Test', 'role', 'sales', 'functions', '[]'::jsonb, 'mv', 4);
  insert into zil.push_device (staff_id, token, platform) values (sal, 'token-of-sal-0123456789abcdef', 'ios');
  perform test.eq('a session the hub confirmed is good', app.staff_state(sal, 'sid-1', extract(epoch from now())::bigint) ->> 'revoked', 'false');
  perform app.staff_sessions_end(sal);
  perform test.eq('a revoke by person ends every session from before, and leaves them staff', (app.staff_state(sal, 'sid-1', extract(epoch from now())::bigint - 1) ->> 'revoked') || (app.staff_state(sal, 'sid-2', extract(epoch from now())::bigint) ->> 'revoked') || (app.staff_state(sal, 'sid-1') ->> 'active'), 'truefalsetrue');
  perform test.eq('somebody who never signed in here gets no row', app.staff_sync(m || jsonb_build_object('staff_id', gen_random_uuid(), 'status', 'active')), false);
  perform app.staff_sync(m || '{"status":"ended"}');
  perform test.ok('and no alert reaches their phone', not exists (select 1 from zil.push_device where staff_id = sal));
  perform test.throws('a suspended person is refused at once', format('select app.door(%L, %L, %L, %L)', sal, 'aal2', 'staff_read', 'whoami'), 'access');
  perform test.eq('staff state says inactive', (app.staff_state(sal, 'sid-1') ->> 'active')::boolean, false);
  perform app.staff_sync(m || '{"status":"active","role":"support"}');
  perform test.eq('let back in, with the role of now', (select role || active from app.staff where id = sal), 'supporttrue');
  perform app.staff_sync(m || '{"status":"ended","mv":3}');
  perform test.eq('the message before the last one changes nothing', (select concat_ws(' ', role, active::text, hub_mv) from app.staff where id = sal), 'support true 4');
  perform app.staff_sync(m || '{"status":"ended","mv":5,"email":"other@example.test"}');
  perform test.eq('an end changes that only, not the email', (select concat_ws(' ', role, active::text, email, hub_mv) from app.staff where id = sal), 'support false ' || (m ->> 'email') || ' 5');
  m := m || '{"mv":5}';
  perform app.staff_sync(m || '{"status":"active","role":"support"}');
  update app.staff set sessions_from = null where id = sal;
  insert into app.staff_app_token (token_hash, staff_id, sid, sfa, expires_at, hard_expires_at, created_at)
    select encode(sha256(x.n::bytea), 'hex'), sal, x.n, 0, now() + interval '1 hour', now() + interval '1 day', x.at from (values ('mv-old', now() - interval '2 hours'), ('mv-new', now() - interval '10 minutes')) x (n, at);
  perform app.staff_sessions_end(sal, now() - interval '1 hour');
  perform test.eq('a new authenticator ends the sessions from before it only', concat_ws(' ', app.staff_state(sal, 'sid-3', extract(epoch from now() - interval '2 hours')::bigint) ->> 'revoked', app.staff_state(sal, 'sid-4', extract(epoch from now() - interval '10 minutes')::bigint) ->> 'revoked',
    (select string_agg(sid || ':' || (ended_at is null), ',' order by sid) from app.staff_app_token where staff_id = sal and sid like 'mv-%')), 'true false mv-new:true,mv-old:false');
  perform app.staff_sync(m || '{"status":"active","role":"pilot"}');
  perform test.eq('a role this business does not have opens nothing', (select role || active from app.staff where id = sal), 'supportfalse');
  perform test.eq('a sign-in the hub allowed opens it again', (app.staff_from_sso(sal, m ->> 'email', 'Sal Test', 'sales') ->> 'active')::boolean, true);
  -- a sign-in under way at the moment the hub ends them (0255)
  perform app.staff_sync(m || '{"status":"ended","mv":6}');
  perform test.eq('a sign-in from before the end opens nothing, older or the same', concat_ws(' ', app.staff_from_sso(sal, m ->> 'email', 'Sal Test', 'sales', false, 5) ->> 'refused', app.staff_from_sso(sal, m ->> 'email', 'Sal Test', 'sales', false, 6) ->> 'refused', (select active from app.staff where id = sal)), 'true true f');
  perform test.eq('a newer one does', app.staff_from_sso(sal, m ->> 'email', 'Sal Test', 'sales', false, 7) ->> 'active', 'true');
  perform app.staff_sync(jsonb_build_object('staff_id', sal, 'status', 'ended', 'mv', 6));
  perform test.eq('an older word of the hub that comes late ends nobody', (select active::text from app.staff where id = sal), 'true');
  perform app.staff_sync(m || jsonb_build_object('staff_id', test.id('sso-late'), 'email', 'late@example.test', 'status', 'ended', 'mv', 3));
  perform test.eq('nor the first sign-in of somebody ended meanwhile', app.staff_from_sso(test.id('sso-late'), 'late@example.test', 'Late', 'sales', false, 3) ->> 'refused', 'true');
  perform app.staff_app_code_make(sal, 'sid-late', 0, 6, encode(sha256('code-late'), 'hex')); perform app.staff_sessions_end(sal);
  perform test.eq('nor the app code they had in hand', app.staff_app_code_trade(encode(sha256('code-late'), 'hex'), encode(sha256('tok-late'), 'hex'), 'Phone', 'ios') ->> 'ok', 'false');
  m := m || '{"mv":8}';
  perform test.throws('a message without a status is refused', format('select app.staff_sync(%L)', m), 'active or ended');
  perform app.staff_sync(m || '{"status":"ended"}');
  perform app.session_revoke('sid-9', 'hub');
  perform test.eq('a revoked session is known', (app.staff_state(adm, 'sid-9') ->> 'revoked')::boolean, true);
  perform test.throws('an unknown staff role is refused', 'select app.staff_from_sso(gen_random_uuid(), ''x@example.test'', ''X'', ''wizard'')', 'staff_role_known');
  perform test.eq('sso makes the staff row', app.staff_from_sso(test.id('sso'), 'New@Example.test', 'New Person', 'support') ->> 'role', 'support');

  -- visitors
  perform app.track_event('{"visitor":"abc123456789","path":"/product/x","kind":"view"}');
  perform app.track_event('{"visitor":"abc123456789","path":"/checkout","kind":"checkout"}');
  perform app.track_event('{"visitor":"abc123456789","path":"no-slash"}');
  perform test.eq('live visitors groups by visitor', jsonb_array_length(app.visitors_live()), 1);
  perform test.eq('intent score adds up (3 + 15)', (app.visitors_live() -> 0 ->> 'score')::int, 18);
  perform test.eq('the visitor key is shortened for staff', length(app.visitors_live() -> 0 ->> 'visitor'), 8);
  perform test.ok('rate limit allows then refuses', app.rate_check('t:1', 2, '1 minute') and app.rate_check('t:1', 2, '1 minute') and not app.rate_check('t:1', 2, '1 minute'));
  perform test.ok('place facts for a seeded place', app.seo_place('toronto') ->> 'name' = 'Toronto' and app.seo_place('toronto') -> 'carrier' = 'null'::jsonb);
  perform test.ok('an unknown place is null', app.seo_place('atlantis') is null);
  perform test.ok('daily purge runs', app.daily_purge() ? 'rate');
end $$;
do $$
declare o jsonb; pid uuid := (select id from zil.products order by name limit 1);
begin
  o := app.order_create(jsonb_build_object('name', 'Una Test', 'email', 'una@example.test', 'shipping_address', '{"line1":"3 Test Rd","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Black', 'sizes', '{"M":10}'::jsonb, 'quantity', 10, 'print_method', 'dtf', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 1000, 'unit_cents', 1800, 'setup_cents', 0, 'line_total_cents', 18000))));
  perform test.eq('no reminder in the first hour', app.orders_unpaid_remind(), 0);
  update zil.orders set created_at = now() - interval '2 hours' where id = (o ->> 'id')::uuid;
  perform test.eq('one reminder for an unpaid checkout', app.orders_unpaid_remind(), 1);
  perform test.eq('the reminder is sent once', app.orders_unpaid_remind(), 0);
  perform test.eq('the reminder email is queued', (select count(*) from zil.email_jobs where template = 'customer_continue_order' and to_address = 'una@example.test'), 1::bigint);
  perform test.ok('a healthy site has no problem', app.site_watch() -> 'problem' = 'null'::jsonb);
  insert into app.notification_outbox (to_address, subject, html, body_text, category, send_after) values ('x@example.test', 's', 'h', 't', 'transactional', now() - interval '40 minutes');
  perform test.ok('a stuck queue is a problem', app.site_watch() ->> 'problem' like 'Emails have been waiting%');
  perform app.site_watch();
  perform test.eq('the alert email is sent once', (select count(*) from zil.email_jobs where template = 'staff_site_alert'), 1::bigint);
  delete from app.notification_outbox where to_address = 'x@example.test';
  perform app.site_watch();
  perform test.eq('recovery is announced', (select count(*) from zil.email_jobs where template = 'staff_site_recovered'), 1::bigint);
  perform app.job_ran('outbox', false, 12, 'boom'); perform app.job_ran('outbox', false, 12, 'boom');
  perform test.eq('a failed job emails staff once a day', (select count(*) from zil.email_jobs where template = 'staff_job_failed'), 1::bigint);
  perform app.signin_request('una@example.test', encode(sha256('u1'), 'hex'));
  perform app.signin_verify(encode(sha256('u1'), 'hex'), encode(sha256('us1'), 'hex'));
  perform test.eq('a sign-in to an existing account sends the security notice', (select count(*) from zil.email_jobs where template = 'account_security_notice' and to_address = 'una@example.test'), 1::bigint);
end $$;
