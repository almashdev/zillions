-- 0102 Product search finds what people type. "hoodie" found nothing, because the products are named "Hooded Sweatshirt". Each word of the
-- search must now be in the name, the brand, the kind of product or its everyday name. Site and app share it. Test: db/tests/99_product_search.sql.
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- Letters and digits only, so "T-Shirt", "tshirt" and "t shirt" are one word; a final s is dropped ("hoodies").
create function app.product_found(p_name text, p_brand text, p_type text, p_q text) returns boolean
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select not exists (
    select 1 from regexp_split_to_table(regexp_replace(lower(p_q), '\mt[- ]shirt', 'tshirt', 'g'), '\s+') w(word),
      lateral (select regexp_replace(regexp_replace(w.word, '[^[:alnum:]]', '', 'g'), '(...)s$', '\1') as t) c,
      lateral (select regexp_replace(lower(concat_ws(' ', p_name, p_brand, p_type, case
        when p_type = 't-shirt' then 'tee tshirt shirt' when p_type = 'long-sleeve' then 'longsleeve tee tshirt shirt'
        when p_type = 'hoodie' then 'hoody hooded sweater sweatshirt' when p_type = 'crewneck' then 'crew sweater sweatshirt'
        when p_type like 'hat-%' then 'hat cap' when p_type = 'tote-bag' then 'tote bag' when p_type = 'polo' then 'golf shirt' end)), '[^[:alnum:] ]', '', 'g') as h) s
    where c.t <> '' and position(c.t in s.h) = 0) $$;
revoke all on function app.product_found(text, text, text, text) from public;

select pg_temp.patch_fn('app.products_list(jsonb)',
  $$x.name ilike '%' || replace(replace(v_q, '%', ''), '_', '') || '%' or x.brand ilike '%' || replace(replace(v_q, '%', ''), '_', '') || '%'$$,
  $$app.product_found(x.name, x.brand, x.product_type, v_q)$$);
update app.schema_marker set version = 102, applied_at = now();
