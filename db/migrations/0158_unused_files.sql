-- 0158 Files nobody uses leave the storage (almash REQ-112; the owner said yes on Dec 25 2026). See docs/changes/2026-12-26-0158_unused_files.md
-- Artwork and previews a visitor uploads are private files. Until now one that never reached an order stayed for ever.
--   file_kept(key, cart, since)   a file came in, or the nightly walk of the folder found one the list did not know
--   files_in_cart(keys)           a cart that names them was priced: they stay 60 days more; gives back the ones already gone
--   files_unused()                files past their day that no row of the database names
--   file_drop(key)                right before a file is deleted: no, when a cart was opened in between
-- A file stays 8 days, and one that went in a cart 60 days after the cart was last seen, because the cart is on the visitor's own device.
create table app.stored_file (
  key        text primary key check (key ~ '^(designs|renders)/\d{4}/\d{2}/[0-9a-f-]{36}\.(png|jpg|pdf|eps|psd|svg)$'),
  keep_until timestamptz not null,
  gone_at    timestamptz
);
create index stored_file_due on app.stored_file (keep_until) where gone_at is null;
alter table app.stored_file enable row level security;
revoke all on app.stored_file from public, anon, authenticated, service_role;   -- the functions below are the only way in

create function app.file_kept(p_key text, p_cart boolean, p_since timestamptz) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  insert into app.stored_file (key, keep_until) values (p_key, coalesce(p_since, now()) + case when p_cart then interval '60 days' else interval '8 days' end)
    on conflict (key) do update set gone_at = null where stored_file.gone_at is not null   -- it was let go and is still there: the next night tries again
$$;
create function app.files_in_cart(p_keys text[]) returns text[] language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update app.stored_file set keep_until = now() + interval '60 days' where key = any (p_keys) and gone_at is null and keep_until < now() + interval '59 days';
  return (select coalesce(array_agg(key), '{}') from app.stored_file where key = any (p_keys) and gone_at is not null);
end $$;

-- Every table of the business is read, so a new feature that keeps a file's key is covered without a change here. Only its columns of words and
-- lists are: pictures and numbers name no file. Not use: the lists of uploads, and what is only a trace of a visit.
create function app._files_named(p_keys text[]) returns text[] language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare t record; v_found text[]; v_all text[] := '{}';
begin
  for t in select c.oid::regclass as tab, string_agg(format('x.%I::text', a.attname), ', ') as cols from pg_class c join pg_namespace n on n.oid = c.relnamespace
              join pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
              join pg_type y on y.oid = a.atttypid left join pg_type base on base.oid = nullif(y.typbasetype, 0)
            where c.relkind in ('r', 'm') and n.nspname in ('zil', 'app') and c.relname !~ '^(lens_|visit_live|visitor_signal)'
              and c.oid not in ('app.stored_file'::regclass, 'app.upload_receipt'::regclass)
              and (coalesce(base.typcategory, y.typcategory) in ('S', 'A', 'C') or coalesce(base.typname, y.typname) in ('json', 'jsonb', 'xml', 'hstore'))
            group by c.oid loop
    execute format($q$select array_agg(distinct m[1]) from (select concat_ws(' ', %s) as row_text from %s x) r, regexp_matches(r.row_text, '((?:designs|renders)/\d{4}/\d{2}/[0-9a-f-]{36}\.[a-z]{3})', 'g') m
      where r.row_text ~ '(designs|renders)/' and m[1] = any ($1)$q$, t.cols, t.tab) into v_found using p_keys;
    v_all := v_all || coalesce(v_found, '{}');
  end loop;
  return v_all;
end $$;

create function app.files_unused() returns text[] language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_due text[]; v_used text[];
begin
  select array_agg(key) into v_due from (select key from app.stored_file where gone_at is null and keep_until < now() order by keep_until limit 500) x;
  if v_due is null then return '{}'; end if;
  v_used := app._files_named(v_due);
  -- one that is used is looked at again in 60 days, so the 500 of a night are not always the same
  update app.stored_file set keep_until = now() + interval '60 days' where key = any (v_used);
  return array(select k from unnest(v_due) k where k <> all (v_used));
end $$;
create function app.file_drop(p_key text) returns boolean language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
begin
  update app.stored_file set gone_at = now() where key = p_key and gone_at is null and keep_until < now();
  if not found then return false; end if;
  delete from app.upload_receipt where answer ->> 'key' = p_key;   -- a retry of that upload stores the file again
  return true;
end $$;
revoke all on function app.file_kept(text, boolean, timestamptz), app.files_in_cart(text[]), app._files_named(text[]), app.files_unused(), app.file_drop(text) from public, anon, authenticated, service_role;
grant execute on function app.file_kept(text, boolean, timestamptz), app.files_in_cart(text[]), app.files_unused(), app.file_drop(text) to service_role;

update app.schema_marker set version = 158, applied_at = now();
