-- Slow pages are measured and told (from the kit: src/page-time and sql/slow-pages.sql.tmpl, as it is).
-- A page that fails made a To do already; a page that only takes long told nobody. Now the server times every page of staff, Admin, the
-- customer's account, print shops, partners and investors. One To do for Admin names the slowest of the day before, and closes by itself.
-- Ours: the setting "slow_pages", the words of the To do, its end, and the list on Admin, Server.
-- Requests of the native app's desks are data, not pages, so they are not in it: they read the same lists.
-- Test: db/tests/99_zzzzzzzzzzzzzzzzzzzzzzzzzzzzzz_slow_pages.sql.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;


-- Slow staff pages (REQ-150): how long each page took to open, by its pattern and nothing else: no person, no number of a record, no search.
-- Once a day one To do names the slowest pages of the day before. Apply after alerts.sql.tmpl. America/Toronto: the business's own.
-- The server's side: src/page-time. Kept seven days.
create table app.page_time (
  id    bigint generated always as identity primary key,
  at    timestamptz not null default now(),
  route text not null check (route ~ '^/[A-Za-z0-9/_.\[\]-]{1,119}$'),
  ms    integer not null check (ms between 0 and 600000)
);
create index page_time_at on app.page_time (at);
-- the days that were looked at, with the pages that were slow: a day is never told twice
create table app.page_time_day (
  day   date primary key,
  pages jsonb not null,
  at    timestamptz not null default now()
);
alter table app.page_time enable row level security;
alter table app.page_time_day enable row level security;
revoke all on app.page_time, app.page_time_day from public, anon, authenticated;

-- ---- what Zillions says itself
insert into zil.settings (key, value, label) values ('slow_pages', '{"seconds": 4, "openings": 5}', 'Slow pages: from how many seconds a page is slow, and how many openings a day it needs to count')
on conflict (key) do nothing;
insert into app.todo_rule (src, role, admin_only) values ('slow_pages', 'admin', 'Only an Admin sees how fast the pages open.');
create function app._slow_pages_rule() returns table (limit_ms integer, openings integer)
language sql stable set search_path = app, pg_temp as $$
  select greatest(coalesce((app.setting('slow_pages') ->> 'seconds')::numeric, 4) * 1000, 500)::integer, greatest(coalesce((app.setting('slow_pages') ->> 'openings')::integer, 5), 1) $$;
create function app._slow_pages_todo(p_title text) returns void
language sql security definer set search_path = app, pg_temp as $$
  insert into app.todo (title, priority, source, kind, role, detail, url, due)
  values (p_title, 2, 'slow_pages', 'task', 'admin', 'A quarter of its openings took longer than the limit in Settings. The list of pages shows each one. This closes by itself when they open fast again.', '/admin/ops#pages', app.today() + 2) $$;

-- p: [{route, ms}], at most 1000 in one call. What is no route or no time is left out.
create function app.page_time_add(p jsonb) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer;
begin
  insert into app.page_time (route, ms)
  select x ->> 'route', least((x ->> 'ms')::numeric, 600000)::integer
    from (select x from jsonb_array_elements(case when jsonb_typeof(p) = 'array' then p else '[]' end) x limit 1000) q
   where x ->> 'route' ~ '^/[A-Za-z0-9/_.\[\]-]{1,119}$' and case when jsonb_typeof(x -> 'ms') = 'number' then (x ->> 'ms')::numeric >= 0 else false end;
  get diagnostics n = row_count;
  return n;
end $$;

-- The job, every hour: looks once at the day before. A page is slow when a quarter of its openings took longer than the limit, so one cold
-- start does not count. While the last To do is open it gets the new words: there is never a second one. Answers how many pages were slow.
create function app.slow_pages_tick(p_now timestamptz default now()) returns integer
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_day date := (p_now at time zone 'America/Toronto')::date - 1; v_pages jsonb; v_title text; r record;
begin
  select * into r from app._slow_pages_rule();
  select coalesce(jsonb_agg(jsonb_build_object('route', q.route, 'ms', q.ms, 'openings', q.n) order by q.ms desc, q.route), '[]') into v_pages
    from (select t.route, count(*) as n, round(percentile_cont(0.75) within group (order by t.ms))::integer as ms from app.page_time t
           where t.at >= v_day::timestamp at time zone 'America/Toronto' and t.at < (v_day + 1)::timestamp at time zone 'America/Toronto'
           group by t.route having count(*) >= r.openings) q where q.ms > r.limit_ms;
  insert into app.page_time_day (day, pages) values (v_day, v_pages) on conflict (day) do nothing;
  if not found then return 0; end if;
  delete from app.page_time where at < p_now - interval '7 days';
  delete from app.page_time_day where day < v_day - 30;
  if v_pages = '[]' then return 0; end if;
  select left(format('Slow staff pages on %s: %s', to_char(v_day, 'Mon FMDD'), string_agg(format('%s %s s (opened %s times)', x ->> 'route', round((x ->> 'ms')::numeric / 1000, 1), x ->> 'openings'), ', ' order by n)), 200)
    into v_title from jsonb_array_elements(v_pages) with ordinality y(x, n) where n <= 3;
  update app.todo set title = v_title where source = 'slow_pages' and done_at is null;
  if not found then perform app._slow_pages_todo(v_title); end if;
  return jsonb_array_length(v_pages);
end $$;

-- The job: the kit's look at the day before, then the To do closes when each page it names is fast again. A page is fast again when its newest
-- openings after that day keep the limit, as many as the setting asks. A page nobody opens any more stops counting after seven days.
create function app.slow_pages_job() returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare n integer := app.slow_pages_tick(); r record; d app.page_time_day; v_left integer;
begin
  if not exists (select 1 from app.todo where source = 'slow_pages' and done_at is null) then return jsonb_build_object('slow', n); end if;
  select * into r from app._slow_pages_rule();
  select * into d from app.page_time_day where pages <> '[]' order by day desc limit 1;
  select count(*) into v_left from jsonb_array_elements(coalesce(d.pages, '[]')) x cross join lateral (
      select count(*) as n, percentile_cont(0.75) within group (order by z.ms) as ms from (select t.ms from app.page_time t where t.route = x ->> 'route' and t.at >= (d.day + 1)::timestamp at time zone 'America/Toronto' order by t.at desc limit r.openings) z) w
   where d.day > app.today() - 8 and (w.n < r.openings or w.ms > r.limit_ms);
  if v_left = 0 then update app.todo set done_at = now() where source = 'slow_pages' and done_at is null; perform app.live_bump(array['todos']); end if;
  return jsonb_build_object('slow', n, 'left', v_left);
end $$;

-- the last seven days by page, the slowest first (Admin, Server)
create function app.page_times_view() returns jsonb
language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('limit_ms', max(u.limit_ms), 'openings', max(u.openings), 'rows', coalesce(jsonb_agg(jsonb_build_object('route', q.route, 'openings', q.n, 'usual_ms', q.half, 'slow_ms', q.ms, 'slow', q.n >= u.openings and q.ms > u.limit_ms) order by q.ms desc, q.route) filter (where q.route is not null), '[]'::jsonb))
    from app._slow_pages_rule() u left join (select route, count(*) as n, round(percentile_cont(0.5) within group (order by ms))::integer as half, round(percentile_cont(0.75) within group (order by ms))::integer as ms from app.page_time group by route order by 4 desc limit 40) q on true $$;
select pg_temp.patch_fn('app.ops_overview()'::regprocedure, $o$jsonb_build_object($o$, $n$jsonb_build_object('pages', app.page_times_view(), $n$);

do $$ declare f regprocedure; begin
  for f in select p.oid::regprocedure from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('_slow_pages_rule', '_slow_pages_todo', 'page_time_add', 'slow_pages_tick', 'slow_pages_job', 'page_times_view') loop
    execute format('revoke all on function %s from public, anon, authenticated, service_role', f);
  end loop;
end $$;
grant execute on function app.page_time_add(jsonb), app.slow_pages_job() to service_role;

update app.schema_marker set version = 251, applied_at = now();
