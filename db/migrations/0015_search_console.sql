-- Search Console, from @almash/kit sql/gsc.sql.tmpl (users table: app.staff). Zillions keeps its stricter rule: the site's
-- role reaches these tables only through the functions below. The sync begin and finish follow CarmaCars
-- 2640_r42_search_console (server_gsc_sync_begin, server_gsc_sync_finish), without the copy queue's writer.
set local check_function_bodies = off;

create table if not exists app.gsc_link (
  id              boolean primary key default true check (id),
  status          text not null default 'not_connected' check (status in ('not_connected', 'connected', 'error')),
  account_email   text,
  property        text check (property is null or length(property) <= 300),
  connected_at    timestamptz,
  connected_by    uuid references app.staff (id) on delete set null,
  last_attempt_at timestamptz,
  last_sync_at    timestamptz,
  last_sync_day   date,
  last_error      text,
  last_error_at   timestamptz,
  window_start    date,
  window_end      date,
  clicks          bigint not null default 0 check (clicks >= 0),
  impressions     bigint not null default 0 check (impressions >= 0),
  ctr             numeric,
  position        numeric,
  sitemap_path    text,
  sitemap_at      timestamptz,
  sitemap_error   text,
  inspected_last  integer not null default 0 check (inspected_last >= 0),
  updated_at      timestamptz not null default now()
);
insert into app.gsc_link (id) values (true) on conflict do nothing;
create index if not exists gsc_link_connected_by on app.gsc_link (connected_by);

create table if not exists app.gsc_page_totals (
  path         text primary key check (path ~ '^/[^ ]*$' and length(path) <= 500),
  clicks       integer not null default 0 check (clicks >= 0),
  impressions  integer not null default 0 check (impressions >= 0),
  ctr          numeric,
  position     numeric,
  window_start date not null,
  window_end   date not null,
  stored_at    timestamptz not null default now()
);

create table if not exists app.gsc_page_queries (
  page         text not null check (page ~ '^/[^ ]*$' and length(page) <= 500),
  query        text not null check (length(query) between 1 and 300),
  clicks       integer not null default 0 check (clicks >= 0),
  impressions  integer not null default 0 check (impressions >= 0),
  ctr          numeric,
  position     numeric,
  window_start date not null,
  window_end   date not null,
  stored_at    timestamptz not null default now(),
  primary key (page, query)
);
create index if not exists gsc_page_queries_query on app.gsc_page_queries (query);

create table if not exists app.gsc_url_inspection (
  path           text primary key check (path ~ '^/[^ ]*$'),
  state          text not null,
  bucket         text not null check (bucket in ('indexed', 'crawled', 'discovered', 'unknown', 'other')),
  sitemap        text,
  last_crawl     timestamptz,
  inspected_at   timestamptz not null default now(),
  pings          integer not null default 0 check (pings >= 0),
  next_ping_at   timestamptz
);

-- Pages worth writing again: ranking at position 8 to 20, or shown at least 50 times with a click rate under 1%.
-- A business with a copy queue fills this from the daily sync (seo/gsc-plan.ts decides); one without may drop it.
create table if not exists app.gsc_rewrite_queue (
  id          bigint generated always as identity primary key,
  ref         text not null check (length(ref) between 1 and 200),
  path        text not null check (path ~ '^/[^ ]*$' and length(path) <= 500),
  reason      text not null check (reason in ('position', 'low_ctr')),
  clicks      integer not null default 0 check (clicks >= 0),
  impressions integer not null default 0 check (impressions >= 0),
  ctr         numeric,
  position    numeric,
  queries     jsonb not null default '[]'::jsonb check (jsonb_typeof(queries) = 'array'),
  status      text not null default 'queued' check (status in ('queued', 'written', 'dropped')),
  queued_at   timestamptz not null default now(),
  queued_day  date not null,
  done_at     timestamptz
);
create index if not exists gsc_rewrite_queue_ref on app.gsc_rewrite_queue (ref, queued_at desc);
create index if not exists gsc_rewrite_queue_day on app.gsc_rewrite_queue (queued_day);

do $$
declare t text;
begin
  foreach t in array array['gsc_link', 'gsc_page_totals', 'gsc_page_queries', 'gsc_url_inspection', 'gsc_rewrite_queue'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;

create or replace function app.gsc_token_set(p_token text) returns void
language plpgsql security definer set search_path = public, app, pg_temp as $$
declare v_id uuid;
begin
  if to_regnamespace('vault') is null then
    if p_token is null then return; end if;
    raise exception 'The vault is not available on this database' using errcode = '55000';
  end if;
  execute 'select id from vault.secrets where name = $1' into v_id using 'google_search_console_refresh_token';
  if p_token is null then
    if v_id is not null then execute 'delete from vault.secrets where id = $1' using v_id; end if;
  elsif v_id is null then
    execute 'select vault.create_secret($1, $2, $3)' using p_token, 'google_search_console_refresh_token', 'Google Search Console for the daily SEO sync';
  else
    execute 'select vault.update_secret($1, $2)' using v_id, p_token;
  end if;
end $$;

create or replace function app.gsc_token() returns text
language plpgsql stable security definer set search_path = public, app, pg_temp as $$
declare v text;
begin
  if to_regnamespace('vault') is null then return null; end if;
  execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into v using 'google_search_console_refresh_token';
  return v;
end $$;
revoke all on function app.gsc_token_set(text), app.gsc_token() from public, anon, authenticated;
grant execute on function app.gsc_token_set(text), app.gsc_token() to service_role;

insert into zil.settings (key, value, label) values
  ('seo', '{"gsc_on": true, "inspect_max": 20, "rewrite_on": true, "indexnow_on": true}'::jsonb || jsonb_build_object('indexnow_key', encode(public.gen_random_bytes(16), 'hex')),
   'Search: Search Console daily sync, URL inspections a day, IndexNow (its key is public by design and served at /indexnow.txt)')
on conflict (key) do nothing;

-- Connect or disconnect. The refresh token goes to the vault (app.gsc_token_set); it is never stored in a table.
create function app.gsc_connect(p_email text, p_by uuid) returns jsonb
language sql security definer set search_path = '' as $$
  update app.gsc_link set status = 'connected', account_email = left(lower(p_email), 200), connected_at = now(), connected_by = p_by, last_error = null, last_error_at = null,
    last_sync_day = null, last_attempt_at = null, updated_at = now() where id
  returning jsonb_build_object('ok', true) $$;

create function app.gsc_disconnect(p_by uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  perform app.gsc_token_set(null);
  update app.gsc_link set status = 'not_connected', account_email = null, property = null, connected_at = null, connected_by = p_by, updated_at = now() where id;
  return jsonb_build_object('ok', true);
end $$;

-- The day's sync is due when connected, switched on, not done today, and not tried in the last hour. p_pages is the
-- site's indexable page list; the answer orders it by the least recently inspected first.
create function app.gsc_begin(p_pages text[] default '{}') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare l app.gsc_link; s jsonb := coalesce(app.setting('seo'), '{}'::jsonb); v_today date := (now() at time zone 'America/Toronto')::date;
begin
  select * into l from app.gsc_link where id for update;
  if l.status = 'not_connected' or not coalesce((s ->> 'gsc_on')::boolean, true) or l.last_sync_day = v_today
     or (l.last_attempt_at is not null and l.last_attempt_at > now() - interval '1 hour') then
    return jsonb_build_object('due', false, 'connected', l.status <> 'not_connected');
  end if;
  update app.gsc_link set last_attempt_at = now(), updated_at = now() where id;
  return jsonb_build_object('due', true, 'connected', true, 'refresh_token', app.gsc_token(), 'property', l.property,
    'inspect_max', coalesce((s ->> 'inspect_max')::integer, 20), 'rewrite_on', coalesce((s ->> 'rewrite_on')::boolean, true),
    'pages', (select coalesce(jsonb_agg(x.path order by i.inspected_at nulls first, x.ord), '[]'::jsonb)
              from unnest(p_pages) with ordinality x(path, ord) left join app.gsc_url_inspection i on i.path = x.path where x.path ~ '^/[^ ]*$'));
end $$;

create function app.gsc_finish(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'America/Toronto')::date; v_ws date; v_we date;
begin
  if not coalesce((p ->> 'ok')::boolean, false) then
    update app.gsc_link set status = case when coalesce((p ->> 'reconnect')::boolean, false) then 'error' else status end,
      last_error = left(p ->> 'error', 300), last_error_at = now(), updated_at = now() where id;
    if coalesce((p ->> 'reconnect')::boolean, false) then
      perform app.email_staff('staff_site_alert', jsonb_build_object('problem', 'Google Search Console needs to be connected again (Admin, Search).'), 'gsc_reconnect:' || v_today);
    end if;
    return jsonb_build_object('ok', false);
  end if;
  v_ws := (p ->> 'window_start')::date; v_we := (p ->> 'window_end')::date;
  delete from app.gsc_page_totals where true;
  insert into app.gsc_page_totals (path, clicks, impressions, ctr, position, window_start, window_end)
  select left(x ->> 'path', 500), (x ->> 'clicks')::numeric::integer, (x ->> 'impressions')::numeric::integer, (x ->> 'ctr')::numeric, (x ->> 'position')::numeric, v_ws, v_we
  from jsonb_array_elements(coalesce(p -> 'pages', '[]'::jsonb)) x where x ->> 'path' ~ '^/[^ ]*$' on conflict (path) do nothing;
  delete from app.gsc_page_queries where true;
  insert into app.gsc_page_queries (page, query, clicks, impressions, ctr, position, window_start, window_end)
  select left(x ->> 'path', 500), left(x ->> 'query', 300), (x ->> 'clicks')::numeric::integer, (x ->> 'impressions')::numeric::integer, (x ->> 'ctr')::numeric, (x ->> 'position')::numeric, v_ws, v_we
  from jsonb_array_elements(coalesce(p -> 'rows', '[]'::jsonb)) x where x ->> 'path' ~ '^/[^ ]*$' and length(x ->> 'query') between 1 and 300 on conflict (page, query) do nothing;
  insert into app.gsc_url_inspection (path, state, bucket, sitemap, last_crawl, inspected_at)
  select x ->> 'path', coalesce(x ->> 'state', 'unknown'), case when x ->> 'bucket' in ('indexed', 'crawled', 'discovered', 'unknown', 'other') then x ->> 'bucket' else 'other' end,
    x ->> 'sitemap', nullif(x ->> 'last_crawl', '')::timestamptz, now()
  from jsonb_array_elements(coalesce(p -> 'inspected', '[]'::jsonb)) x where x ->> 'path' ~ '^/[^ ]*$'
  on conflict (path) do update set state = excluded.state, bucket = excluded.bucket, sitemap = excluded.sitemap, last_crawl = excluded.last_crawl, inspected_at = now();
  insert into app.gsc_rewrite_queue (ref, path, reason, clicks, impressions, ctr, position, queries, queued_day)
  select left(x ->> 'path', 200), left(x ->> 'path', 500), x ->> 'reason', (x ->> 'clicks')::numeric::integer, (x ->> 'impressions')::numeric::integer, (x ->> 'ctr')::numeric, (x ->> 'position')::numeric,
    coalesce(x -> 'queries', '[]'::jsonb), v_today
  from jsonb_array_elements(coalesce(p -> 'candidates', '[]'::jsonb)) x
  where x ->> 'reason' in ('position', 'low_ctr') and x ->> 'path' ~ '^/[^ ]*$'
    and not exists (select 1 from app.gsc_rewrite_queue q where q.path = x ->> 'path' and q.status = 'queued');
  update app.gsc_link set status = 'connected', property = left(p ->> 'property', 300), last_sync_at = now(), last_sync_day = v_today, last_error = nullif(p ->> 'warning', ''),
    last_error_at = case when nullif(p ->> 'warning', '') is null then null else now() end, window_start = v_ws, window_end = v_we,
    clicks = coalesce((p -> 'totals' ->> 'clicks')::numeric::bigint, 0), impressions = coalesce((p -> 'totals' ->> 'impressions')::numeric::bigint, 0),
    ctr = (p -> 'totals' ->> 'ctr')::numeric, position = (p -> 'totals' ->> 'position')::numeric,
    sitemap_path = p -> 'sitemap' ->> 'path', sitemap_at = case when (p -> 'sitemap' ->> 'ok')::boolean then now() else sitemap_at end, sitemap_error = p -> 'sitemap' ->> 'error',
    inspected_last = jsonb_array_length(coalesce(p -> 'inspected', '[]'::jsonb)), updated_at = now() where id;
  return jsonb_build_object('ok', true);
end $$;

-- What Admin, Search shows: the connection, the totals, the top pages and queries, index states and the pages worth rewriting.
create function app.gsc_overview() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'link', (select to_jsonb(l) - 'connected_by' from app.gsc_link l where l.id),
    'pages', (select coalesce(jsonb_agg(to_jsonb(t) order by t.clicks desc, t.impressions desc), '[]'::jsonb) from (select path, clicks, impressions, ctr, position from app.gsc_page_totals order by clicks desc, impressions desc limit 50) t),
    'queries', (select coalesce(jsonb_agg(to_jsonb(t) order by t.impressions desc), '[]'::jsonb) from (select query, sum(clicks) as clicks, sum(impressions) as impressions from app.gsc_page_queries group by query order by sum(impressions) desc limit 50) t),
    'index', (select coalesce(jsonb_object_agg(bucket, n), '{}'::jsonb) from (select bucket, count(*) as n from app.gsc_url_inspection group by bucket) b),
    'rewrite', (select coalesce(jsonb_agg(to_jsonb(t) order by t.impressions desc), '[]'::jsonb) from (select path, reason, clicks, impressions, position, queued_day from app.gsc_rewrite_queue where status = 'queued' order by impressions desc limit 50) t)) $$;

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.prokind = 'f' and p.proname like 'gsc\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

update app.schema_marker set version = 15, applied_at = now();
