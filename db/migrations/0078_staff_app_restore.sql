-- 0078 REQ-094: a paused staff member asks for access back from the native app. The site does this at /staff-restore with
-- the web session's cookie; the app has no cookie, so the person is named by the app staff token they already hold (a
-- 256 bit secret, only its hash is stored). The token proves who is asking; it opens nothing else: a paused person is
-- refused everywhere else at once (0077). The request itself is app.staff_restore_request (0053), the same one the site uses.
create function app.staff_app_paused(p_token_hash text) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists (
    select 1 from app.staff_app_token t join app.staff s on s.id = t.staff_id
    where t.token_hash = p_token_hash and t.hard_expires_at > now() and s.active and s.suspended_at is not null) $$;

create function app.staff_app_restore_ask(p_token_hash text, p_note text) returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_staff uuid;
begin
  select t.staff_id into v_staff from app.staff_app_token t join app.staff s on s.id = t.staff_id
   where t.token_hash = p_token_hash and t.hard_expires_at > now() and s.active and s.suspended_at is not null;
  if v_staff is null then raise exception 'Your access is not suspended. Open the staff portal.' using errcode = '22023'; end if;
  return app.staff_restore_request(v_staff, p_note);
end $$;

revoke all on function app.staff_app_paused(text), app.staff_app_restore_ask(text, text) from public, anon, authenticated;
grant execute on function app.staff_app_paused(text), app.staff_app_restore_ask(text, text) to service_role;
update app.schema_marker set version = 78, applied_at = now();
