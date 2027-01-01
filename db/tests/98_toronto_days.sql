select test.suite('98 Toronto days');
-- The database runs on world time. At 9 in our evening its current_date is tomorrow: a job due today would show as late (migration 0203).
select test.eq('9 in the evening is still today, in winter', app.today('2026-12-27 02:00+00'), date '2026-12-26');
select test.eq('and in summer', app.today('2026-07-02 01:00+00'), date '2026-07-01');
select test.eq('after midnight it is the next day', app.today('2026-12-27 05:00+00'), date '2026-12-27');
select test.eq('no function asks for the day of the world: use app.today()',
  (select coalesce(string_agg(p.oid::regprocedure::text, ', ' order by 1), '') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname in ('app', 'zil') and p.prokind in ('f', 'p') and pg_get_functiondef(p.oid) ~* '\mcurrent_date\M|\mnow\(\)::date|_at::date'), '');
