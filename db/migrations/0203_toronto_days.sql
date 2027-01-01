-- 0203 (REQ-037, REQ-120): a day in the database is a day in Toronto.
-- The database runs on world time, so from 7 or 8 in our evening current_date was already tomorrow: a job due today showed as late, reminders went
-- out a day early, and the dates of a new job counted from the next day. Every function asks app.today() now; a test keeps current_date out.

create function app.today(p_at timestamptz default now()) returns date language sql stable set search_path = pg_catalog, pg_temp as
$$ select (p_at at time zone 'America/Toronto')::date $$;
revoke all on function app.today(timestamptz) from public, anon, authenticated;
grant execute on function app.today(timestamptz) to service_role;

do $$
declare f record; v text; n integer := 0;
begin
  for f in select p.oid, pg_get_functiondef(p.oid) as def from pg_proc p join pg_namespace s on s.oid = p.pronamespace
           where s.nspname in ('app', 'zil') and p.prokind in ('f', 'p') and p.oid <> 'app.today(timestamptz)'::regprocedure loop
    v := regexp_replace(f.def, '\mcurrent_date\M', 'app.today()', 'gi');
    v := regexp_replace(v, '\mnow\(\)::date', 'app.today()', 'g');
    v := regexp_replace(v, '\m([a-z0-9_]+\.created_at)::date', 'app.today(\1)', 'g');
    if v <> f.def then execute v; n := n + 1; end if;
  end loop;
  if n < 25 then raise exception 'only % functions asked for the day of the world', n; end if;
end $$;

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare
  d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then
    raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120);
  end if;
  execute replace(d, p_old, p_new);
end $$;

-- the day somebody reads in an email: the day a payout is released, the day points or a game code end
select pg_temp.patch_fn('app.job_step(uuid, text, text, jsonb, uuid)'::regprocedure, $o$to_char(now() + make_interval(days => v_hold), 'FMMonth FMDD')$o$, $n$to_char(app.today() + v_hold, 'FMMonth FMDD')$n$);
select pg_temp.patch_fn('app.rewards_job()'::regprocedure, $o$to_char(r.last_at + make_interval(months => v_months), 'FMMonth FMDD, YYYY')$o$, $n$to_char(app.today(r.last_at) + make_interval(months => v_months), 'FMMonth FMDD, YYYY')$n$);
do $$ begin   -- twice in one function: the email and the answer on the page
  perform pg_temp.patch_fn('app.game_claim(jsonb)'::regprocedure, $o$to_char(v_exp, 'FMMonth FMDD, YYYY')$o$, $n$to_char(app.today(v_exp), 'FMMonth FMDD, YYYY')$n$);
end $$;

update app.schema_marker set version = 203, applied_at = now();
