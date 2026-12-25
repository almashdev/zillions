-- 0144 Photos and files sent in the background (almash REQ-112, Dec 25 2026). See docs/changes/2026-12-25-0144_uploads.md
-- Uploads sent in the background (kit uploads): what was already stored for a key the device made, so a retry stores nothing
-- twice. After platform. One table behind the server role; storeOnce in @almash/kit/uploads/server calls the functions.
--   upload_claim(owner, place, key)          {"state":"new","try":n}, {"state":"busy"} or {"state":"done","answer":{...}}
--   upload_done(owner, place, key, answer)   keeps the answer; the first one kept wins and is given back
--   upload_release(owner, place, key, try)   the try failed: the next one starts clean
-- Owner is the account's id. A device keeps a file for 7 days, so a key is kept for 14. A try with no answer after 5 minutes
-- (the server stopped) may be taken over.
create table app.upload_receipt (
  owner      text not null check (length(owner) between 1 and 160 and owner !~ '[@[:space:]]'),
  place      text not null check (place ~ '^[a-z0-9][a-z0-9_-]{0,59}$'),
  key        uuid not null,
  tries      int not null default 1,
  claimed_at timestamptz not null default now(),
  answer     jsonb check (pg_column_size(answer) <= 8192),
  created_at timestamptz not null default now(),
  primary key (owner, place, key)
);
create index upload_receipt_created on app.upload_receipt (created_at);
alter table app.upload_receipt enable row level security;
revoke all on app.upload_receipt from public, anon, authenticated, service_role;   -- the functions below are the only way in

create function app.upload_claim(p_owner text, p_place text, p_key uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare r app.upload_receipt;
begin
  -- a photo of a report nobody sent is still in the storage: its line goes with it (claim_photos_unused)
  delete from app.upload_receipt where created_at < now() - interval '14 days' and (place <> 'claim-photo' or answer is null);
  insert into app.upload_receipt as u (owner, place, key) values (p_owner, p_place, p_key)
    on conflict (owner, place, key) do update set tries = u.tries + 1, claimed_at = now()
      where u.answer is null and u.claimed_at < now() - interval '5 minutes'
    returning * into r;
  if found then return jsonb_build_object('state', 'new', 'try', r.tries); end if;
  select * into r from app.upload_receipt where owner = p_owner and place = p_place and key = p_key;
  if r.answer is null then return jsonb_build_object('state', 'busy'); end if;
  return jsonb_build_object('state', 'done', 'answer', r.answer);
end $$;
create function app.upload_done(p_owner text, p_place text, p_key uuid, p_answer jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v jsonb;
begin
  update app.upload_receipt set answer = coalesce(answer, p_answer) where owner = p_owner and place = p_place and key = p_key returning answer into v;
  return coalesce(v, p_answer);
end $$;
create function app.upload_release(p_owner text, p_place text, p_key uuid, p_try int) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  delete from app.upload_receipt where owner = p_owner and place = p_place and key = p_key and answer is null and tries = p_try
$$;
revoke all on function app.upload_claim(text, text, uuid), app.upload_done(text, text, uuid, jsonb), app.upload_release(text, text, uuid, int) from public, anon, authenticated;
grant execute on function app.upload_claim(text, text, uuid), app.upload_done(text, text, uuid, jsonb), app.upload_release(text, text, uuid, int) to service_role;

-- What a person's earlier uploads were stored as: the save names the keys its device made, never a storage address, and gets
-- back only what the same person sent to the same place.
create function app.upload_answers(p_owner text, p_place text, p_keys uuid[]) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(r.answer order by k.n), '[]'::jsonb)
    from unnest(p_keys) with ordinality k(key, n) join app.upload_receipt r on r.owner = p_owner and r.place = p_place and r.key = k.key and r.answer is not null
$$;
revoke all on function app.upload_answers(text, text, uuid[]) from public, anon, authenticated;
grant execute on function app.upload_answers(text, text, uuid[]) to service_role;

-- Photos sent for a report that was never sent: the nightly job deletes the files, then their lines. The line of a photo that a report holds
-- goes after 14 days as every other.
create function app.claim_photos_unused() returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  delete from app.upload_receipt r where r.place = 'claim-photo' and r.created_at < now() - interval '14 days'
    and exists (select 1 from zil.claim_photos f where f.storage_key = r.answer ->> 'key');
  return (select coalesce(jsonb_agg(jsonb_build_object('id', x.key, 'key', x.answer ->> 'key')), '[]'::jsonb) from (
    select r.key, r.answer from app.upload_receipt r where r.place = 'claim-photo' and r.answer is not null and r.created_at < now() - interval '8 days'
      and not exists (select 1 from zil.claim_photos f where f.storage_key = r.answer ->> 'key') order by r.created_at limit 500) x);
end $$;
create function app.claim_photos_dropped(p_ids uuid[]) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  delete from app.upload_receipt r where r.place = 'claim-photo' and r.key = any (p_ids) and r.created_at < now() - interval '8 days'
    and not exists (select 1 from zil.claim_photos f where f.storage_key = r.answer ->> 'key')
$$;
revoke all on function app.claim_photos_unused(), app.claim_photos_dropped(uuid[]) from public, anon, authenticated;
grant execute on function app.claim_photos_unused(), app.claim_photos_dropped(uuid[]) to service_role;

update app.schema_marker set version = 144, applied_at = now();
