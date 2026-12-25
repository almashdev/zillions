-- 0122 Phone alerts (REQ-012): when another person signs in on a phone, the alerts that still wait for it were meant for the person before
-- and are deleted, whichever way the owner changes. Old alerts are cleaned by the time they were due, not the time they were made, so one
-- that waits for a later hour is not lost.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
create function app.push_new_owner() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  delete from zil.push_outbox where device_id = new.id and status = 'queued';
  return new;
end $$;
revoke all on function app.push_new_owner() from public, anon, authenticated, service_role;
create trigger push_new_owner after update of customer_id, staff_id on zil.push_device for each row
  when (old.customer_id is distinct from new.customer_id or old.staff_id is distinct from new.staff_id) execute function app.push_new_owner();
select pg_temp.patch_fn('app.push_result(jsonb)'::regprocedure, 'delete from zil.push_outbox where created_at <', 'delete from zil.push_outbox where send_after <');
update app.schema_marker set version = 122, applied_at = now();
