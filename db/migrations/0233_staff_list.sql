-- 0233_staff_list: staff access follows the hub's list (platform REQ-150). See docs/changes. Tests: db/tests/06_accounts_door.sql, 26_r48_port.sql.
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


-- The hub's word on a person: role, name, and active or ended. Their row is made at the first sign-in, so somebody who never signed in
-- gets no work and no email. A role this business does not have opens nothing. An Admin's own pause (suspended_at) is not touched.
-- The hub counts mv up with every change: a message with a lower one is old and is skipped.
alter table app.staff add column sessions_from timestamptz, add column hub_mv integer;
create function app.staff_sync(p jsonb) returns boolean language plpgsql security definer set search_path = app, pg_temp as $$
declare v_id uuid := (p ->> 'staff_id')::uuid; v_on boolean := p ->> 'status' = 'active' and coalesce(p ->> 'role', '') in ('admin', 'sales', 'support', 'production', 'finance'); v_mv integer := (p ->> 'mv')::integer; s app.staff;
begin
  if v_id is null or coalesce(p ->> 'status', '') not in ('active', 'ended') then raise exception 'The staff id and the status, active or ended, are needed.' using errcode = '22023'; end if;
  select * into s from app.staff where id = v_id for update;
  if s.id is null then return false; end if;
  if v_mv < s.hub_mv then return true; end if;
  update app.staff set active = v_on, hub_mv = coalesce(v_mv, hub_mv) where id = v_id;
  if v_on then
    update app.staff set role = p ->> 'role', name = coalesce(left(nullif(btrim(p ->> 'name'), ''), 120), name), email = coalesce(lower(nullif(btrim(p ->> 'email'), '')), email) where id = v_id;
  end if;
  if not v_on then perform app.staff_sessions_end(v_id); end if;
  if s.active is distinct from v_on or s.role is distinct from p ->> 'role' then
    insert into app.audit_log (actor, action, subject, detail) values ('hub', 'staff_sync', v_id::text, jsonb_build_object('active', v_on, 'role', p ->> 'role', 'before', s.role));
  end if;
  return true;
end $$;
-- The sessions of one person end, website and app: one the hub has not confirmed since this moment is over. With a moment (a new
-- authenticator), only those from before it.
create function app.staff_sessions_end(p_staff uuid, p_before timestamptz default null) returns void language sql security definer set search_path = app, pg_temp as $$
  update app.staff set sessions_from = greatest(sessions_from, least(p_before, now())) where id = p_staff;
  update app.staff_app_token set ended_at = now() where staff_id = p_staff and ended_at is null and created_at <= coalesce(p_before, now()); $$;

-- p_checked: when the hub last confirmed this session (seconds)
drop function app.staff_state(uuid, text);
create function app.staff_state(p_id uuid, p_sid text, p_checked bigint default null) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.staff;
begin
  select * into s from app.staff where id = p_id;
  if s.id is not null and s.active and s.suspended_at is null and (s.last_seen_at is null or s.last_seen_at < now() - interval '10 minutes') then
    update app.staff set last_seen_at = now() where id = p_id;
  end if;
  return jsonb_build_object('active', coalesce(s.active, false), 'role', s.role, 'name', s.name, 'suspended', s.suspended_at is not null,
    'revoked', exists (select 1 from app.revoked_sessions where sid = p_sid) or coalesce(p_checked < extract(epoch from s.sessions_from)::bigint, false));
end $$;

-- the hub let them in: they are staff here too
select pg_temp.patch_fn('app.staff_from_sso(uuid,text,text,text,boolean)'::regprocedure, 'owner = excluded.owner, last_sign_in_at = now();', 'owner = excluded.owner, active = true, last_sign_in_at = now();');
-- what a person does in the hub is for active staff whose access is not paused, as at the door
select pg_temp.patch_fn('app.internal_action(jsonb,uuid)'::regprocedure, 'where id = p_staff and active)', 'where id = p_staff and active and suspended_at is null)');
select pg_temp.patch_fn('app.bug_report_staff(uuid)'::regprocedure, 'where s.id = p_by and s.active', 'where s.id = p_by and s.active and s.suspended_at is null');
-- replaced by staff_sync; nothing calls it
drop function app.staff_set_active(uuid, boolean);

revoke all on function app.staff_sync(jsonb), app.staff_sessions_end(uuid, timestamptz), app.staff_state(uuid, text, bigint) from public, anon, authenticated;
grant execute on function app.staff_sync(jsonb), app.staff_sessions_end(uuid, timestamptz), app.staff_state(uuid, text, bigint) to service_role;

update app.schema_marker set version = 233, applied_at = now();
