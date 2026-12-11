-- 0077 REQ-094: staff sign-in for the native app. A signed-in aal2 staff web session mints a one-time code (hashed, 2
-- minutes, single use); the app trades it for an app staff token (hashed, 12 hour life that slides on use and stops at
-- 30 days). Both are bound to the staff row: an inactive or suspended person, or a hub session that was ended, is refused
-- at once. Only hashes are stored. Nothing here is reachable from a browser role.
create table app.staff_app_code (
  code_hash  text primary key check (code_hash ~ '^[0-9a-f]{64}$'),
  staff_id   uuid not null references app.staff (id) on delete cascade,
  sid        text not null,
  sfa        bigint not null,
  mv         bigint not null default 0,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  used_at    timestamptz
);
create index staff_app_code_staff on app.staff_app_code (staff_id, created_at desc);
create table app.staff_app_token (
  token_hash   text primary key check (token_hash ~ '^[0-9a-f]{64}$'),
  staff_id     uuid not null references app.staff (id) on delete cascade,
  sid          text not null,
  device       text not null default 'Phone',
  platform     text not null default 'ios' check (platform in ('ios', 'android')),
  sfa          bigint not null,
  mv           bigint not null default 0,
  checked_at   timestamptz not null default now(),
  created_at   timestamptz not null default now(),
  last_used_at timestamptz not null default now(),
  expires_at   timestamptz not null,
  hard_expires_at timestamptz not null,
  ended_at     timestamptz
);
create index staff_app_token_staff on app.staff_app_token (staff_id, created_at desc);
alter table app.staff_app_code enable row level security;
alter table app.staff_app_token enable row level security;
revoke all on app.staff_app_code, app.staff_app_token from public, anon, authenticated, service_role;

-- The web session asks for a code. Refused for a break-glass session (its hour is for the web only), an inactive or
-- suspended person, and a session the hub or an Admin ended. At most 5 open codes a person.
create function app.staff_app_code_make(p_staff uuid, p_sid text, p_sfa bigint, p_mv bigint, p_hash text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if p_sid is null or p_sid like 'bg-%' then raise exception 'The emergency sign-in cannot open the app.' using errcode = '42501'; end if;
  if not exists (select 1 from app.staff s where s.id = p_staff and s.active and s.suspended_at is null) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  if exists (select 1 from app.revoked_sessions where sid = p_sid) then raise exception 'Your session ended. Sign in again.' using errcode = '42501'; end if;
  delete from app.staff_app_code where expires_at < now() - interval '1 day';
  if (select count(*) from app.staff_app_code where staff_id = p_staff and used_at is null and expires_at > now()) >= 5 then raise exception 'Too many app sign-ins are open. Wait two minutes.' using errcode = '22023'; end if;
  insert into app.staff_app_code (code_hash, staff_id, sid, sfa, mv, expires_at) values (p_hash, p_staff, p_sid, p_sfa, coalesce(p_mv, 0), now() + interval '2 minutes');
  insert into app.audit_log (actor, action, subject) values (p_staff::text, 'staff_app_code', 'app');
  return jsonb_build_object('ok', true);
end $$;

-- The app trades the code once. The same checks as above run again, then the token is made.
create function app.staff_app_code_trade(p_code_hash text, p_token_hash text, p_device text, p_platform text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare c app.staff_app_code; s app.staff;
begin
  select * into c from app.staff_app_code where code_hash = p_code_hash for update;
  if c.code_hash is null or c.used_at is not null or c.expires_at <= now() then
    return jsonb_build_object('ok', false, 'message', 'This sign-in expired or was already used. Start again from the app.');
  end if;
  update app.staff_app_code set used_at = now() where code_hash = p_code_hash;
  select * into s from app.staff where id = c.staff_id;
  if s.id is null or not s.active or s.suspended_at is not null or exists (select 1 from app.revoked_sessions where sid = c.sid) then
    return jsonb_build_object('ok', false, 'message', 'You do not have access.');
  end if;
  insert into app.staff_app_token (token_hash, staff_id, sid, device, platform, sfa, mv, expires_at, hard_expires_at)
  values (p_token_hash, c.staff_id, c.sid, left(coalesce(nullif(btrim(p_device), ''), 'Phone'), 80), case when p_platform = 'android' then 'android' else 'ios' end, c.sfa, c.mv, now() + interval '12 hours', now() + interval '30 days');
  insert into app.audit_log (actor, action, subject, detail) values (c.staff_id::text, 'staff_app_sign_in', 'app', jsonb_build_object('device', left(coalesce(p_device, ''), 80)));
  return jsonb_build_object('ok', true, 'staff_id', s.id, 'name', s.name, 'role', s.role);
end $$;

-- Who holds this token right now, or ok false. Read on every call. Slides the 12 hours (not past the 30 days) at most once a minute.
create function app.staff_app_token_state(p_token_hash text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare t app.staff_app_token; s app.staff;
begin
  select * into t from app.staff_app_token where token_hash = p_token_hash;
  if t.token_hash is null or t.ended_at is not null or t.expires_at <= now() or t.hard_expires_at <= now() then return jsonb_build_object('ok', false); end if;
  select * into s from app.staff where id = t.staff_id;
  if s.id is null or not s.active or s.suspended_at is not null or exists (select 1 from app.revoked_sessions where sid = t.sid) then
    update app.staff_app_token set ended_at = now() where token_hash = p_token_hash and ended_at is null;
    return jsonb_build_object('ok', false);
  end if;
  if t.last_used_at < now() - interval '1 minute' then
    update app.staff_app_token set last_used_at = now(), expires_at = least(now() + interval '12 hours', hard_expires_at) where token_hash = p_token_hash;
  end if;
  return jsonb_build_object('ok', true, 'staff_id', s.id, 'name', s.name, 'role', s.role, 'sid', t.sid, 'sfa', t.sfa, 'mv', t.mv,
    'checked_at', extract(epoch from t.checked_at)::bigint, 'exp', extract(epoch from least(now() + interval '12 hours', t.hard_expires_at))::bigint);
end $$;

-- After a good hub check: when it was, the second factor time and membership version the hub reported.
create function app.staff_app_token_checked(p_token_hash text, p_sfa bigint, p_mv bigint) returns void
language sql security definer set search_path = pg_catalog, pg_temp as $$
  update app.staff_app_token set checked_at = now(), sfa = greatest(sfa, coalesce(p_sfa, sfa)), mv = coalesce(p_mv, mv) where token_hash = p_token_hash and ended_at is null $$;

-- Sign out (this phone), or end every app token of a person.
create function app.staff_app_token_end(p_token_hash text) returns void
language sql security definer set search_path = pg_catalog, pg_temp as $$
  update app.staff_app_token set ended_at = now() where token_hash = p_token_hash and ended_at is null $$;
create function app.staff_app_tokens_end(p_staff uuid) returns integer
language sql security definer set search_path = pg_catalog, pg_temp as $$
  with e as (update app.staff_app_token set ended_at = now() where staff_id = p_staff and ended_at is null returning 1) select count(*)::integer from e $$;

-- Old rows go: codes after a day, tokens a week after they ended or ran out.
create function app.staff_app_purge() returns integer
language sql security definer set search_path = pg_catalog, pg_temp as $$
  with a as (delete from app.staff_app_code where expires_at < now() - interval '1 day' returning 1),
       b as (delete from app.staff_app_token where least(coalesce(ended_at, hard_expires_at), hard_expires_at) < now() - interval '7 days' returning 1)
  select (select count(*) from a)::integer + (select count(*) from b)::integer $$;

revoke all on function app.staff_app_code_make(uuid, text, bigint, bigint, text), app.staff_app_code_trade(text, text, text, text), app.staff_app_token_state(text),
  app.staff_app_token_checked(text, bigint, bigint), app.staff_app_token_end(text), app.staff_app_tokens_end(uuid), app.staff_app_purge() from public, anon, authenticated;
grant execute on function app.staff_app_code_make(uuid, text, bigint, bigint, text), app.staff_app_code_trade(text, text, text, text), app.staff_app_token_state(text),
  app.staff_app_token_checked(text, bigint, bigint), app.staff_app_token_end(text), app.staff_app_tokens_end(uuid), app.staff_app_purge() to service_role;
update app.schema_marker set version = 77, applied_at = now();
