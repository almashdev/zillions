select test.suite('45 staff app restore');
select test.mk_staff('rstsales', 'sales') as sales \gset
select test.mk_staff('rstother', 'sales') as other \gset
select repeat('1', 64) as t1, repeat('2', 64) as t2 \gset
select app.staff_app_code_make(:'sales', 'sid-r1', extract(epoch from now())::bigint, 1::bigint, repeat('3', 64));
select app.staff_app_code_trade(repeat('3', 64), :'t1', 'Test phone', 'ios');

select test.eq('an active person is not paused', app.staff_app_paused(:'t1'), false);
select test.throws('an active person cannot ask', format($$select app.staff_app_restore_ask('%s', 'I was away on leave')$$, :'t1'), 'not suspended');
update app.staff set suspended_at = now() where id = :'sales';
select test.eq('a paused person is known by the token they held', app.staff_app_paused(:'t1'), true);
select test.eq('an unknown token is nobody', app.staff_app_paused(:'t2'), false);
select test.throws('an unknown token cannot ask', format($$select app.staff_app_restore_ask('%s', 'I was away on leave')$$, :'t2'), 'not suspended');
select test.throws('a note is needed', format($$select app.staff_app_restore_ask('%s', 'no')$$, :'t1'), 'few words');
select test.eq('the ask is recorded', app.staff_app_restore_ask(:'t1', 'I was away on leave') ->> 'ok', 'true');
select test.ok('an Admin to do waits for it', exists (select 1 from app.todo where source = 'restore:' || :'sales' and done_at is null));
select test.eq('the token still opens nothing', app.staff_app_token_state(:'t1') ->> 'ok', 'false');
select test.ok('only the server may call them', not has_function_privilege('anon', 'app.staff_app_restore_ask(text, text)', 'execute') and not has_function_privilege('authenticated', 'app.staff_app_paused(text)', 'execute'));
