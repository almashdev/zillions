-- R2b, the iOS and Android apps: phone alerts (ported from carmacars 0300 push notifications, 0390 native apps, 0463
-- customer push topics; adapted: Firebase only, Zillions' topics, customers and staff in one app (suppliers join with
-- their portal in R3), staff devices keyed by the hub's staff id). Every customer update (0027) is also a phone alert
-- on its topic; every staff bell alert that is not a digest is one too.

create table zil.push_device (
  id           uuid primary key default gen_random_uuid(),
  customer_id  uuid references zil.customers (id) on delete cascade,
  staff_id     uuid references app.staff (id) on delete cascade,
  platform     text not null check (platform in ('ios', 'android')),
  token        text not null unique check (length(token) between 20 and 4096),
  device       text not null default 'Phone' check (length(device) <= 80),
  topics       text[],
  fails        integer not null default 0,
  created_at   timestamptz not null default now(),
  last_sent_at timestamptz,
  check ((customer_id is null) <> (staff_id is null))
);
create index push_device_customer on zil.push_device (customer_id) where customer_id is not null;
create index push_device_staff on zil.push_device (staff_id) where staff_id is not null;
-- A person's own choice of topics (no row: every topic for what they are).
create table zil.push_pref (
  who        text primary key check (who ~ '^[cs]:[0-9a-f-]{36}$'),
  topics     text[] not null,
  updated_at timestamptz not null default now()
);
create table zil.push_outbox (
  id         bigint generated always as identity primary key,
  device_id  uuid not null references zil.push_device (id) on delete cascade,
  topic      text not null,
  urgent     boolean not null default false,
  payload    jsonb not null,
  status     text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  attempts   integer not null default 0,
  send_after timestamptz not null default now(),
  created_at timestamptz not null default now(),
  sent_at    timestamptz,
  error      text
);
create index push_outbox_due on zil.push_outbox (send_after) where status = 'queued';
create index push_outbox_device on zil.push_outbox (device_id);
alter table zil.push_device enable row level security;
alter table zil.push_pref enable row level security;
alter table zil.push_outbox enable row level security;
revoke all on zil.push_device, zil.push_pref, zil.push_outbox from public, anon, authenticated;

create function app.push_topics_all(p_staff boolean) returns text[] language sql immutable as $$
  select case when p_staff then array['leads', 'orders', 'visitors', 'alerts'] else array['orders', 'proofs', 'quotes', 'account'] end $$;
create function app.push_path(p_url text) returns text language sql immutable as $$
  select case when p_url ~ '^/[^\\\s]*$' and p_url !~ '^//' then left(p_url, 500) else '/' end $$;
-- Queue one alert for every device of a person that has the topic on. The words never carry a phone number or an email.
create function app.push_notify(p_customer uuid, p_staff uuid, p_topic text, p_title text, p_body text, p_url text, p_tag text default null, p_urgent boolean default false) returns integer
language plpgsql security definer set search_path = app, zil, pg_temp as $$
declare v_who text := case when p_customer is not null then 'c:' || p_customer else 's:' || p_staff end; v_mine text[]; n integer;
begin
  if p_customer is null and p_staff is null then return 0; end if;
  select topics into v_mine from zil.push_pref where who = v_who;
  v_mine := coalesce(v_mine, app.push_topics_all(p_staff is not null));
  insert into zil.push_outbox (device_id, topic, urgent, payload)
    select d.id, p_topic, p_urgent, jsonb_build_object('title', left(regexp_replace(p_title, '[^ ]+@[^ ]+|\+?[0-9][0-9 ()-]{8,}[0-9]', '', 'g'), 120),
      'body', left(regexp_replace(coalesce(p_body, ''), '[^ ]+@[^ ]+|\+?[0-9][0-9 ()-]{8,}[0-9]', '', 'g'), 240), 'url', app.push_path(p_url), 'tag', left(coalesce(p_tag, p_topic), 64), 'code', p_topic)
    from zil.push_device d where (d.customer_id = p_customer or d.staff_id = p_staff) and p_topic = any (coalesce(d.topics, v_mine));
  get diagnostics n = row_count;
  return n;
end $$;

create function app.push_on_notice() returns trigger language plpgsql security definer set search_path = app, zil, pg_temp as $$
begin
  perform app.push_notify(new.customer_id, null, (select topic from zil.notice_kind where template = new.template), new.title, new.body, new.link, new.template, new.urgent);
  return new;
end $$;
create trigger customer_notice_push after insert on zil.customer_notice for each row execute function app.push_on_notice();
create function app.push_on_alert() returns trigger language plpgsql security definer set search_path = app, zil, pg_temp as $$
begin
  perform app.push_notify(null, new.staff_id, case when new.tier = 'urgent' then 'alerts' when new.grp in ('leads', 'visitors') then new.grp when new.grp in ('orders', 'sales', 'production') then 'orders' else 'alerts' end,
    new.title, new.body, new.url, new.code, new.tier = 'urgent');
  return new;
end $$;
create trigger alert_push after insert on app.alert for each row when (new.tier <> 'digest') execute function app.push_on_alert();

-- ---------------------------------------------------------------- the app's calls (the server passes the signed-in person)
create function app.push_who(p jsonb) returns text language sql immutable as $$
  select case when nullif(p ->> 'customer_id', '') is not null then 'c:' || (p ->> 'customer_id')::uuid when nullif(p ->> 'staff_id', '') is not null then 's:' || (p ->> 'staff_id')::uuid end $$;
create function app.push_state(p jsonb) returns jsonb
language plpgsql stable security definer set search_path = app, zil, pg_temp as $$
declare v_who text := app.push_who(p); v_staff boolean := v_who like 's:%'; v_mine text[]; v_s uuid := nullif(p ->> 'customer_id', '')::uuid; v_t uuid := nullif(p ->> 'staff_id', '')::uuid;
begin
  if v_who is null then raise exception 'Sign in to continue.' using errcode = 'P0001'; end if;
  select topics into v_mine from zil.push_pref where who = v_who;
  return jsonb_build_object('role', case when v_staff then 'staff' else 'customer' end, 'all', to_jsonb(app.push_topics_all(v_staff)), 'topics', to_jsonb(coalesce(v_mine, app.push_topics_all(v_staff))), 'chosen', v_mine is not null,
    'this_device', exists (select 1 from zil.push_device where token = p ->> 'token' and (customer_id = v_s or staff_id = v_t)),
    'devices', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'device', device, 'platform', platform, 'created_at', created_at, 'last_sent_at', last_sent_at, 'this', token = p ->> 'token') order by created_at desc), '[]'::jsonb)
                from zil.push_device where customer_id = v_s or staff_id = v_t));
end $$;
-- A phone registers its token. A token moves with the phone: it belongs to whoever signed in on it last.
create function app.push_register(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, zil, pg_temp as $$
declare v_who text := app.push_who(p); v_id uuid; v_s uuid := nullif(p ->> 'customer_id', '')::uuid; v_t uuid := nullif(p ->> 'staff_id', '')::uuid;
begin
  if v_who is null then raise exception 'Sign in to continue.' using errcode = 'P0001'; end if;
  if coalesce(p ->> 'platform', '') not in ('ios', 'android') or length(coalesce(p ->> 'token', '')) < 20 then raise exception 'This phone could not be set up for alerts. Update the app and try again.' using errcode = 'P0001'; end if;
  if (select count(*) from zil.push_device where customer_id = v_s or staff_id = v_t) >= 10 then
    delete from zil.push_device where id = (select id from zil.push_device where customer_id = v_s or staff_id = v_t order by coalesce(last_sent_at, created_at) limit 1);
  end if;
  insert into zil.push_device as d (customer_id, staff_id, platform, token, device) values (v_s, case when v_s is null then v_t end, p ->> 'platform', p ->> 'token', coalesce(nullif(left(btrim(coalesce(p ->> 'device', '')), 80), ''), 'Phone'))
  on conflict (token) do update set customer_id = excluded.customer_id, staff_id = excluded.staff_id, platform = excluded.platform, device = excluded.device, fails = 0,
    topics = case when d.customer_id is not distinct from excluded.customer_id and d.staff_id is not distinct from excluded.staff_id then d.topics end
  returning id into v_id;
  return jsonb_build_object('id', v_id);
end $$;
create function app.push_unregister(p jsonb) returns jsonb language sql security definer set search_path = app, zil, pg_temp as $$
  with d as (delete from zil.push_device where (customer_id = nullif(p ->> 'customer_id', '')::uuid or staff_id = nullif(p ->> 'staff_id', '')::uuid)
    and (token = p ->> 'token' or id::text = p ->> 'id') returning 1)
  select jsonb_build_object('n', (select count(*) from d)) $$;
create function app.push_set_topics(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, zil, pg_temp as $$
declare v_who text := app.push_who(p); v text[] := array(select jsonb_array_elements_text(coalesce(p -> 'topics', '[]'::jsonb)));
begin
  if v_who is null then raise exception 'Sign in to continue.' using errcode = 'P0001'; end if;
  if not v <@ app.push_topics_all(v_who like 's:%') then raise exception 'Choose topics from the list.' using errcode = 'P0001'; end if;
  insert into zil.push_pref (who, topics) values (v_who, v) on conflict (who) do update set topics = excluded.topics, updated_at = now();
  return jsonb_build_object('topics', to_jsonb(v));
end $$;
create function app.push_test(p jsonb) returns jsonb language sql security definer set search_path = app, zil, pg_temp as $$
  with x as (insert into zil.push_outbox (device_id, topic, payload)
    select id, 'test', jsonb_build_object('title', 'Zillions alerts are on', 'body', 'This is how a proof, an order update or a quote will reach you.', 'url', case when staff_id is null then '/account/orders' else '/staff' end, 'tag', 'test', 'code', 'test')
    from zil.push_device where customer_id = nullif(p ->> 'customer_id', '')::uuid or staff_id = nullif(p ->> 'staff_id', '')::uuid returning 1)
  select jsonb_build_object('n', (select count(*) from x)) $$;
-- the sender's side (the minute tick)
create function app.push_due(p jsonb) returns jsonb language sql security definer set search_path = app, zil, pg_temp as $$
  with due as (select o.id from zil.push_outbox o where o.status = 'queued' and o.send_after <= now() order by o.id limit least(greatest(coalesce((p ->> 'limit')::integer, 50), 1), 200) for update skip locked),
       u as (update zil.push_outbox o set attempts = o.attempts + 1, send_after = now() + interval '5 minutes' from due where o.id = due.id returning o.id, o.device_id, o.urgent, o.payload)
  select jsonb_build_object('rows', (select coalesce(jsonb_agg(jsonb_build_object('id', u.id, 'token', d.token, 'platform', d.platform, 'urgent', u.urgent, 'payload', u.payload) order by u.id), '[]'::jsonb) from u join zil.push_device d on d.id = u.device_id)) $$;
create function app.push_result(p jsonb) returns jsonb
language plpgsql security definer set search_path = app, zil, pg_temp as $$
declare r jsonb; o zil.push_outbox; n integer := 0;
begin
  for r in select * from jsonb_array_elements(coalesce(p -> 'results', '[]'::jsonb)) loop
    select * into o from zil.push_outbox where id = (r ->> 'id')::bigint and status = 'queued';
    continue when o.id is null;
    if r ->> 'outcome' = 'sent' then
      update zil.push_outbox set status = 'sent', sent_at = now(), error = null where id = o.id;
      update zil.push_device set last_sent_at = now(), fails = 0 where id = o.device_id;
    elsif r ->> 'outcome' = 'gone' then
      delete from zil.push_device where id = o.device_id;    -- the app was removed: its queue goes with it
    elsif r ->> 'outcome' = 'refused' then
      update zil.push_outbox set status = 'failed', error = left(r ->> 'error', 300) where id = o.id;
      update zil.push_device set fails = fails + 1 where id = o.device_id;
      delete from zil.push_device where id = o.device_id and fails >= 3;
    else
      update zil.push_outbox set status = case when o.attempts >= 5 then 'failed' else 'queued' end, error = left(r ->> 'error', 300) where id = o.id;
    end if;
    n := n + 1;
  end loop;
  delete from zil.push_outbox where created_at < now() - interval '14 days';
  return jsonb_build_object('n', n);
end $$;
revoke all on function app.push_topics_all(boolean), app.push_path(text), app.push_who(jsonb) from public, anon, authenticated, service_role;
revoke all on function app.push_notify(uuid, uuid, text, text, text, text, text, boolean), app.push_on_notice(), app.push_on_alert() from public, anon, authenticated, service_role;
revoke all on function app.push_state(jsonb), app.push_register(jsonb), app.push_unregister(jsonb), app.push_set_topics(jsonb), app.push_test(jsonb), app.push_due(jsonb), app.push_result(jsonb) from public, anon, authenticated;
grant execute on function app.push_state(jsonb), app.push_register(jsonb), app.push_unregister(jsonb), app.push_set_topics(jsonb), app.push_test(jsonb), app.push_due(jsonb), app.push_result(jsonb) to service_role;

-- ---------------------------------------------------------------- account deletion asked from the app (the stores require it)
-- Orders stay for the tax record, so a person removes the account: Support gets a to-do and finishes it within 30 days.
create function app.customer_deletion(p_customer uuid, p_do text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c zil.customers;
begin
  select * into c from zil.customers where id = p_customer and deleted_at is null;
  if c.id is null then raise exception 'Sign in to continue.' using errcode = '42501'; end if;
  if p_do = 'withdraw' then
    update zil.customers set deletion_requested_at = null where id = c.id;
    update app.todo set done_at = now() where source = 'deletion:' || c.id and done_at is null;
    return jsonb_build_object('requested', false);
  end if;
  if c.deletion_requested_at is null then
    update zil.customers set deletion_requested_at = now() where id = c.id;
    insert into app.todo (title, priority, source, kind, role, detail, url, object_id)
    values ('Account deletion asked: remove the account within 30 days', 1, 'deletion:' || c.id, 'account_deletion', 'support', 'Asked from their account. Close open orders first, then remove the account.', '/staff/customers?q=' || c.email, c.id::text);
  end if;
  return jsonb_build_object('requested', true, 'at', coalesce(c.deletion_requested_at, now()));
end $$;
revoke all on function app.customer_deletion(uuid, text) from public, anon, authenticated;
grant execute on function app.customer_deletion(uuid, text) to service_role;

update app.schema_marker set version = 28, applied_at = now();
