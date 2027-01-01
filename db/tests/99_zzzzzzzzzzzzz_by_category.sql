-- 0207: buy by category (REQ-052). One our pick per kind, it follows the cheapest garment, its blanks come from the whole kind.
select test.suite('buy by category');
select app.our_picks_refresh();
select test.eq('one pick for each kind we sell', (select count(*) = count(distinct product_type) and count(*) = (select count(distinct x.product_type) from zil.products x join app.garment_kinds() k on k.code = x.product_type where x.is_active and app.our_pick_fits(x) and jsonb_array_length(x.variants) > 0)
  from zil.products where our_pick and is_active), true);
select test.eq('run again, nothing changes', app.our_picks_refresh(), 0);
select test.ok('it comes first in its kind, in the catalogue and on the home page', app.products_list('{"type": "hoodie"}') #>> '{rows,0,slug}' = 'our-pick-hoodie'
  and exists (select 1 from jsonb_array_elements(app.home_products()) x where x ->> 'slug' = 'our-pick-hoodie') and (app.product_get('our-pick-hoodie') #>> '{product,our_pick}')::boolean);

-- only an ordinary adult garment stands for its kind: the import files these under the same kinds
create function pg_temp.fits(p_type text, p_name text) returns boolean language sql as $$ select app.our_pick_fits(x) from jsonb_populate_record(null::zil.products, jsonb_build_object('our_pick', false, 'product_type', p_type, 'name', p_name)) x $$;
select test.eq('a youth tee, a ladies tee, a beanie, a bucket hat, a backpack, a zip jacket and a vest never do', (select count(*) filter (where pg_temp.fits(t, n)) from (values ('t-shirt', 'Port & Company Youth Core Cotton Tee'), ('t-shirt', 'District Women''s Perfect Tee'),
  ('t-shirt', 'Gildan Heavy Cotton Tank'), ('hat-snapback', 'Port Authority Knit Beanie'), ('hat-snapback', 'Twill Cap'), ('hat-dad', 'Port Authority Bucket Hat'), ('tote-bag', 'Port Authority Backpack'), ('hoodie', 'Fleece Pullover'), ('hoodie', 'Full-Zip Hooded Sweatshirt'), ('crewneck', 'Crewneck Tee'), ('jacket', 'Soft Shell Vest')) v(t, n)), 0::bigint);
select test.eq('the ordinary ones do', (select count(*) filter (where pg_temp.fits(t, n)) from (values ('t-shirt', 'Port & Company Core Cotton T-Shirt'), ('t-shirt', 'District Very Important Tee'), ('hoodie', 'Essential Fleece Pullover Hooded Sweatshirt'), ('crewneck', 'Essential Fleece Crewneck Sweatshirt'),
  ('hat-snapback', 'Snapback Trucker Cap'), ('hat-dad', 'Garment Washed Cap'), ('tote-bag', 'Large Tote Bag'), ('long-sleeve', 'Essential Long Sleeve T-Shirt'), ('jacket', 'Core Soft Shell Jacket')) v(t, n)), 9::bigint);
select app.our_picks_refresh('{"hoodie": 22}');
select test.ok('the price is the one the kind is sold at, and it stays when nobody sends one', app.our_picks_refresh() = 0 and (select base_price = 22 from zil.products where slug = 'our-pick-hoodie'));

-- two fitted hats of one provider: the dear one has every size, the cheap one runs out of one
insert into zil.blank_providers (id, code, name, order_email, active) values ('00000000-0000-4000-8000-00000000bc01', 'bycat', 'By category blanks', 'orders@example.test', true);
update zil.products set is_active = false where product_type = 'hat-fitted' and not our_pick;
insert into zil.products (id, slug, sanmar_style, name, product_type, brand, variants, base_price) values
  ('00000000-0000-4000-8000-00000000bc11', 'bc-dear', 'BCDEAR', 'Dear hat', 'hat-fitted', 'X', '[{"color":"Black","color_hex":"#000000","sizes":["S/M","L/XL"],"images":[]},{"color":"Navy","color_hex":"#000040","sizes":["S/M"],"images":[]},{"color":"White","color_hex":"#FFFFFF","sizes":["S/M"],"images":[]}]', 9),
  ('00000000-0000-4000-8000-00000000bc12', 'bc-cheap', 'BCCHEAP', 'Cheap hat', 'hat-fitted', 'X', '[{"color":"Black","color_hex":"#000000","sizes":["S/M","L/XL"],"images":[]},{"color":"Navy","color_hex":"#000041","sizes":["S/M"],"images":[]},{"color":"Red","color_hex":"#FF0000","sizes":["S/M"],"images":[]}]', 12);
insert into zil.blank_skus (provider_id, style, color, size, cost_cents, stock) values
  ('00000000-0000-4000-8000-00000000bc01', 'BCDEAR', 'Black', 'S/M', 900, 50), ('00000000-0000-4000-8000-00000000bc01', 'BCDEAR', 'Black', 'L/XL', 900, 50),
  ('00000000-0000-4000-8000-00000000bc01', 'BCCHEAP', 'Black', 'S/M', 300, 50), ('00000000-0000-4000-8000-00000000bc01', 'BCCHEAP', 'Black', 'L/XL', 300, 50);
select app.our_picks_refresh();
select test.eq('the pick is the one that costs us least, not the one with the lowest old price', (select variants #>> '{2,color}' from zil.products where slug = 'our-pick-hat-fitted'), 'Red');

-- a cheaper one without Red: an open cart would lose its colour, so the pick stays. With every colour it takes over
insert into zil.products (id, slug, sanmar_style, name, product_type, brand, variants, base_price) values
  ('00000000-0000-4000-8000-00000000bc13', 'bc-new', 'BCNEW', 'New hat', 'hat-fitted', 'X', '[{"color":"Black","color_hex":"#000000","sizes":["S/M","L/XL"],"images":[]},{"color":"Navy","color_hex":"#000041","sizes":["S/M"],"images":[]},{"color":"Green","color_hex":"#00FF00","sizes":["S/M"],"images":[]}]', 5);
insert into zil.blank_skus (provider_id, style, color, size, cost_cents, stock) values ('00000000-0000-4000-8000-00000000bc01', 'BCNEW', 'Green', 'S/M', 100, 50);
select test.eq('a cheaper garment without one of the colours changes nothing', app.our_picks_refresh(), 0);
update zil.products set variants = variants || '[{"color":"Red","color_hex":"#FF0000","sizes":["S/M","L/XL"],"images":["https://cdn.example.test/new-red.jpg"]}]' where slug = 'bc-new';
select app.our_picks_refresh();
select test.eq('with every colour and size it takes over', (select our_pick_of from zil.products where slug = 'our-pick-hat-fitted'), '00000000-0000-4000-8000-00000000bc13'::uuid);
update zil.products set is_active = false where slug = 'bc-new'; select app.our_picks_refresh();

create temp table bc_line as select gen_random_uuid() as own, gen_random_uuid() as pick, null::uuid as ord;
update bc_line set ord = (select id from zil.orders order by created_at limit 1);
insert into zil.order_items (id, order_id, product_id, product_name, color, sizes, quantity, print_method, locations, specs, garment_unit_cents, decoration_unit_cents, setup_cents, unit_cents, line_total_cents)
  select l.id, b.ord, p.id, p.name, 'Black', '{"S/M": 10, "L/XL": 10}', 20, 'embroidery', '{front}', '{}', 1000, 0, 0, 1000, 20000
    from bc_line b cross join lateral (values (b.own, 'bc-dear'), (b.pick, 'our-pick-hat-fitted')) l(id, slug) join zil.products p on p.slug = l.slug;
select test.eq('our pick takes the cheapest style with every size', (select string_agg(distinct x ->> 'style', ',') || ' ' || (app.blanks_pick(pick) ->> 'total_cents') from bc_line, jsonb_array_elements(app.blanks_pick(pick) -> 'lines') x group by pick), 'BCCHEAP 6000');
select test.eq('a garment the customer chose stays that garment', (select string_agg(distinct x ->> 'style', ',') from bc_line, jsonb_array_elements(app.blanks_pick(own) -> 'lines') x), 'BCDEAR');
update zil.blank_skus set stock = 2 where style = 'BCCHEAP' and size = 'L/XL';
select test.eq('one size short: the whole line moves to the next style, never two styles', (select string_agg(distinct x ->> 'style', ',') || ' ' || count(*) from bc_line, jsonb_array_elements(app.blanks_pick(pick) -> 'lines') x), 'BCDEAR 2');
select test.eq('a reprint of some pieces asks the same way', (select app.blanks_pick_sizes(pick, '{"S/M": 1}') ->> 'total_cents' from bc_line), '300');
update zil.order_items set garment_unit_cents = 800 where id = (select pick from bc_line);
select test.ok('never a garment that costs more than the customer paid for one: staff source it', (select app.blanks_pick(pick) is null and app.blanks_known(pick) from bc_line));
update zil.order_items set garment_unit_cents = 1000 where id = (select pick from bc_line);
-- this order already got the dear style: a reprint matches it, although the cheap one is in stock
insert into zil.fulfilment_jobs (id, number, order_id, order_item_id, status, quantity) select '00000000-0000-4000-8000-00000000bcf1', 'J-BYCAT', ord, pick, 'routed', 20 from bc_line;
insert into zil.blank_purchase_orders (number, job_id, provider_id, ship_to, lines, total_cents) values ('PO-BYCAT', '00000000-0000-4000-8000-00000000bcf1', '00000000-0000-4000-8000-00000000bc01', '{}', '[{"style":"BCDEAR"}]', 0);
select test.eq('a reprint is the same garment as the first pieces', (select app.blanks_pick_sizes(pick, '{"S/M": 1}') #>> '{lines,0,style}' from bc_line), 'BCDEAR');
delete from zil.blank_purchase_orders where number = 'PO-BYCAT'; delete from zil.fulfilment_jobs where number = 'J-BYCAT';
update zil.products set is_active = false where slug in ('bc-dear', 'bc-cheap');
select test.ok('an order of a style we stopped showing is still filled', (select app.blanks_pick(pick) is not null and app.blanks_known(pick) from bc_line));

-- nothing left of the kind: the site stops offering it and staff hear once
select app.our_picks_refresh(); select app.kind_watch();
select test.ok('no garment, no pick', app.product_get('our-pick-hat-fitted') is null and not (select (k ->> 'open')::boolean from jsonb_array_elements(app.kinds()) k where k ->> 'code' = 'hat-fitted'));
select test.eq('one To do, for Production', (select count(*) || ' ' || min(role) from app.todo where source = 'kind_empty:hat-fitted' and done_at is null), '1 production');
update zil.products set is_active = true where slug = 'bc-cheap';
select app.our_picks_refresh(); select app.kind_watch();
select test.ok('a garment again: it is back and the To do closes', app.product_get('our-pick-hat-fitted') is not null and not exists (select 1 from app.todo where source = 'kind_empty:hat-fitted' and done_at is null));
update zil.products set is_active = false where slug = 'bc-cheap';
select app.our_picks_refresh(); select app.kind_watch();
update app.todo set done_at = now() - interval '2 days' where source = 'kind_empty:hat-fitted:back'; select app.kind_watch();
select test.eq('empty again the same month: staff hear again', (select count(*) from app.todo where source = 'kind_empty:hat-fitted' and done_at is null), 1::bigint);
update app.todo set done_at = now() where source = 'kind_empty:hat-fitted'; select app.kind_watch();
select test.eq('closed by a person: quiet for 30 days', (select count(*) from app.todo where source = 'kind_empty:hat-fitted' and done_at is null), 0::bigint);
select test.ok('visitors and customers cannot call it', not has_function_privilege('anon', 'app.our_picks_refresh(jsonb)', 'execute') and not has_function_privilege('authenticated', 'app.kind_watch(timestamptz)', 'execute'));
delete from zil.order_items where id in (select own from bc_line union select pick from bc_line);
