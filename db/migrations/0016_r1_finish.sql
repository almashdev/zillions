-- The rest of R1: two more discount games, texts through the hub gateway, the break-glass admin sign-in, server
-- heartbeats (backups, restore test, disk) with their watch, daily usage, the IndexNow queue, and every Ontario place.
-- Games from CarmaCars 0100_games3_chat_greeting (coin flip, dice roll). Texts follow the shared line rules: this
-- database never holds a phone key; a text is a row the tick hands to the hub (POST /internal/v1/comms/text).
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

-- ---------------------------------------------------------------- games: coin flip and dice roll
alter table zil.game_plays drop constraint game_plays_kind_check;
alter table zil.game_plays add constraint game_plays_kind_check check (kind in ('wheel', 'scratch', 'cups', 'coin', 'dice'));
update zil.settings set value = value || '{"kinds": ["wheel", "scratch", "cups", "coin", "dice"]}'::jsonb, updated_at = now() where key = 'game';
select pg_temp.patch_fn('app.game_start(jsonb)'::regprocedure, $o$v_kinds text[] := array['wheel', 'scratch', 'cups'];$o$,
  $n$v_kinds text[] := coalesce((select array_agg(k) from jsonb_array_elements_text(case when jsonb_typeof(g -> 'kinds') = 'array' then g -> 'kinds' else '[]'::jsonb end) k
    where k in ('wheel', 'scratch', 'cups', 'coin', 'dice')), array['wheel', 'scratch', 'cups', 'coin', 'dice']);$n$);
select pg_temp.patch_fn('app.game_start(jsonb)'::regprocedure, $o$v_kinds[1 + floor(random() * 3)::integer]$o$, $n$v_kinds[1 + floor(random() * cardinality(v_kinds))::integer]$n$);

-- ---------------------------------------------------------------- texts through the hub
create table zil.text_outbox (
  id         uuid primary key default gen_random_uuid(),
  to_phone   text not null check (to_phone ~ '^\+[0-9]{8,15}$'),
  body       text not null check (length(body) between 1 and 600),
  kind       text not null default 'transactional' check (kind in ('transactional', 'marketing')),
  signer     text not null check (length(signer) between 1 and 60),
  about_kind text not null check (about_kind in ('order', 'lead')),
  about_id   uuid not null,
  staff_id   uuid references app.staff (id) on delete set null,
  status     text not null default 'queued' check (status in ('queued', 'sent', 'failed', 'held')),
  attempts   integer not null default 0,
  error      text,
  hub_id     text,
  created_at timestamptz not null default now(),
  sent_at    timestamptz
);
create index text_outbox_queue on zil.text_outbox (created_at) where status = 'queued';
create index text_outbox_about on zil.text_outbox (about_kind, about_id, created_at desc);
create index text_outbox_staff on zil.text_outbox (staff_id);
alter table zil.text_outbox enable row level security;
revoke all on zil.text_outbox from public, anon, authenticated;
insert into zil.settings (key, value, label) values
  ('texts', '{"enabled": true, "from_number_id": "shared", "per_person_per_day": 3}', 'Texts: sent through the Almash shared line, signed with the staff member''s first name')
on conflict (key) do nothing;

-- A staff member texts the customer of an order or the person of a lead. The number comes from the record, never from
-- the form. Texts about an open order or lead are transactional; a number that sent STOP still gets those (shared line
-- rule) and never gets marketing. At most per_person_per_day texts to one number a day.
create function app.text_enqueue(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s jsonb := coalesce(app.setting('texts'), '{}'::jsonb); v_kind text := case when p ? 'order' then 'order' else 'lead' end;
  v_id uuid := coalesce(p ->> 'order', p ->> 'lead')::uuid; v_phone text; v_open boolean; v_body text := nullif(trim(p ->> 'body'), ''); v_name text; v_row uuid;
begin
  if not coalesce((s ->> 'enabled')::boolean, true) then raise exception 'Texts are switched off in Settings.' using errcode = '22023'; end if;
  if v_body is null then raise exception 'Write the message first.' using errcode = '22023'; end if;
  if length(v_body) > 480 then raise exception 'The message is too long. Keep it under 480 characters.' using errcode = '22023'; end if;
  if v_kind = 'order' then
    select c.phone, o.status not in ('delivered', 'cancelled', 'refunded') into v_phone, v_open from zil.orders o join zil.customers c on c.id = o.customer_id where o.id = v_id;
  else
    select app.e164(l.phone), l.status in ('new', 'contacted') into v_phone, v_open from app.lead l where l.id = v_id;
  end if;
  if not found then raise exception 'That record does not exist.' using errcode = 'P0002'; end if;
  if v_phone is null then raise exception 'There is no mobile number on this record.' using errcode = '22023'; end if;
  if not v_open then raise exception 'This record is closed, so a text about it cannot be sent.' using errcode = '22023'; end if;
  if (select count(*) from zil.text_outbox where to_phone = v_phone and created_at > now() - interval '1 day' and status <> 'failed') >= coalesce((s ->> 'per_person_per_day')::integer, 3) then
    raise exception 'This person already got the most texts allowed in a day.' using errcode = '22023';
  end if;
  select split_part(name, ' ', 1) into v_name from app.staff where id = p_staff;
  insert into zil.text_outbox (to_phone, body, signer, about_kind, about_id, staff_id) values (v_phone, v_body, coalesce(nullif(v_name, ''), 'The team'), v_kind, v_id, p_staff) returning id into v_row;
  perform app.activity_add('texted', v_kind, v_id::text, 'Text queued', case v_kind when 'order' then '/staff/orders/' else '/staff/leads/' end || v_id, p_staff, coalesce(v_name, 'Staff'));
  return jsonb_build_object('ok', true, 'id', v_row);
end $$;

create function app.texts_take(p_limit integer default 10) returns jsonb
language sql security definer set search_path = '' as $$
  with t as (
    update zil.text_outbox o set attempts = o.attempts + 1
    where o.id in (select id from zil.text_outbox where status = 'queued' and attempts < 5 order by created_at limit least(greatest(p_limit, 1), 50) for update skip locked)
    returning o.id, o.to_phone, o.body, o.kind, o.signer, o.created_at)
  select coalesce(jsonb_agg(jsonb_build_object('id', id, 'to', to_phone, 'body', body, 'kind', kind, 'signer', signer,
    'from_number_id', coalesce(app.setting('texts') ->> 'from_number_id', 'shared')) order by created_at), '[]'::jsonb) from t $$;

-- p_state: sent, retry (stays queued until 5 tries), held (quiet hours or opted out at the hub: not an error), failed.
create function app.text_result(p_id uuid, p_state text, p_hub_id text default null, p_error text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare o zil.text_outbox;
begin
  select * into o from zil.text_outbox where id = p_id for update;
  if not found then return; end if;
  if p_state = 'sent' then
    update zil.text_outbox set status = 'sent', sent_at = now(), hub_id = left(p_hub_id, 100), error = null where id = p_id;
    insert into app.phone_message (id, thread_id, direction, at, body, sent_by, kind)
    values (coalesce(nullif(p_hub_id, ''), 'zil-' || p_id), app.phone_thread_for(o.to_phone), 'out', now(), o.body, o.staff_id, o.kind) on conflict (id) do nothing;
  elsif p_state = 'retry' and o.attempts < 5 then
    update zil.text_outbox set error = left(p_error, 200) where id = p_id;
  else
    update zil.text_outbox set status = case when p_state = 'held' then 'held' else 'failed' end, error = left(coalesce(p_error, 'not sent'), 200) where id = p_id;
  end if;
end $$;

create function app.texts_for(p_kind text, p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'body', t.body, 'signer', t.signer, 'status', t.status, 'error', t.error, 'created_at', t.created_at, 'sent_at', t.sent_at) order by t.created_at desc), '[]'::jsonb)
  from zil.text_outbox t where t.about_kind = p_kind and t.about_id = p_id $$;

-- ---------------------------------------------------------------- break-glass admin (spec 6.6)
-- Set on the server by scripts/break-glass.mjs as the database owner: the site's role can read the hash to check a
-- sign-in and can never set it.
create function app.local_admin_set(p_password_hash text, p_totp_secret text, p_enabled boolean) returns void
language sql security definer set search_path = '' as $$
  update app.local_admin set password_hash = p_password_hash, totp_secret = p_totp_secret, enabled = p_enabled and p_password_hash is not null and p_totp_secret is not null, updated_at = now() where id $$;

create function app.local_admin_get() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('enabled', enabled, 'password_hash', password_hash, 'totp_secret', totp_secret,
    'locked', (select count(*) from app.audit_log where action = 'break_glass_refused' and at > now() - interval '15 minutes') >= 5)
  from app.local_admin where id $$;

-- Every try is in the audit log. A good sign-in makes (or re-activates) the one break-glass staff row and tells staff by email.
create function app.local_admin_sign_in(p_ok boolean, p_sid text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id constant uuid := '00000000-0000-4000-8000-0000000000b9';
begin
  insert into app.audit_log (actor, action, subject, detail) values ('break-glass', case when p_ok then 'break_glass_sign_in' else 'break_glass_refused' end, 'local_admin', jsonb_build_object('sid', left(p_sid, 40)));
  if not p_ok then return jsonb_build_object('ok', false); end if;
  insert into app.staff (id, email, name, role, owner, active, last_sign_in_at) values (v_id, 'break-glass@zillions.invalid', 'Break-glass admin', 'admin', false, true, now())
  on conflict (id) do update set active = true, role = 'admin', last_sign_in_at = now();
  perform app.email_staff('staff_site_alert', jsonb_build_object('problem', 'The break-glass admin signed in. If this was not planned, end the session in Admin and change the break-glass password.'), 'break_glass:' || to_char(now(), 'YYYYMMDDHH24MI'));
  return jsonb_build_object('ok', true, 'staff_id', v_id);
end $$;

-- ---------------------------------------------------------------- server heartbeats, their watch, daily usage
create table zil.ops_heartbeat (
  name   text primary key check (name in ('backup', 'backup_offsite', 'restore_test', 'disk', 'deploy', 'watchdog')),
  at     timestamptz not null default now(),
  ok     boolean not null,
  detail jsonb not null default '{}'::jsonb
);
create table zil.ops_problem (
  code    text primary key,
  message text not null,
  since   timestamptz not null default now()
);
create table zil.usage_daily (
  day          date primary key,
  db_bytes     bigint not null,
  orders       integer not null,
  paid_cents   bigint not null,
  leads        integer not null,
  emails_sent  integer not null,
  texts_sent   integer not null,
  visitors     integer not null
);
do $$
declare t text;
begin
  foreach t in array array['ops_heartbeat', 'ops_problem', 'usage_daily', 'indexnow_queue'] loop
    if to_regclass('zil.' || t) is null then continue; end if;
    execute format('alter table zil.%I enable row level security', t);
    execute format('revoke all on zil.%I from public, anon, authenticated', t);
  end loop;
end $$;
insert into zil.settings (key, value, label) values
  ('ops', '{"backup_max_hours": 26, "restore_max_days": 8, "disk_max_pct": 85, "watchdog_max_minutes": 15}', 'Server watch: how old a backup, a restore test and a watchdog report may be, and how full the disk may get')
on conflict (key) do nothing;

create function app.ops_heartbeat(p_name text, p_ok boolean, p_detail jsonb default '{}'::jsonb) returns void
language sql security definer set search_path = '' as $$
  insert into zil.ops_heartbeat (name, ok, detail) values (p_name, p_ok, coalesce(p_detail, '{}'::jsonb))
  on conflict (name) do update set at = now(), ok = excluded.ok, detail = excluded.detail $$;

-- Run by the tick every 5 minutes. p_expect is true on the production server: there a missing report is a problem too.
-- A new problem emails staff once; a problem that clears emails the recovery.
create function app.ops_watch(p_expect boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s jsonb := coalesce(app.setting('ops'), '{}'::jsonb); r record; v_now text[] := '{}';
begin
  for r in
    select * from (values
      ('backup', 'The nightly database backup', make_interval(hours => coalesce((s ->> 'backup_max_hours')::integer, 26))),
      ('restore_test', 'The weekly restore test of the backup', make_interval(days => coalesce((s ->> 'restore_max_days')::integer, 8))),
      ('watchdog', 'The server watchdog', make_interval(mins => coalesce((s ->> 'watchdog_max_minutes')::integer, 15)))) x(name, what, max_age)
  loop
    if exists (select 1 from zil.ops_heartbeat h where h.name = r.name and not h.ok) then
      v_now := array_append(v_now, r.name); insert into zil.ops_problem (code, message) values (r.name, r.what || ' reported a failure.') on conflict (code) do nothing;
    elsif exists (select 1 from zil.ops_heartbeat h where h.name = r.name and h.at < now() - r.max_age) or (p_expect and not exists (select 1 from zil.ops_heartbeat h where h.name = r.name)
          and (select applied_at from app.schema_marker) < now() - r.max_age) then
      v_now := array_append(v_now, r.name); insert into zil.ops_problem (code, message) values (r.name, r.what || ' has not reported in time.') on conflict (code) do nothing;
    end if;
  end loop;
  if exists (select 1 from zil.ops_heartbeat h where h.name = 'disk' and (h.detail ->> 'used_pct')::numeric >= coalesce((s ->> 'disk_max_pct')::numeric, 85)) then
    v_now := array_append(v_now, 'disk'); insert into zil.ops_problem (code, message) values ('disk', 'The server disk is nearly full.') on conflict (code) do nothing;
  end if;
  for r in select * from zil.ops_problem loop
    if r.code = any (v_now) then
      if r.since > now() - interval '4 minutes' then perform app.email_staff('staff_site_alert', jsonb_build_object('problem', r.message), 'ops:' || r.code || ':' || current_date); end if;
    else
      delete from zil.ops_problem where code = r.code;
      perform app.email_staff('staff_site_recovered', jsonb_build_object('problem', r.message, 'since', to_char(r.since at time zone 'America/Toronto', 'FMMonth FMDD, HH24:MI')), 'ops_ok:' || r.code || ':' || to_char(now(), 'YYYYMMDDHH24'));
    end if;
  end loop;
  return jsonb_build_object('problems', to_jsonb(v_now));
end $$;

create function app.usage_snapshot() returns void
language sql security definer set search_path = '' as $$
  insert into zil.usage_daily (day, db_bytes, orders, paid_cents, leads, emails_sent, texts_sent, visitors)
  select d.day, pg_database_size(current_database()),
    (select count(*) from zil.orders where created_at >= d.day and created_at < d.day + 1),
    (select coalesce(sum(paid_cents), 0) from zil.orders where created_at >= d.day and created_at < d.day + 1),
    (select count(*) from app.lead where created_at >= d.day and created_at < d.day + 1),
    (select count(*) from app.notification_outbox where status = 'sent' and created_at >= d.day and created_at < d.day + 1),
    (select count(*) from zil.text_outbox where status = 'sent' and created_at >= d.day and created_at < d.day + 1),
    (select count(distinct visitor) from app.visitor_signal where at >= d.day and at < d.day + 1)
  from (select (now() at time zone 'America/Toronto')::date - 1 as day) d
  on conflict (day) do update set db_bytes = excluded.db_bytes, orders = excluded.orders, paid_cents = excluded.paid_cents, leads = excluded.leads,
    emails_sent = excluded.emails_sent, texts_sent = excluded.texts_sent, visitors = excluded.visitors $$;

create function app.ops_overview() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'heartbeats', (select coalesce(jsonb_agg(to_jsonb(h) order by h.name), '[]'::jsonb) from zil.ops_heartbeat h),
    'problems', (select coalesce(jsonb_agg(to_jsonb(p) order by p.since), '[]'::jsonb) from zil.ops_problem p),
    'site', (select to_jsonb(s) - 'id' from zil.site_state s where s.id),
    'usage', (select coalesce(jsonb_agg(to_jsonb(u) order by u.day desc), '[]'::jsonb) from (select * from zil.usage_daily order by day desc limit 30) u),
    'jobs', (select coalesce(jsonb_agg(to_jsonb(j) order by j.at desc), '[]'::jsonb) from (select name, at, ok, ms, error from zil.job_runs order by at desc limit 30) j),
    'schema', (select version from app.schema_marker)) $$;

-- ---------------------------------------------------------------- IndexNow queue
create table zil.indexnow_queue (
  path      text primary key check (path ~ '^/[^ ]*$' and length(path) <= 500),
  queued_at timestamptz not null default now(),
  sent_at   timestamptz
);
alter table zil.indexnow_queue enable row level security;
revoke all on zil.indexnow_queue from public, anon, authenticated;
create index indexnow_queue_waiting on zil.indexnow_queue (queued_at) where sent_at is null;

create function app.indexnow_enqueue(p_paths text[]) returns integer
language sql security definer set search_path = '' as $$
  with i as (insert into zil.indexnow_queue (path) select distinct x from unnest(p_paths) x where x ~ '^/[^ ]*$' and length(x) <= 500
             on conflict (path) do update set queued_at = now(), sent_at = null returning 1)
  select count(*)::integer from i $$;
create function app.indexnow_take(p_limit integer default 500) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(q.path order by q.queued_at), '[]'::jsonb) from (select path, queued_at from zil.indexnow_queue where sent_at is null order by queued_at limit least(greatest(p_limit, 1), 10000)) q $$;
create function app.indexnow_sent(p_paths text[]) returns void
language sql security definer set search_path = '' as $$
  update zil.indexnow_queue set sent_at = now() where path = any (p_paths) and sent_at is null $$;

-- A published post or a changed product is announced to search engines within minutes.
create function app.indexnow_on_change() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'posts' then
    if new.published_at is not null and new.published_at <= now() then perform app.indexnow_enqueue(array['/blog/' || new.slug, '/blog']); end if;
  elsif new.slug is not null and new.is_active then
    perform app.indexnow_enqueue(array['/product/' || new.slug, '/catalog']);
  end if;
  return new;
end $$;
create trigger posts_indexnow after insert or update of title, description, body_md, published_at on zil.posts for each row execute function app.indexnow_on_change();
create trigger products_indexnow after insert or update of name, description, base_price, is_active, variants on zil.products for each row execute function app.indexnow_on_change();

-- ---------------------------------------------------------------- the daily job also records usage
select pg_temp.patch_fn('app.daily_purge()'::regprocedure, $o$delete from app.sso_jti where expires_at < now();$o$,
  $n$delete from app.sso_jti where expires_at < now();
  delete from zil.text_outbox where created_at < now() - interval '400 days';
  delete from zil.indexnow_queue where sent_at < now() - interval '30 days';
  perform app.usage_snapshot();$n$);

-- ---------------------------------------------------------------- the door: new entries
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    else raise exception 'That action is not available.'$o$,
  $n$    when 'staff_read:texts' then return app.texts_for(p ->> 'kind', (p ->> 'id')::uuid);
    when 'staff_do:text_send' then return app.text_enqueue(p, p_staff);
    when 'admin_read:ops' then return app.ops_overview();
    when 'admin_read:seo' then return app.gsc_overview();
    when 'admin_do:gsc_disconnect' then return app.gsc_disconnect(p_staff);
    else raise exception 'That action is not available.'$n$);

-- ---------------------------------------------------------------- every Ontario place
-- Names of populated places in Ontario from GeoNames (geonames.org, CC BY 4.0). The 59 municipalities of 0011 keep
-- their rows; a place page stays out of search until a carrier delivery time exists for it (the quality gate).
insert into zil.places (slug, name, province, kind)
select v.slug, v.name, 'ON', 'locality' from (values
  ('academy-heights', 'Academy Heights'), ('acton', 'Acton'), ('agincourt-north', 'Agincourt North'),
  ('agincourt-south-malvern-west', 'Agincourt South-Malvern West'), ('ajax', 'Ajax'), ('alderwood', 'Alderwood'), ('alexandria', 'Alexandria'),
  ('alison', 'Alison'), ('alliston', 'Alliston'), ('almonte', 'Almonte'), ('alpine', 'Alpine'), ('alta-vista', 'Alta Vista'),
  ('alwington', 'Alwington'), ('amethyst-harbour', 'Amethyst Harbour'), ('amherstburg', 'Amherstburg'), ('amherstview', 'Amherstview'),
  ('amigo-beach', 'Amigo Beach'), ('ancaster', 'Ancaster'), ('angus', 'Angus'), ('annex', 'Annex'), ('arnprior', 'Arnprior'),
  ('atikokan', 'Atikokan'), ('attawapiskat', 'Attawapiskat'), ('auden-park', 'Auden Park'), ('auditorium', 'Auditorium'), ('aurora', 'Aurora'),
  ('aylmer', 'Aylmer'), ('ayr', 'Ayr'), ('azilda', 'Azilda'), ('baden', 'Baden'), ('ballantrae', 'Ballantrae'),
  ('banbury-don-mills', 'Banbury-Don Mills'), ('bancroft', 'Bancroft'), ('barrie', 'Barrie'), ('bath', 'Bath'), ('bathurst-manor', 'Bathurst Manor'),
  ('bay-street-corridor', 'Bay Street Corridor'), ('bayridge-east', 'Bayridge East'), ('bayridge-west', 'Bayridge West'),
  ('bayview-village', 'Bayview Village'), ('bayview-woods-steeles', 'Bayview Woods-Steeles'), ('beaverbrook', 'Beaverbrook'),
  ('beaverton', 'Beaverton'), ('bedford-park-nortown', 'Bedford Park-Nortown'), ('beechborough-greenbrook', 'Beechborough-Greenbrook'),
  ('beechwood', 'Beechwood'), ('beechwood-west', 'Beechwood West'), ('beeton', 'Beeton'), ('belle-river', 'Belle River'),
  ('belleville', 'Belleville'), ('bells-corners', 'Bells Corners'), ('belmont', 'Belmont'), ('bendale', 'Bendale'), ('binbrook', 'Binbrook'),
  ('birchcliffe-cliffside', 'Birchcliffe-Cliffside'), ('black-creek', 'Black Creek'), ('blackburn-hamlet', 'Blackburn Hamlet'),
  ('blair-road', 'Blair Road'), ('blake-jones', 'Blake-Jones'), ('blind-river', 'Blind River'), ('blossom-park', 'Blossom Park'),
  ('bluewater', 'Bluewater'), ('bobcaygeon', 'Bobcaygeon'), ('bolton', 'Bolton'), ('bourget', 'Bourget'), ('bowmanville', 'Bowmanville'),
  ('bracebridge', 'Bracebridge'), ('bradford', 'Bradford'), ('brampton', 'Brampton'), ('brant', 'Brant'), ('brantford', 'Brantford'),
  ('breslau', 'Breslau'), ('briar-hill-belgravia', 'Briar Hill-Belgravia'), ('bridgeport', 'Bridgeport'), ('bridgeport-east', 'Bridgeport East'),
  ('bridgeport-north', 'Bridgeport North'), ('bridgeport-west', 'Bridgeport West'),
  ('bridle-path-sunnybrook-york-mills', 'Bridle Path-Sunnybrook-York Mills'), ('bridlewood', 'Bridlewood'), ('brigadoon', 'Brigadoon'),
  ('broadview-north', 'Broadview North'), ('brockville', 'Brockville'), ('brookhaven-amesbury', 'Brookhaven-Amesbury'), ('brooklin', 'Brooklin'),
  ('brussels', 'Brussels'), ('burford', 'Burford'), ('burlington', 'Burlington'), ('byward-market', 'ByWard Market'),
  ('cabbagetown-south-stjames-town', 'Cabbagetown-South St.James Town'), ('caledon', 'Caledon'), ('caledon-east', 'Caledon East'),
  ('caledonia-fairbank', 'Caledonia-Fairbank'), ('callander', 'Callander'), ('calvin-park', 'Calvin Park'), ('cambridge', 'Cambridge'),
  ('camlachie', 'Camlachie'), ('campbellford', 'Campbellford'), ('capreol', 'Capreol'), ('carleton-place', 'Carleton Place'), ('carp', 'Carp'),
  ('casa-loma', 'Casa Loma'), ('casselman', 'Casselman'), ('cataraqui-north', 'Cataraqui North'), ('cataraqui-river-east', 'Cataraqui River East'),
  ('cataraqui-westbrook', 'Cataraqui Westbrook'), ('cedar-hill', 'Cedar Hill'), ('centennial-scarborough', 'Centennial Scarborough'),
  ('central', 'Central'), ('central-frederick', 'Central Frederick'), ('centre-district', 'Centre District'), ('centretown', 'Centretown'),
  ('centreville-chicopee', 'Centreville Chicopee'), ('cfb-kingston', 'CFB Kingston'), ('chalk-river', 'Chalk River'), ('chapleau', 'Chapleau'),
  ('chatham', 'Chatham'), ('cherry-hill', 'Cherry Hill'), ('chippawa', 'Chippawa'), ('christopher-champlain', 'Christopher-Champlain'),
  ('church-yonge-corridor', 'Church-Yonge Corridor'), ('city-commercial-core', 'City Commercial Core'), ('clair-hills', 'Clair Hills'),
  ('clairlea-birchmount', 'Clairlea-Birchmount'), ('clanton-park', 'Clanton Park'), ('clarence-rockland', 'Clarence-Rockland'),
  ('cliffcrest', 'Cliffcrest'), ('clinton', 'Clinton'), ('cobden', 'Cobden'), ('cobourg', 'Cobourg'), ('cochrane', 'Cochrane'),
  ('colchester', 'Colchester'), ('college-heights', 'College Heights'), ('college-park', 'College Park'), ('collingwood', 'Collingwood'),
  ('colonial-acres', 'Colonial Acres'), ('columbia', 'Columbia'), ('columbia-hills', 'Columbia Hills'), ('concord', 'Concord'),
  ('conservation', 'Conservation'), ('constance-bay', 'Constance Bay'), ('cookstown', 'Cookstown'), ('cornwall', 'Cornwall'),
  ('corso-italia-davenport', 'Corso Italia-Davenport'), ('corunna', 'Corunna'), ('country-hills', 'Country Hills'),
  ('country-hills-east', 'Country Hills East'), ('country-hills-west', 'Country Hills West'), ('county-park', 'County Park'),
  ('crystal-beach', 'Crystal Beach'), ('current-river', 'Current River'), ('danforth', 'Danforth'), ('danforth-east-york', 'Danforth East York'),
  ('dearborn', 'Dearborn'), ('deep-river', 'Deep River'), ('delaware', 'Delaware'), ('delhi', 'Delhi'), ('deseronto', 'Deseronto'),
  ('don-valley-village', 'Don Valley Village'), ('doon-south', 'Doon South'), ('dorchester', 'Dorchester'), ('dorset-park', 'Dorset Park'),
  ('dovercourt-wallace-emerson-junction', 'Dovercourt-Wallace Emerson-Junction'), ('dowling', 'Dowling'),
  ('downsview-roding-cfb', 'Downsview-Roding-CFB'), ('downtown-cambridge', 'Downtown Cambridge'), ('dryden', 'Dryden'),
  ('dufferin-grove', 'Dufferin Grove'), ('dundalk', 'Dundalk'), ('dunnville', 'Dunnville'), ('east-end', 'East End'),
  ('east-end-danforth', 'East End-Danforth'), ('east-galt', 'East Galt'), ('east-gwillimbury', 'East Gwillimbury'),
  ('east-hespeler', 'East Hespeler'), ('eastbridge', 'Eastbridge'), ('eastwood', 'Eastwood'),
  ('edenbridge-humber-valley', 'Edenbridge-Humber Valley'), ('eganville', 'Eganville'), ('eglinton-east', 'Eglinton East'),
  ('elliot-lake', 'Elliot Lake'), ('elmira', 'Elmira'), ('elms-old-rexdale', 'Elms-Old Rexdale'), ('elmvale', 'Elmvale'),
  ('elmvale-acres', 'Elmvale Acres'), ('elora', 'Elora'), ('embrun', 'Embrun'), ('emo', 'Emo'), ('englehart', 'Englehart'),
  ('englemount-lawrence', 'Englemount-Lawrence'), ('erin', 'Erin'), ('eringate-centennial-west-deane', 'Eringate-Centennial-West Deane'),
  ('espanola', 'Espanola'), ('essex', 'Essex'), ('etobicoke', 'Etobicoke'), ('etobicoke-west-mall', 'Etobicoke West Mall'), ('exeter', 'Exeter'),
  ('fairfield', 'Fairfield'), ('fallingbrook', 'Fallingbrook'), ('fenelon-falls', 'Fenelon Falls'), ('fergus', 'Fergus'),
  ('fiddlesticks', 'Fiddlesticks'), ('flemingdon-park', 'Flemingdon Park'), ('forest', 'Forest'), ('forest-heights', 'Forest Heights'),
  ('forest-hill-north', 'Forest Hill North'), ('forest-hill-south', 'Forest Hill South'), ('forest-hills', 'Forest Hills'),
  ('fort-erie', 'Fort Erie'), ('fort-frances', 'Fort Frances'), ('galt', 'Galt'), ('gananoque', 'Gananoque'), ('georgetown', 'Georgetown'),
  ('geraldton', 'Geraldton'), ('glen-cairn', 'Glen Cairn'), ('glencoe', 'Glencoe'), ('glenfield-jane-heights', 'Glenfield-Jane Heights'),
  ('gloucester', 'Gloucester'), ('goderich', 'Goderich'), ('golden', 'Golden'), ('grand-bend', 'Grand Bend'),
  ('grand-river-north', 'Grand River North'), ('grand-river-south', 'Grand River South'), ('gravenhurst', 'Gravenhurst'),
  ('greater-napanee', 'Greater Napanee'), ('greater-sudbury', 'Greater Sudbury'), ('greely', 'Greely'), ('greenstone', 'Greenstone'),
  ('greenway-chaplin', 'Greenway-Chaplin'), ('greenwood-coxwell', 'Greenwood-Coxwell'), ('grenville-park', 'Grenville Park'), ('grimsby', 'Grimsby'),
  ('guelph', 'Guelph'), ('guildwood', 'Guildwood'), ('haileybury', 'Haileybury'), ('haliburton-village', 'Haliburton Village'),
  ('halton-hills', 'Halton Hills'), ('hamilton', 'Hamilton'), ('hanover', 'Hanover'), ('harriston', 'Harriston'), ('harrow', 'Harrow'),
  ('hawkesbury', 'Hawkesbury'), ('hearst', 'Hearst'), ('heidelberg', 'Heidelberg'), ('henderson', 'Henderson'), ('henry-farm', 'Henry Farm'),
  ('hensall', 'Hensall'), ('heritage-park', 'Heritage Park'), ('hespeler', 'Hespeler'), ('high-park-north', 'High Park North'),
  ('high-park-swansea', 'High Park-Swansea'), ('highland-creek', 'Highland Creek'), ('highland-west', 'Highland West'),
  ('hillcrest-village', 'Hillcrest Village'), ('hintonburg', 'Hintonburg'), ('hornepayne', 'Hornepayne'),
  ('humber-heights-westmount', 'Humber Heights-Westmount'), ('humber-summit', 'Humber Summit'), ('humbermede', 'Humbermede'),
  ('humewood-cedarvale', 'Humewood-Cedarvale'), ('huntsville', 'Huntsville'), ('huron-east', 'Huron East'), ('huron-park', 'Huron Park'),
  ('idlewood', 'Idlewood'), ('ignace', 'Ignace'), ('ilderton', 'Ilderton'), ('ingersoll', 'Ingersoll'), ('inner-harbour', 'Inner Harbour'),
  ('innisfil', 'Innisfil'), ('intercity', 'Intercity'), ('ionview', 'Ionview'), ('iroquois-falls', 'Iroquois Falls'),
  ('islington-city-centre-west', 'Islington-City Centre West'), ('jarvis', 'Jarvis'), ('junction-area', 'Junction Area'), ('kanata', 'Kanata'),
  ('kanata-lakes', 'Kanata-Lakes'), ('kapuskasing', 'Kapuskasing'), ('kashechewan', 'Kashechewan'),
  ('keelesdale-eglinton-west', 'Keelesdale-Eglinton West'), ('kennedy-park', 'Kennedy Park'), ('kenora', 'Kenora'),
  ('kensington-chinatown', 'Kensington-Chinatown'), ('keswick', 'Keswick'), ('kincardine', 'Kincardine'), ('king', 'King'),
  ('king-city', 'King City'), ('king-east', 'King East'), ('kingscourt', 'Kingscourt'), ('kingston', 'Kingston'),
  ('kingsview-village-the-westway', 'Kingsview Village-The Westway'), ('kingsville', 'Kingsville'), ('kingsway-south', 'Kingsway South'),
  ('kirkland-lake', 'Kirkland Lake'), ('kitchener', 'Kitchener'), ('lamoreaux', 'L''Amoreaux'), ('lorignal', 'L''Orignal'),
  ('lakefield', 'Lakefield'), ('lakeshore-north-conservation', 'Lakeshore North-Conservation'), ('lakeshore-village', 'Lakeshore Village'),
  ('lambton-baby-point', 'Lambton Baby Point'), ('lambton-shores', 'Lambton Shores'), ('langs-farm', 'Lang''s Farm'),
  ('lansing-westgate', 'Lansing-Westgate'), ('lappe', 'Lappe'), ('lasalle', 'LaSalle'), ('laurelwood', 'Laurelwood'),
  ('laurentian-hills', 'Laurentian Hills'), ('lawrence-park-north', 'Lawrence Park North'), ('lawrence-park-south', 'Lawrence Park South'),
  ('leamington', 'Leamington'), ('leaside-bennington', 'Leaside-Bennington'), ('lemoine-point', 'Lemoine Point'), ('lexington', 'Lexington'),
  ('limoges', 'Limoges'), ('lincoln', 'Lincoln'), ('lindsay', 'Lindsay'), ('listowel', 'Listowel'), ('little-current', 'Little Current'),
  ('little-portugal', 'Little Portugal'), ('littles-corners', 'Little''s Corners'), ('lively', 'Lively'), ('london', 'London'),
  ('long-branch', 'Long Branch'), ('longlac', 'Longlac'), ('lower-doon', 'Lower Doon'), ('lowertown', 'Lowertown'), ('lucan', 'Lucan'),
  ('lucknow', 'Lucknow'), ('madoc', 'Madoc'), ('malvern', 'Malvern'), ('manitouwadge', 'Manitouwadge'), ('mannheim', 'Mannheim'),
  ('maple-leaf', 'Maple Leaf'), ('markdale', 'Markdale'), ('markers-acres', 'Markers Acres'), ('markham', 'Markham'),
  ('markland-wood', 'Markland Wood'), ('markstay-warren', 'Markstay-Warren'), ('marmora', 'Marmora'), ('mattawa', 'Mattawa'),
  ('mcgregor', 'McGregor'), ('meaford', 'Meaford'), ('metcalfe', 'Metcalfe'), ('midland', 'Midland'), ('mildmay', 'Mildmay'),
  ('mile-square', 'Mile Square'), ('mill-courtland-woodside-park', 'Mill Courtland Woodside Park'), ('millbrook', 'Millbrook'),
  ('milliken', 'Milliken'), ('milton', 'Milton'), ('mimico', 'Mimico'), ('mississauga', 'Mississauga'), ('mississauga-beach', 'Mississauga Beach'),
  ('mississippi-mills', 'Mississippi Mills'), ('moose-factory', 'Moose Factory'), ('moosonee', 'Moosonee'), ('morningside', 'Morningside'),
  ('morrisburg', 'Morrisburg'), ('moss-park', 'Moss Park'), ('mount-albert', 'Mount Albert'), ('mount-brydges', 'Mount Brydges'),
  ('mount-dennis', 'Mount Dennis'), ('mount-forest', 'Mount Forest'), ('mount-hope-huron-park', 'Mount Hope Huron Park'),
  ('mount-olive-silverstone-jamestown', 'Mount Olive-Silverstone-Jamestown'), ('mount-pleasant-east', 'Mount Pleasant East'),
  ('mount-pleasant-west', 'Mount Pleasant West'), ('munster', 'Munster'), ('napanee', 'Napanee'), ('napanee-downtown', 'Napanee Downtown'),
  ('neebing', 'Neebing'), ('nepean', 'Nepean'), ('new-dundee', 'New Dundee'), ('new-edinburgh', 'New Edinburgh'), ('new-hamburg', 'New Hamburg'),
  ('new-toronto', 'New Toronto'), ('newmarket', 'Newmarket'), ('newtonbrook-east', 'Newtonbrook East'), ('newtonbrook-west', 'Newtonbrook West'),
  ('niagara', 'Niagara'), ('niagara-falls', 'Niagara Falls'), ('niagara-on-the-lake', 'Niagara-on-the-Lake'), ('nipigon', 'Nipigon'),
  ('norfolk-county', 'Norfolk County'), ('north-bay', 'North Bay'), ('north-perth', 'North Perth'), ('north-riverdale', 'North Riverdale'),
  ('north-stjames-town', 'North St.James Town'), ('northward', 'Northward'), ('northwood', 'Northwood'), ('norwood', 'Norwood'),
  ('oconnor-parkview', 'O''Connor-Parkview'), ('oakridge', 'Oakridge'), ('oakville', 'Oakville'), ('oakwood-village', 'Oakwood Village'),
  ('ohsweken', 'Ohsweken'), ('old-east-york', 'Old East York'), ('omemee', 'Omemee'), ('orangeville', 'Orangeville'), ('orillia', 'Orillia'),
  ('orleans', 'Orléans'), ('osgoode', 'Osgoode'), ('oshawa', 'Oshawa'), ('ottawa', 'Ottawa'), ('ottawa-south', 'Ottawa South'),
  ('overbrook', 'Overbrook'), ('owen-sound', 'Owen Sound'), ('paisley', 'Paisley'), ('palmerston-little-italy', 'Palmerston-Little Italy'),
  ('paris', 'Paris'), ('parkdale', 'Parkdale'), ('parkhill', 'Parkhill'), ('parkwoods-donalda', 'Parkwoods-Donalda'), ('parry-sound', 'Parry Sound'),
  ('pelmo-park-humberlea', 'Pelmo Park-Humberlea'), ('pembroke', 'Pembroke'), ('penetanguishene', 'Penetanguishene'), ('perth', 'Perth'),
  ('petawawa', 'Petawawa'), ('peterborough', 'Peterborough'), ('petrolia', 'Petrolia'), ('pickering', 'Pickering'), ('picton', 'Picton'),
  ('pioneer-park', 'Pioneer Park'), ('plantagenet', 'Plantagenet'), ('plattsville', 'Plattsville'),
  ('playter-estates-danforth', 'Playter Estates-Danforth'), ('pleasant-view', 'Pleasant View'), ('polson-park', 'Polson Park'),
  ('popcorn-house', 'Popcorn House'), ('port-colborne', 'Port Colborne'), ('port-elgin', 'Port Elgin'), ('port-hope', 'Port Hope'),
  ('port-perry', 'Port Perry'), ('port-rowan', 'Port Rowan'), ('port-stanley', 'Port Stanley'), ('powassan', 'Powassan'), ('prescott', 'Prescott'),
  ('preston-centre', 'Preston Centre'), ('preston-heights', 'Preston Heights'), ('prince-edward', 'Prince Edward'),
  ('princess-rosethorn', 'Princess-Rosethorn'), ('queens', 'Queen''s'), ('queenswood-heights', 'Queenswood Heights'), ('quinte-west', 'Quinte West'),
  ('rayside-balfour', 'Rayside-Balfour'), ('red-lake', 'Red Lake'), ('reddendale', 'Reddendale'), ('regent-park', 'Regent Park'),
  ('renfrew', 'Renfrew'), ('rexdale-kipling', 'Rexdale-Kipling'), ('richmond', 'Richmond'), ('richmond-hill', 'Richmond Hill'),
  ('rideau-heights', 'Rideau Heights'), ('ridgetown', 'Ridgetown'), ('rockcliffe-park', 'Rockcliffe Park'),
  ('rockcliffe-smythe', 'Rockcliffe-Smythe'), ('rockway', 'Rockway'), ('rockwood', 'Rockwood'), ('roncesvalles', 'Roncesvalles'),
  ('rosedale-moore-park', 'Rosedale-Moore Park'), ('rosemount', 'Rosemount'), ('rouge', 'Rouge'),
  ('runnymede-bloor-west-village', 'Runnymede-Bloor West Village'), ('rural-east-country-squire', 'Rural East-Country Squire'),
  ('russell', 'Russell'), ('rustic', 'Rustic'), ('sandy-hill', 'Sandy Hill'), ('sarnia', 'Sarnia'), ('sault-ste-marie', 'Sault Ste. Marie'),
  ('scarborough-village', 'Scarborough Village'), ('schreiber', 'Schreiber'), ('seaforth', 'Seaforth'), ('sharbot-lake', 'Sharbot Lake'),
  ('shelburne', 'Shelburne'), ('shuniah', 'Shuniah'), ('shuniah-township', 'Shuniah Township'), ('silver-heights', 'Silver Heights'),
  ('simcoe', 'Simcoe'), ('sioux-lookout', 'Sioux Lookout'), ('skatepark', 'Skatepark'), ('smiths-falls', 'Smiths Falls'),
  ('smooth-rock-falls', 'Smooth Rock Falls'), ('south-huron', 'South Huron'), ('south-parkdale', 'South Parkdale'), ('south-river', 'South River'),
  ('south-riverdale', 'South Riverdale'), ('southdale', 'Southdale'), ('southwood', 'Southwood'), ('st-andrew-windfields', 'St. Andrew-Windfields'),
  ('st-catharines', 'St. Catharines'), ('st-clements', 'St. Clements'), ('st-george', 'St. George'), ('st-jacobs', 'St. Jacobs'),
  ('st-marys', 'St. Marys'), ('st-thomas', 'St. Thomas'), ('stanley-park', 'Stanley Park'), ('steeles', 'Steeles'), ('stirling', 'Stirling'),
  ('stittsville', 'Stittsville'), ('stonegate-queensway', 'Stonegate-Queensway'), ('stoney-creek', 'Stoney Creek'), ('stoney-point', 'Stoney Point'),
  ('stouffville', 'Stouffville'), ('stratford', 'Stratford'), ('strathcona-park', 'Strathcona Park'), ('strathroy', 'Strathroy'),
  ('sturgeon-falls', 'Sturgeon Falls'), ('sunnyside', 'Sunnyside'), ('sutton-mills', 'Sutton Mills'), ('sydenham', 'Sydenham'),
  ('tam-oshanter-sullivan', 'Tam O''Shanter-Sullivan'), ('tavistock', 'Tavistock'), ('taylor-massey', 'Taylor-Massey'), ('tecumseh', 'Tecumseh'),
  ('temiskaming-shores', 'Temiskaming Shores'), ('terrace-bay', 'Terrace Bay'), ('thamesford', 'Thamesford'), ('the-beaches', 'The Beaches'),
  ('the-blue-mountains', 'The Blue Mountains'), ('the-glebe', 'The Glebe'), ('thessalon', 'Thessalon'),
  ('thistletown-beaumond-heights', 'Thistletown-Beaumond Heights'), ('thorncliffe-park', 'Thorncliffe Park'), ('thornhill', 'Thornhill'),
  ('thorold', 'Thorold'), ('thunder-bay', 'Thunder Bay'), ('tilbury', 'Tilbury'), ('tillsonburg', 'Tillsonburg'), ('timmins', 'Timmins'),
  ('tobermory', 'Tobermory'), ('toronto', 'Toronto'), ('tottenham', 'Tottenham'), ('trinity-bellwoods', 'Trinity-Bellwoods'), ('tweed', 'Tweed'),
  ('university-downs', 'University Downs'), ('university-of-toronto', 'University of Toronto'), ('uxbridge', 'Uxbridge'),
  ('valley-east', 'Valley East'), ('vanier', 'Vanier'), ('vaughan', 'Vaughan'), ('vermilion-bay', 'Vermilion Bay'), ('vickers-park', 'Vickers Park'),
  ('victoria-hills', 'Victoria Hills'), ('victoria-village', 'Victoria Village'), ('vineland', 'Vineland'), ('virgil', 'Virgil'),
  ('viscount-alexander-park', 'Viscount Alexander Park'), ('walkerton', 'Walkerton'), ('wallaceburg', 'Wallaceburg'),
  ('walpole-island', 'Walpole Island'), ('wasaga-beach', 'Wasaga Beach'), ('waterdown', 'Waterdown'), ('waterford', 'Waterford'),
  ('waterfront-communities-the-island', 'Waterfront Communities-The Island'), ('waterloo', 'Waterloo'), ('waterloo-village', 'Waterloo Village'),
  ('watford', 'Watford'), ('wawa', 'Wawa'), ('welland', 'Welland'), ('wellesley', 'Wellesley'), ('wendover', 'Wendover'), ('west-end', 'West End'),
  ('west-hill', 'West Hill'), ('west-humber-clairville', 'West Humber-Clairville'), ('west-lorne', 'West Lorne'),
  ('west-nipissing', 'West Nipissing'), ('westfort', 'Westfort'), ('westminster-branson', 'Westminster-Branson'), ('westmount', 'Westmount'),
  ('weston', 'Weston'), ('weston-pellam-park', 'Weston-Pellam Park'), ('westvale', 'Westvale'), ('westwoods', 'Westwoods'), ('whitby', 'Whitby'),
  ('whitchurch-stouffville', 'Whitchurch-Stouffville'), ('wiarton', 'Wiarton'), ('williamsville', 'Williamsville'), ('willowdale', 'Willowdale'),
  ('willowdale-east', 'Willowdale East'), ('willowdale-west', 'Willowdale West'),
  ('willowridge-martingrove-richview', 'Willowridge-Martingrove-Richview'), ('winchester', 'Winchester'), ('windsor', 'Windsor'),
  ('wingham', 'Wingham'), ('woburn', 'Woburn'), ('woodbine-corridor', 'Woodbine Corridor'), ('woodbine-lumsden', 'Woodbine-Lumsden'),
  ('woodstock', 'Woodstock'), ('wychwood', 'Wychwood'), ('wyoming', 'Wyoming'), ('yonge-eglinton', 'Yonge-Eglinton'),
  ('yonge-stclair', 'Yonge-St.Clair'), ('york-university-heights', 'York University Heights'), ('yorkdale-glen-park', 'Yorkdale-Glen Park')
) v(slug, name)
on conflict (slug) do nothing;

-- ---------------------------------------------------------------- one-time imports (scripts/import-shopify.mjs)
-- Make or update one product by its address. The import decides the type; anything it cannot map is left out and listed.
create function app.product_import(p jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare v_new boolean;
begin
  if coalesce(p ->> 'slug', '') !~ '^[a-z0-9][a-z0-9-]{1,80}$' then raise exception 'The product address is not valid.' using errcode = '22023'; end if;
  if jsonb_typeof(p -> 'variants') is distinct from 'array' then raise exception 'The product has no variants.' using errcode = '22023'; end if;
  insert into zil.products (slug, name, description, product_type, brand, variants, base_price, is_active, synced_at)
  values (p ->> 'slug', left(p ->> 'name', 200), coalesce(left(p ->> 'description', 4000), ''), p ->> 'product_type', coalesce(left(p ->> 'brand', 100), ''), p -> 'variants',
    (p ->> 'base_price')::numeric, coalesce((p ->> 'is_active')::boolean, true), now())
  on conflict (slug) do update set name = excluded.name, description = excluded.description, product_type = excluded.product_type, brand = excluded.brand, variants = excluded.variants,
    base_price = excluded.base_price, is_active = excluded.is_active, synced_at = now(), updated_at = now()
  returning (xmax = 0) into v_new;
  return case when v_new then 'created' else 'updated' end;
end $$;

-- One customer of the old store. Marketing consent is carried only when the old store recorded it as given.
create function app.customer_import(p jsonb) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  v := app.customer_upsert(p ->> 'email', p ->> 'name', p ->> 'phone');
  if (p ->> 'marketing')::boolean is true then perform app.consent_set(lower(trim(p ->> 'email')), null, true, 'express'); end if;
  return v;
end $$;

-- Every function in app: closed to browsers, open to the server role; the break-glass setter is for the owner only.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.prokind = 'f' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
revoke all on function app.local_admin_set(text, text, boolean) from service_role;

update app.schema_marker set version = 16, applied_at = now();
