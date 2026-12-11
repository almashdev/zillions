select test.suite('44 staff app sign-in');
select test.mk_staff('appsales', 'sales') as sales \gset
select test.mk_staff('appother', 'sales') as other \gset
select repeat('a', 64) as c1, repeat('b', 64) as t1, repeat('c', 64) as c2, repeat('d', 64) as t2, repeat('e', 64) as c3 \gset

select test.throws('a break-glass session cannot open the app', format($$select app.staff_app_code_make('%s', 'bg-abc', 100::bigint, 1::bigint, '%s')$$, :'sales', :'c1'), 'emergency');
select test.throws('an unknown person gets no code', format($$select app.staff_app_code_make('%s', 'sid-1', 100::bigint, 1::bigint, '%s')$$, gen_random_uuid(), :'c1'), 'do not have access');
select app.staff_app_code_make(:'sales', 'sid-1', extract(epoch from now())::bigint, 1::bigint, :'c1');
select test.eq('the code lives two minutes', (select (expires_at - created_at) from app.staff_app_code where code_hash = :'c1'), interval '2 minutes');

select test.eq('a wrong code is refused', app.staff_app_code_trade(repeat('f', 64), :'t1', 'Test phone', 'ios') ->> 'ok', 'false');
select test.eq('the right code makes a token', app.staff_app_code_trade(:'c1', :'t1', 'Test phone', 'android') ->> 'ok', 'true');
select test.eq('a code works once', app.staff_app_code_trade(:'c1', :'t2', 'Test phone', 'ios') ->> 'ok', 'false');
select test.eq('the token is bound to the staff row', app.staff_app_token_state(:'t1') ->> 'staff_id', :'sales');
select test.ok('the token slides to 12 hours and stops at 30 days', (select expires_at <= now() + interval '12 hours 1 minute' and hard_expires_at > now() + interval '29 days' from app.staff_app_token where token_hash = :'t1'));
select test.ok('only hashes are stored', not exists (select 1 from app.staff_app_token where token_hash !~ '^[0-9a-f]{64}$'));

-- sliding: used 11 hours in, it is good for 12 more, never past the hard end
update app.staff_app_token set last_used_at = now() - interval '2 minutes', expires_at = now() + interval '1 hour' where token_hash = :'t1';
select app.staff_app_token_state(:'t1');
select test.ok('use slides the life', (select expires_at > now() + interval '11 hours' from app.staff_app_token where token_hash = :'t1'));
update app.staff_app_token set last_used_at = now() - interval '2 minutes', hard_expires_at = now() + interval '1 hour' where token_hash = :'t1';
select app.staff_app_token_state(:'t1');
select test.ok('the slide stops at the 30 day end', (select expires_at <= hard_expires_at from app.staff_app_token where token_hash = :'t1'));
update app.staff_app_token set hard_expires_at = now() + interval '29 days' where token_hash = :'t1';

select test.eq('an unknown token is refused', app.staff_app_token_state(repeat('9', 64)) ->> 'ok', 'false');
select app.staff_app_token_checked(:'t1', 5::bigint, 3::bigint);
select test.eq('a hub check is recorded', app.staff_app_token_state(:'t1') ->> 'mv', '3');

-- an ended hub session ends the token at once
select app.session_revoke('sid-1', 'test');
select test.eq('a revoked hub session ends the app token', app.staff_app_token_state(:'t1') ->> 'ok', 'false');
select test.throws('and cannot mint a new code', format($$select app.staff_app_code_make('%s', 'sid-1', 100::bigint, 1::bigint, '%s')$$, :'sales', :'c2'), 'ended');

-- suspending ends access at once
select app.staff_app_code_make(:'sales', 'sid-2', extract(epoch from now())::bigint, 1::bigint, :'c2');
select app.staff_app_code_trade(:'c2', :'t2', 'Test phone', 'ios');
select test.eq('a second token works', app.staff_app_token_state(:'t2') ->> 'ok', 'true');
update app.staff set suspended_at = now() where id = :'sales';
select test.eq('a suspended person is refused at once', app.staff_app_token_state(:'t2') ->> 'ok', 'false');
update app.staff set suspended_at = null where id = :'sales';
select test.eq('and stays refused: the token ended', app.staff_app_token_state(:'t2') ->> 'ok', 'false');

-- an expired code is refused; sign out ends a token; end all
select app.staff_app_code_make(:'other', 'sid-3', extract(epoch from now())::bigint, 1::bigint, :'c3');
update app.staff_app_code set expires_at = now() - interval '1 second' where code_hash = :'c3';
select test.eq('an expired code is refused', app.staff_app_code_trade(:'c3', repeat('1', 64), 'P', 'ios') ->> 'ok', 'false');
select app.staff_app_code_make(:'other', 'sid-4', extract(epoch from now())::bigint, 1::bigint, repeat('2', 64));
select app.staff_app_code_trade(repeat('2', 64), repeat('3', 64), 'P', 'ios');
select app.staff_app_token_end(repeat('3', 64));
select test.eq('sign out ends the token', app.staff_app_token_state(repeat('3', 64)) ->> 'ok', 'false');
select test.ok('the sign-in is in the audit log', exists (select 1 from app.audit_log where actor = :'sales' and action = 'staff_app_sign_in'));
select test.ok('the tables are closed to the site role', not has_table_privilege('service_role', 'app.staff_app_token', 'select') and not has_table_privilege('anon', 'app.staff_app_code', 'select'));
