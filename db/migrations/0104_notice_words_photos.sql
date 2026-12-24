-- 0104 Three parts of the walk (REQ-035, REQ-036). First: an update never shows a sentence with a gap in it (REQ-035): "Expected between and ." was saved when an order had no
-- dates yet. A sentence whose value is missing is left out while another sentence stays; the emails already do this.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $f$
declare v_def text := pg_get_functiondef(p_sig);
begin
  if position(p_old in v_def) = 0 then raise exception 'patch_fn: text not found in %', p_sig; end if;
  execute replace(v_def, p_old, p_new);
end $f$;

select pg_temp.patch_fn('app.fill(text, jsonb)'::regprocedure,
  $o$  if v is null then return null; end if;$o$,
  $n$  if v is null then return null; end if;
  v := coalesce((select string_agg(t.s, ' ' order by t.n) from regexp_split_to_table(v, '(?<=[.?!])\s+') with ordinality t(s, n)
                  where not exists (select 1 from regexp_matches(t.s, '\{([a-z_]+)\}', 'g') m(g) where coalesce(btrim(p_vars ->> m.g[1]), '') = '')), v);$n$);

-- the ones already saved
update zil.customer_notice set body = replace(body, ' Expected between and .', '') where body like '% Expected between and .';

-- our address in the email footer and on the invoice is Ontario, without a city (only where the first wording is still there)
update zil.settings set value = jsonb_set(value, '{footer_address}', '"Zillions, Ontario, Canada"') where key = 'email' and value ->> 'footer_address' = 'Zillions, Toronto, Ontario, Canada';
update zil.settings set value = jsonb_set(value, '{address}', '"Ontario, Canada"') where key = 'invoice' and value ->> 'address' = 'Toronto, Ontario, Canada';

-- ---------------------------------------------------------------- product photos on our own address
-- The site shows pictures from its own address only (img-src 'self'), so a photo kept at the supplier never showed. A page now
-- gets /media/<product>/<md5 of the stored address>, and the site fetches that one stored address, checks it and keeps a copy.
create function app.photo_host(p_url text) returns boolean language sql immutable set search_path = '' as $$
  select p_url ~ '^https://(media\.sanmarcanada\.com|cdn\.shopify\.com)/[A-Za-z0-9_./%?=&+~,-]+$' $$;
create function app.photo_paths(p_slug text, p_variants jsonb) returns jsonb language sql immutable set search_path = '' as $$
  select coalesce(jsonb_agg(v.x || jsonb_build_object('images', (
    select coalesce(jsonb_agg(case when i.u like '/%' then i.u else '/media/' || p_slug || '/' || md5(i.u) end order by i.n), '[]'::jsonb)
      from jsonb_array_elements_text(case when jsonb_typeof(v.x -> 'images') = 'array' then v.x -> 'images' else '[]'::jsonb end) with ordinality i(u, n)
     where i.u ~ '^/[^/]' or app.photo_host(i.u))) order by v.n), '[]'::jsonb)
  from jsonb_array_elements(p_variants) with ordinality v(x, n) $$;
-- the stored address behind /media/<product>/<md5>, or null: nothing else can be fetched
create function app.product_photo(p_slug text, p_hash text) returns text
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select i.u from zil.products x, jsonb_array_elements(x.variants) v, jsonb_array_elements_text(case when jsonb_typeof(v -> 'images') = 'array' then v -> 'images' else '[]'::jsonb end) i(u)
   where x.slug = p_slug and md5(i.u) = p_hash and app.photo_host(i.u) limit 1 $$;
revoke all on function app.photo_host(text), app.photo_paths(text, jsonb), app.product_photo(text, text) from public, anon, authenticated;
grant execute on function app.product_photo(text, text) to service_role;
select pg_temp.patch_fn('app.product_json(zil.products)'::regprocedure, $o$'variants', p.variants,$o$, $n$'variants', app.photo_paths(p.slug, p.variants),$n$);

-- ---------------------------------------------------------------- the home page
-- One product of each kind for the home page's live price and its product pictures: a hand-kept product before one from the
-- supplier's feed, then the one with the most colours. A kind with nothing to sell is left out.
create function app.home_products() returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('slug', p.slug, 'type', p.product_type, 'methods', to_jsonb(p.available_methods),
      'colours', (select jsonb_agg(jsonb_build_object('color', v.x ->> 'color', 'color_hex', v.x ->> 'color_hex') order by v.n) from jsonb_array_elements(p.variants) with ordinality v(x, n) where v.n <= 7))
    order by array_position(array['t-shirt','hoodie','crewneck','hat-snapback','tote-bag','long-sleeve','polo','jacket','hat-dad','hat-fitted'], p.product_type)), '[]'::jsonb)
  from (select distinct on (x.product_type) x.* from zil.products x
         where x.is_active and x.product_type <> 'promo' and jsonb_array_length(x.variants) > 0 and cardinality(x.available_methods) > 0
         order by x.product_type, (x.price_source = 'manual') desc, jsonb_array_length(x.variants) desc, x.name) p $$;
revoke all on function app.home_products() from public, anon, authenticated;
grant execute on function app.home_products() to service_role;

update app.schema_marker set version = 104, applied_at = now();
