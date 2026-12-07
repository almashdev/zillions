-- 0076 REQ-055 (Almash): "What's new" pop-up for staff, once per person and release (from BuyBack 0074 and TokenRocket 0055).
-- The database keeps only who has seen which release; the words live in code (src/features/whats-new/notes.ts). The kit whatsnew module draws the pop-up.
create table app.staff_release_seen (
  staff_id uuid not null references app.staff (id) on delete cascade,
  release  text not null check (release ~ '^[a-z0-9][a-z0-9_-]{0,31}$'),
  seen_at  timestamptz not null default now(),
  primary key (staff_id, release)
);
alter table app.staff_release_seen enable row level security;
revoke all on app.staff_release_seen from public, anon, authenticated, service_role;

create function app.staff_release_seen_list(p_staff uuid) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce((select jsonb_agg(r.release order by r.release) from app.staff_release_seen r where r.staff_id = p_staff), '[]'::jsonb)
$$;
create function app.staff_release_seen_mark(p_staff uuid, p_release text) returns void language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  if coalesce(p_release, '') !~ '^[a-z0-9][a-z0-9_-]{0,31}$' then raise exception 'That release name is not valid.' using errcode = 'P0001'; end if;
  if not exists (select 1 from app.staff s where s.id = p_staff and s.active and s.suspended_at is null) then raise exception 'You do not have access.' using errcode = '42501'; end if;
  insert into app.staff_release_seen (staff_id, release) values (p_staff, p_release) on conflict do nothing;
end $$;
revoke all on function app.staff_release_seen_list(uuid), app.staff_release_seen_mark(uuid, text) from public, anon, authenticated;
grant execute on function app.staff_release_seen_list(uuid), app.staff_release_seen_mark(uuid, text) to service_role;
update app.schema_marker set version = 76, applied_at = now();
