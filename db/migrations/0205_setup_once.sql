-- REQ-052: a stitch file is paid for once. The pages say a repeat order reuses it, and the price charged digitizing on every order line.
-- The site asks which of the stitched places in a cart were made before: the same artwork, place, size and stitch count on a paid order.

-- locks-ok: order_items is small and the index is made in well under a second
create index order_items_stitched on zil.order_items using gin ((specs -> 'sides') jsonb_path_ops) where print_method = 'embroidery';
create index order_items_stitched_file on zil.order_items (design_key) where print_method = 'embroidery';

-- p: [{place, files: [keys, sorted], print_size, count}], at most 400 (50 lines of 8 places). Returns the positions, from 0, that were made.
-- The artwork of a place is its files, else its picture (a design of text only). One file counts for every place on a line without sides,
-- and on a line that got new artwork after the order: the same rule as src/lib/pricing/setup.ts.
create function app.stitched_before(p jsonb) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(e.n - 1 order by e.n), '[]'::jsonb)
    from jsonb_array_elements(case when jsonb_typeof(p) = 'array' and jsonb_array_length(p) <= 400 then p else '[]'::jsonb end) with ordinality e (x, n)
   where exists (
     select 1 from zil.order_items i join zil.orders o on o.id = i.order_id
      where i.print_method = 'embroidery' and o.paid_at is not null and o.status not in ('cancelled', 'refunded')
        and e.x ->> 'place' = any (i.locations) and i.specs ->> 'print_size' = e.x ->> 'print_size' and i.specs ->> 'stitch_count' = e.x ->> 'count'
        and case when jsonb_typeof(i.specs -> 'sides') is distinct from 'array' or i.specs -> 'new_artwork' = 'true'::jsonb then e.x -> 'files' = jsonb_build_array(i.design_key)
                 else exists (select 1 from jsonb_array_elements(i.specs -> 'sides') s where s ->> 'location' = e.x ->> 'place'
                   and case when jsonb_array_length(s -> 'files') > 0 then s -> 'files' @> (e.x -> 'files') and s -> 'files' <@ (e.x -> 'files') else e.x -> 'files' = jsonb_build_array(s -> 'render') end) end
        -- the same files, found through an index
        and (i.design_key = e.x -> 'files' ->> 0
          or i.specs -> 'sides' @> jsonb_build_array(jsonb_build_object('location', e.x -> 'place', 'files', e.x -> 'files'))
          or i.specs -> 'sides' @> jsonb_build_array(jsonb_build_object('location', e.x -> 'place', 'render', e.x -> 'files' -> 0))));
$$;
revoke all on function app.stitched_before(jsonb) from public, anon, authenticated, service_role;
grant execute on function app.stitched_before(jsonb) to service_role;

-- The same file sent again keeps its first key: the designer sends its print of a text each time a design goes in the cart, and a person
-- uploads the same logo for the next order. Files from before have no fingerprint and get none: they are matched by their key alone.
alter table app.stored_file add column sha256 text check (sha256 ~ '^[0-9a-f]{64}$');
create index stored_file_sha on app.stored_file (sha256) where sha256 is not null and gone_at is null;
/** The key that already holds these bytes, kept as long as a new file would be; null when there is none. */
create function app.file_same(p_sha text, p_prefix text, p_cart boolean) returns text language sql security definer set search_path = pg_catalog, pg_temp as $$
  update app.stored_file f set keep_until = greatest(f.keep_until, now() + case when p_cart then interval '60 days' else interval '8 days' end)
   where f.gone_at is null and f.key = (select x.key from app.stored_file x where x.sha256 = p_sha and x.gone_at is null and split_part(x.key, '/', 1) = p_prefix order by x.key limit 1) returning f.key
$$;
create function app.file_sha(p_key text, p_sha text) returns void language sql security definer set search_path = pg_catalog, pg_temp as $$
  update app.stored_file set sha256 = p_sha where key = p_key
$$;
revoke all on function app.file_same(text, text, boolean), app.file_sha(text, text) from public, anon, authenticated, service_role;
grant execute on function app.file_same(text, text, boolean), app.file_sha(text, text) to service_role;

-- A new design needs its own setup: a line whose setup was not charged keeps its artwork, and so does the line that paid for it.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;
select pg_temp.patch_fn('app.order_artwork_add(text,uuid,text,text)'::regprocedure, 'update zil.order_items set design_key = p_key,',
$n$if i.design_key is distinct from p_key and (i.specs ? 'setup_done' or exists (select 1 from zil.order_items x where x.order_id = o.id and x.id <> i.id and x.print_method = i.print_method and x.specs ? 'setup_done'
       and (x.design_key = i.design_key or x.specs -> 'sides' @> jsonb_build_array(jsonb_build_object('files', jsonb_build_array(i.design_key))) or i.specs -> 'sides' @> jsonb_build_array(jsonb_build_object('files', jsonb_build_array(x.design_key)))))) then
    raise exception 'The price of this order counts on the same design as before. Write to us to change the design, or place a new order with it.' using errcode = '22023'; end if;
  update zil.order_items set design_key = p_key,$n$);

update app.schema_marker set version = 205, applied_at = now();
