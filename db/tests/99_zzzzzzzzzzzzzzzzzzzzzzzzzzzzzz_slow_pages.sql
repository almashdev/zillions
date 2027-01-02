-- 0251 (failed-page-told): the time of each page, one To do for a slow one, and its end.
select test.suite('slow pages');
select test.mk_staff('Pam Pages', 'admin'), test.mk_staff('Sam Pages', 'sales');
update app.todo set done_at = now() where source = 'slow_pages' and done_at is null;
delete from app.page_time where true; delete from app.page_time_day where true;
create function pg_temp.opened(p_route text, p_ms integer, n integer, p_at timestamptz) returns void language sql as $$ insert into app.page_time (at, route, ms) select p_at + make_interval(secs => g), p_route, p_ms from generate_series(1, n) g $$;
create function pg_temp.noon(n integer) returns timestamptz language sql as $$ select (app.today() - n)::timestamp at time zone 'America/Toronto' + interval '12 hours' $$;
create function pg_temp.todo() returns text language sql as $$ select string_agg(title || ' | ' || role || ' | ' || url || ' | ' || case when done_at is null then 'open' else 'done' end, ' & ' order by created_at) from app.todo where source = 'slow_pages' $$;
select test.eq('only a pattern and a time are kept', app.page_time_add('[{"route": "/staff/leads/[id]", "ms": 120}, {"route": "/staff/leads?q=mia@example.test", "ms": 9}, {"route": "/staff", "ms": "x"}, {"route": "/staff", "ms": -1}]'), 1);
delete from app.page_time where true;
select pg_temp.opened('/staff/inbox', 5200, 6, pg_temp.noon(1)), pg_temp.opened('/staff', 300, 40, pg_temp.noon(1)), pg_temp.opened('/staff/search', 9000, 4, pg_temp.noon(1));
select test.eq('one slow page: the other is fast, the third was opened too little', app.slow_pages_job() ->> 'slow', '1');
select app.slow_pages_job();
select test.eq('one To do for Admin that opens the list', pg_temp.todo(), 'Slow staff pages on ' || to_char(app.today() - 1, 'Mon FMDD') || ': /staff/inbox 5.2 s (opened 6 times) | admin | /admin/ops#pages | open');
select pg_temp.opened('/staff/inbox', 400, 3, now() - interval '5 minutes') where now() - interval '5 minutes' >= app.today()::timestamp at time zone 'America/Toronto'; select app.slow_pages_job();
select test.ok('three fast openings are too few to close it', pg_temp.todo() like '%| open');
select test.eq('the list for Admin: slowest first, with its mark', (select string_agg(concat_ws(' ', x ->> 'route', x ->> 'openings', x ->> 'slow'), ', ') from jsonb_array_elements(app.door(test.id('staff:Pam Pages'), 'aal2', 'admin_read', 'ops', '{}') -> 'pages' -> 'rows') x where x ->> 'route' <> '/staff/inbox'), '/staff/search 4 false, /staff 40 false');
select test.throws('not for Sales', $$ select app.door(test.id('staff:Sam Pages'), 'aal2', 'admin_read', 'ops', '{}') $$, 'This is for administrators.');
insert into app.page_time (at, route, ms) select greatest(now() - interval '1 second', app.today()::timestamp at time zone 'America/Toronto'), '/staff/inbox', 400 from generate_series(1, 5);
select app.slow_pages_job();
select test.ok('five fast ones close it', pg_temp.todo() like '%| done');
-- the limit comes from Settings
create temp table keep_sp as select value from zil.settings where key = 'slow_pages';
update zil.settings set value = '{"seconds": 0.5, "openings": 3}' where key = 'slow_pages';
select test.eq('a lower limit counts more', (select limit_ms || ' ' || openings from app._slow_pages_rule()), '500 3');
update zil.settings set value = (select value from keep_sp) where key = 'slow_pages';
select test.ok('the page times are closed to everybody', not has_table_privilege('service_role', 'app.page_time', 'select') and not has_table_privilege('authenticated', 'app.page_time', 'select') and not has_function_privilege('service_role', 'app.slow_pages_tick(timestamptz)', 'execute'));
delete from app.page_time where true; delete from app.page_time_day where true;
