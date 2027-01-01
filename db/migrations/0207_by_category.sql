-- 0207 Buy by category (REQ-052, platform REQ-148): the customer picks "T-shirt" or "Hoodie", we pick the brand.
-- Each kind of garment has one product called our pick. It shows the colours, sizes and print methods of one real garment of that
-- kind, the one whose blanks cost us least, so the designer, the cart, the checkout and the app treat it like any product. Its blanks may come from
-- any similar garment of the kind that costs no more than what the customer paid for the garment. A kind with nothing to sell is one To do (the kit's sql/by-category.sql.tmpl).
-- Test: db/tests/99_zzzzzzzzzzzzz_by_category.sql.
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

alter table zil.products add column our_pick boolean not null default false, add column our_pick_of uuid references zil.products (id) on delete set null;
create index products_our_pick_of on zil.products (our_pick_of) where our_pick_of is not null;
create unique index products_our_pick on zil.products (product_type) where our_pick;

-- The kinds a customer can pick, in the order the site shows them.
create function app.garment_kinds() returns table (code text, label text, sort integer)
language sql immutable set search_path = pg_catalog, pg_temp as $$
  values ('t-shirt', 'T-shirt', 1), ('hoodie', 'Hoodie', 2), ('crewneck', 'Crewneck', 3), ('hat-snapback', 'Snapback hat', 4), ('tote-bag', 'Tote bag', 5),
         ('long-sleeve', 'Long sleeve shirt', 6), ('polo', 'Polo', 7), ('jacket', 'Jacket', 8), ('hat-dad', 'Dad hat', 9), ('hat-fitted', 'Fitted hat', 10) $$;

-- What a blank costs us for a product: the cheapest one a provider has in stock. Null when nobody lists it.
create function app.product_blank_cents(p zil.products) returns bigint
language sql stable set search_path = pg_catalog, pg_temp as $$
  select min(s.cost_cents) from zil.blank_skus s join zil.blank_providers pr on pr.id = s.provider_id and pr.active
   where s.active and (s.stock is null or s.stock > 0) and (s.product_id = p.id or lower(s.style) = lower(coalesce(nullif(p.sanmar_style, ''), p.slug))) $$;

-- Whether a garment can stand for its kind: an ordinary adult one. The supplier's feed has no category or fit, so the import files
-- a beanie under hats, a backpack under bags and a youth tee under t-shirts; the name says what it is.
create function app.our_pick_fits(p zil.products) returns boolean
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select not p.our_pick and p.name !~* '\m(youth|toddlers?|infants?|kids?|child|children''?s?|baby|ladies''?|lady|wom[ae]n''?s?|girls?''?|boys?''?|juniors?|maternity|petite|tall)\M'
    and case p.product_type
      when 't-shirt' then p.name ~* '\m(tees?|t-?shirts?)\M' and p.name !~* '(tank|sleeveless|v-?neck|henley|raglan|crop|pocket|performance|polyester|moisture|dry|wicking|\mdri)'
      when 'long-sleeve' then p.name ~* '\m(tees?|t-?shirts?)\M' and p.name !~* '(hood|v-?neck|henley|raglan|performance|polyester|moisture|dry|wicking|\mdri)'
      when 'hoodie' then p.name ~* 'hood' and p.name !~* '(zip|jacket|vest|sleeveless|performance|\mt-?shirt|\mtee)'
      when 'crewneck' then p.name ~* '(sweatshirt|fleece)' and p.name !~* '(hood|zip|vest|performance)'
      when 'hat-snapback' then p.name ~* '(snapback|trucker)' and p.name !~* '(beanie|toque|visor|bucket)'
      when 'hat-dad' then p.name !~* '(beanie|toque|visor|bucket)'
      when 'hat-fitted' then p.name !~* '(beanie|toque|visor|bucket)'
      when 'tote-bag' then p.name ~* '\mtotes?\M'
      when 'polo' then p.name !~* '(long sleeve|pocket)'
      when 'jacket' then p.name ~* 'soft ?shell' and p.name !~* 'vest'
      else false end $$;

-- Whether everything one garment offers (colours with their sizes, print methods) the other one offers too: a cart keeps working.
create function app.covers(p_new zil.products, p_old zil.products) returns boolean
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select p_new.available_methods @> p_old.available_methods and not exists (
    select 1 from jsonb_array_elements(p_old.variants) o where not exists (
      select 1 from jsonb_array_elements(p_new.variants) n where n ->> 'color' = o ->> 'color' and n -> 'sizes' @> (o -> 'sizes'))) $$;

-- Our pick of each kind shows the garment whose blank costs us least: one with three colours or more first, then what the blank
-- costs, then its price. It stays on that garment, so a cart never loses its colour, until the garment is gone or has no blank, or
-- a cheaper one has every colour and size of it. The price is the kind's own (p_prices: what the price engine charges). A kind without a
-- garment switches its pick off. Answers how many changed. Run again, nothing happens.
create function app.our_picks_refresh(p_prices jsonb default '{}') returns integer
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare k record; b zil.products; c zil.products; n integer := 0; v integer; v_price numeric;
begin
  perform pg_advisory_xact_lock(hashtext('our_picks'));
  for k in select * from app.garment_kinds() loop
    select x.* into b from zil.products x
     where x.product_type = k.code and x.is_active and app.our_pick_fits(x) and jsonb_array_length(x.variants) > 0 and cardinality(x.available_methods) > 0
     order by jsonb_array_length(x.variants) >= 3 desc, app.product_blank_cents(x) nulls last, x.base_price, x.name, x.id limit 1;
    if b.id is not null then
      select x.* into c from zil.products o join zil.products x on x.id = o.our_pick_of
       where o.our_pick and o.product_type = k.code and o.is_active and x.is_active and app.our_pick_fits(x) and jsonb_array_length(x.variants) > 0 and cardinality(x.available_methods) > 0
         and (app.product_blank_cents(x) is not null or app.product_blank_cents(b) is null);
      if c.id is not null and not app.covers(b, c) then b := c; end if;
      v_price := coalesce((p_prices ->> k.code)::numeric, (select o.base_price from zil.products o where o.our_pick and o.product_type = k.code), b.base_price);
    end if;
    if b.id is null then
      update zil.products set is_active = false, updated_at = now() where our_pick and product_type = k.code and is_active;
    else
      insert into zil.products as o (slug, name, description, product_type, brand, available_methods, variants, base_price, our_pick, our_pick_of, is_active)
      values ('our-pick-' || k.code, k.label || ', our pick', 'You choose the colour and sizes, we pick the brand. Printed or stitched with your design.',
              k.code, 'We pick the brand', b.available_methods, b.variants, v_price, true, b.id, true)
      on conflict (product_type) where our_pick do update
        set name = excluded.name, description = excluded.description, brand = excluded.brand, available_methods = excluded.available_methods, variants = excluded.variants,
            base_price = excluded.base_price, our_pick_of = excluded.our_pick_of, is_active = true, updated_at = now()
        where (o.name, o.description, o.brand, o.available_methods, o.variants, o.base_price, o.our_pick_of, o.is_active)
              is distinct from (excluded.name, excluded.description, excluded.brand, excluded.available_methods, excluded.variants, excluded.base_price, excluded.our_pick_of, true);
    end if;
    get diagnostics v = row_count; n := n + v;
  end loop;
  return n;
end $$;

-- The blanks that fill a product: its own, and for our pick those of the garment it shows and every similar one of the kind.
create function app.product_blanks(p_product uuid) returns table (ids uuid[], styles text[], any_style boolean)
language sql stable set search_path = pg_catalog, pg_temp as $$
  select array_agg(x.id), array_agg(lower(coalesce(nullif(x.sanmar_style, ''), x.slug))), p.our_pick
    from zil.products p join zil.products x on x.id = p.id or (p.our_pick and (x.id = p.our_pick_of or x.product_type = p.product_type and app.our_pick_fits(x)))
   where p.id = p_product group by p.our_pick $$;

-- The cheapest provider with every size of a line, with its purchase order lines. Null when nobody has them. Our pick is filled
-- with one style for the whole line, the one this order already got for the same pick when it can be had,
-- and never for more than the customer paid for the garment. p_sizes: some pieces only (a reprint).
create or replace function app.blanks_pick_sizes(p_item uuid, p_sizes jsonb) returns jsonb
language plpgsql stable security definer set search_path = pg_catalog, pg_temp as $$
declare i zil.order_items; f record; v_before text[];
begin
  select * into i from zil.order_items where id = p_item;
  if p_sizes is not null then i.sizes := p_sizes; i.quantity := (select coalesce(sum(v::integer), 0) from jsonb_each_text(p_sizes) e(k, v)); end if;
  select * into f from app.product_blanks(i.product_id);
  if f.any_style then
    select array_agg(distinct lower(l ->> 'style')) into v_before
      from zil.fulfilment_jobs j join zil.order_items oi on oi.id = j.order_item_id and oi.product_id = i.product_id
      join zil.blank_purchase_orders po on po.job_id = j.id cross join lateral jsonb_array_elements(po.lines) l where j.order_id = i.order_id;
  end if;
  return (with need as (select size, qty from app.item_sizes(i)),
    offers as (
      select s.provider_id, k.one, n.size, n.qty, s.id as sku_id, s.provider_sku, s.style, s.color, s.cost_cents, coalesce(s.lead_days, pr.lead_days) as lead_days,
             row_number() over (partition by s.provider_id, k.one, n.size order by s.cost_cents, s.id) as rk
        from need n
        join zil.blank_skus s on s.active and upper(s.size) = n.size and lower(s.color) = lower(i.color)
             and (s.product_id = any (f.ids) or lower(s.style) = any (f.styles))
             and (s.stock is null or s.stock >= n.qty)
        join zil.blank_providers pr on pr.id = s.provider_id and pr.active
        cross join lateral (select case when f.any_style then lower(s.style) else '' end as one) k),
    full_cover as (
      select provider_id, one, sum(cost_cents * qty) as total, max(lead_days) as lead_days,
             jsonb_agg(jsonb_build_object('sku_id', sku_id, 'provider_sku', provider_sku, 'style', style, 'color', color, 'size', size, 'qty', qty, 'cost_cents', cost_cents) order by size) as lines
        from offers where rk = 1 group by provider_id, one having count(*) = (select count(*) from need)
          and (not f.any_style or coalesce(i.garment_unit_cents, 0) <= 0 or sum(cost_cents * qty) <= i.garment_unit_cents * sum(qty)))
    select jsonb_build_object('provider_id', provider_id, 'total_cents', total, 'lead_days', lead_days, 'lines', lines) from full_cover order by coalesce(one = any (v_before), false) desc, total, lead_days, provider_id, one limit 1);
end $$;
create or replace function app.blanks_pick(p_item uuid) returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$ select app.blanks_pick_sizes(p_item, null) $$;
create or replace function app.blanks_known(p_item uuid) returns boolean
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select exists (select 1 from zil.order_items i cross join lateral app.product_blanks(i.product_id) f
                   join zil.blank_skus s on s.active and lower(s.color) = lower(i.color) and (s.product_id = any (f.ids) or lower(s.style) = any (f.styles))
                   join zil.blank_providers pr on pr.id = s.provider_id and pr.active
                  where i.id = p_item) $$;

-- Our picks come first in the catalogue and are what the home page opens with.
select pg_temp.patch_fn('app.products_list(jsonb)'::regprocedure, $o$order by x.name), '[]'::jsonb)$o$, $n$order by x.our_pick desc, x.name), '[]'::jsonb)$n$);
select pg_temp.patch_fn('app.products_list(jsonb)'::regprocedure, $o$order by x.name limit v_limit$o$, $n$order by x.our_pick desc, x.name limit v_limit$n$);
select pg_temp.patch_fn('app.home_products()'::regprocedure, $o$order by x.product_type, (x.price_source$o$, $n$order by x.product_type, x.our_pick desc, (x.price_source$n$);
select pg_temp.patch_fn('app.product_json(zil.products)'::regprocedure, $o$'is_active', p.is_active,$o$, $n$'is_active', p.is_active, 'our_pick', p.our_pick,$n$);
-- A social post names a garment, never our pick.
select pg_temp.patch_fn('app.social_compose(integer,text,date)'::regprocedure, 'from zil.products where is_active order by', 'from zil.products where is_active and not our_pick order by');

-- A picture of our pick keeps its address when the garment behind it changes: saved carts and shared pages still show it.
select pg_temp.patch_fn('app.product_photo(text, text)'::regprocedure, 'where x.slug = p_slug and', $n$where (x.slug = p_slug or p_slug = 'our-pick-' || x.product_type) and$n$);

-- What the watch asks: each kind, and whether it has something to sell.
create function app.kinds() returns jsonb
language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_agg(jsonb_build_object('code', k.code, 'label', k.label, 'open', p.id is not null, 'from_cents', round(p.base_price * 100)::bigint, 'per', 'each', 'line', 'We pick the brand', 'href', '/product/our-pick-' || k.code) order by k.sort)
    from app.garment_kinds() k left join zil.products p on p.product_type = k.code and p.our_pick and p.is_active $$;

-- the kit's part (sql/by-category.sql.tmpl)
-- One To do for each kind with nothing to sell. It closes by itself when there is something again, and the next time is a new one, at
-- most once a day. One that a person closed stays closed for 30 days, so nobody is asked twice about a kind we leave empty on purpose. Answers how many it opened and closed.
create function app.kind_watch(p_now timestamptz default now()) returns jsonb
language plpgsql security definer set search_path = app, pg_temp as $$
declare v_empty jsonb; x jsonb; v_opened integer := 0; v_closed integer;
begin
  perform pg_advisory_xact_lock(hashtext('kind_watch'));
  select coalesce(jsonb_agg(k), '[]') into v_empty from jsonb_array_elements(app.kinds()) k where not (k ->> 'open')::boolean;
  update app.todo t set done_at = p_now, source = t.source || ':back' where t.done_at is null and t.source like 'kind_empty:%'
     and not exists (select 1 from jsonb_array_elements(v_empty) k where t.source = 'kind_empty:' || (k ->> 'code'));
  get diagnostics v_closed = row_count;
  for x in select k from jsonb_array_elements(v_empty) k loop
    continue when exists (select 1 from app.todo t where t.source = 'kind_empty:' || (x ->> 'code') and (t.done_at is null or t.created_at > p_now - interval '30 days')
      or t.source = 'kind_empty:' || (x ->> 'code') || ':back' and t.done_at > p_now - interval '1 day');
    insert into app.todo (title, priority, source)
      values (left('Nothing to sell under "' || (x ->> 'label') || '". The site says so until something is added.', 200), 2, 'kind_empty:' || (x ->> 'code'));
    v_opened := v_opened + 1;
  end loop;
  return jsonb_build_object('opened', v_opened, 'closed', v_closed);
end $$;
insert into app.todo_rule (src, role) values ('kind_empty', 'production');

do $$
declare f text;
begin
  foreach f in array array['app.garment_kinds()', 'app.product_blank_cents(zil.products)', 'app.our_pick_fits(zil.products)', 'app.covers(zil.products, zil.products)', 'app.our_picks_refresh(jsonb)', 'app.product_blanks(uuid)', 'app.kinds()', 'app.kind_watch(timestamptz)'] loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

select app.our_picks_refresh();
update app.schema_marker set version = 207, applied_at = now();
