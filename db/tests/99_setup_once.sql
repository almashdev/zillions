select test.suite('99 setup once');
-- a stitch file is paid for once: a paid order that holds the same artwork, place, size and stitch count counts, and nothing else does (REQ-052)
do $$
declare
  pid uuid := (select id from zil.products where 'embroidery' = any (available_methods) order by name limit 1);
  a text := 'designs/2026/12/00000000-0000-4000-8000-0000000000a1.png'; b text := 'designs/2026/12/00000000-0000-4000-8000-0000000000b1.png';
  c text := 'designs/2026/12/00000000-0000-4000-8000-0000000000c1.png'; r text := 'renders/2026/12/00000000-0000-4000-8000-0000000000d1.png';
  o jsonb; oid uuid;
  chest jsonb := jsonb_build_object('place', 'left_chest', 'files', jsonb_build_array(a, b), 'print_size', 'medium', 'count', 8000);
  words jsonb := jsonb_build_object('place', 'back', 'files', jsonb_build_array(r), 'print_size', 'medium', 'count', 8000);
begin
  o := app.order_create(jsonb_build_object('name', 'Stitch Test', 'email', 'stitch@example.test', 'speed_tier', 'standard',
    'shipping_address', '{"line1":"2 Test Ave","city":"Toronto","province":"ON","postal_code":"M5V 2T6"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', pid, 'color', (select v ->> 'color' from zil.products x, jsonb_array_elements(to_jsonb(x) -> 'variants') v where x.id = pid limit 1), 'sizes', '{"M":10}'::jsonb, 'quantity', 10, 'print_method', 'embroidery', 'locations', '["left_chest","back"]'::jsonb,
      'specs', jsonb_build_object('print_size', 'medium', 'stitch_count', 8000, 'sides', jsonb_build_array(jsonb_build_object('location', 'left_chest', 'files', jsonb_build_array(b, a), 'render', null), jsonb_build_object('location', 'back', 'files', '[]'::jsonb, 'render', r))),
      'design_key', b, 'garment_unit_cents', 800, 'decoration_unit_cents', 450, 'unit_cents', 1250, 'setup_cents', 36000, 'line_total_cents', 48500))));
  oid := (o ->> 'id')::uuid;
  perform test.eq('an order nobody paid made no stitch file', app.stitched_before(jsonb_build_array(chest)), '[]'::jsonb);
  update zil.orders set status = 'paid', paid_at = now(), paid_cents = total_cents where id = oid;
  perform test.eq('the same design is found, files in any order, and a design of text by its picture', app.stitched_before(jsonb_build_array(chest, words)), '[0, 1]'::jsonb);
  perform test.eq('another size, stitch count, place or artwork is not', app.stitched_before(jsonb_build_array(jsonb_set(chest, '{print_size}', '"large"'), jsonb_set(chest, '{count}', '9000'),
    jsonb_set(chest, '{place}', '"back"'), jsonb_set(chest, '{files}', jsonb_build_array(a)), jsonb_set(chest, '{files}', jsonb_build_array(a, b, c)), jsonb_set(words, '{place}', '"left_chest"'))), '[]'::jsonb);
  update zil.order_items set design_key = c, specs = specs || '{"new_artwork": true}' where order_id = oid;
  perform test.eq('after new artwork the new file is the design, not the old one', app.stitched_before(jsonb_build_array(chest, jsonb_set(chest, '{files}', jsonb_build_array(c)))), '[1]'::jsonb);
  -- new artwork cannot ride on a setup that was not charged
  update zil.order_items set specs = specs || '{"setup_done": ["back"]}' where order_id = oid;
  perform test.throws('the design of an order with a free setup is not swapped', format('select app.order_artwork_add(%L, %L, %L, %L)', o ->> 'token', (select id from zil.order_items where order_id = oid), a, 'new.png'), 'same design as before');
  insert into zil.order_items select (jsonb_populate_record(i, jsonb_build_object('id', gen_random_uuid(), 'design_key', c, 'specs', '{}'::jsonb))).* from zil.order_items i where order_id = oid;
  perform test.throws('nor is the line that paid for it', format('select app.order_artwork_add(%L, %L, %L, %L)', o ->> 'token', (select id from zil.order_items where order_id = oid and not specs ? 'setup_done'), a, 'new.png'), 'same design as before');
  update zil.order_items set design_key = replace(b, 'b1', 'e1') where order_id = oid and not specs ? 'setup_done';
  perform test.ok('another design on that order can be swapped', app.order_artwork_add(o ->> 'token', (select id from zil.order_items where order_id = oid and not specs ? 'setup_done'), a, 'new.png') ->> 'ok' = 'true');
  update zil.orders set status = 'cancelled' where id = oid;
  perform test.eq('a cancelled order does not count', app.stitched_before(jsonb_build_array(jsonb_set(chest, '{files}', jsonb_build_array(c)))), '[]'::jsonb);
  perform test.eq('nonsense finds nothing', app.stitched_before('"x"'), '[]'::jsonb);
  perform app.file_kept(a, false, now() - interval '7 days'), app.file_sha(a, repeat('a', 64));
  perform test.eq('the same bytes keep the first key', app.file_same(repeat('a', 64), 'designs', true), a);
  perform test.ok('and the file stays as long as a new one', (select keep_until > now() + interval '59 days' from app.stored_file where key = a));
  perform test.ok('a preview is not taken for artwork, other bytes are another file', app.file_same(repeat('a', 64), 'renders', true) is null and app.file_same(repeat('b', 64), 'designs', true) is null);
  update app.stored_file set gone_at = now() where key = a;
  perform test.ok('a file that was let go is stored again', app.file_same(repeat('a', 64), 'designs', true) is null);
  delete from app.stored_file where key = a;
  delete from zil.order_items where order_id = oid; delete from zil.order_events where order_id = oid; delete from zil.orders where id = oid;
end $$;
