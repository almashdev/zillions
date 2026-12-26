select test.suite('99 files nobody uses');
\set a designs/2026/01/00000000-0000-4000-8000-00000000000a.png
\set b designs/2026/01/00000000-0000-4000-8000-00000000000b.png
\set c renders/2026/01/00000000-0000-4000-8000-00000000000c.png
\set d designs/2026/01/00000000-0000-4000-8000-00000000000d.pdf
\set e renders/2026/01/00000000-0000-4000-8000-00000000000e.png
select app.file_kept(:'a', false, now() - interval '9 days');
select app.file_kept(:'b', true, now() - interval '9 days');
select app.file_kept(:'c', false, now() - interval '9 days');
select app.file_kept(:'d', false, null);
select app.file_kept(:'e', false, now() - interval '9 days');
-- c is on an order line inside its choices, e only on a note of an order's history: both count as use
create temp table line as select id, specs from zil.order_items order by id limit 1;
select test.ok('there is an order line to try with', exists (select 1 from line));
update zil.order_items i set specs = coalesce(i.specs, '{}') || jsonb_build_object('sides', jsonb_build_array(jsonb_build_object('location', 'front', 'files', '[]'::jsonb, 'render', :'c'))) from line where i.id = line.id;
create table zil.a_new_feature (note text);
alter table zil.a_new_feature owner to zil_owner;
insert into zil.a_new_feature values ('see /files/' || :'e');
select test.eq('only the file nobody uses is named after 8 days: not one in a cart, on an order line, in a table made later, or new', app.files_unused(), array[:'a']);
select test.eq('it is let go once', app.file_drop(:'a'), true);
select test.eq('and not twice', app.file_drop(:'a'), false);
select test.eq('a file in a cart is not let go', app.file_drop(:'b'), false);
select test.eq('a used file is not let go', app.file_drop(:'c'), false);
select test.eq('a cart hears which of its files are gone', app.files_in_cart(array[:'a', :'b']), array[:'a']);
update app.stored_file set keep_until = now() - interval '1 day' where key = :'b';
select app.files_in_cart(array[:'b']);
select test.eq('a cart that is opened keeps its files', app.files_unused(), '{}'::text[]);
update app.stored_file set keep_until = now() - interval '1 day' where key = :'b';
select test.eq('a cart nobody opened for 60 days lets them go', app.files_unused(), array[:'b']);
select app.file_kept(:'a', true, now() - interval '70 days');
select test.eq('a file whose deletion failed is tried again', :'a' = any (app.files_unused()), true);
select test.throws('only artwork and previews are on the list', $$select app.file_kept('proofs/2026/01/00000000-0000-4000-8000-00000000000a.png', false, null)$$);
select test.eq('the site cannot read the list itself', has_table_privilege('service_role', 'app.stored_file', 'select'), false);
drop table zil.a_new_feature;
update zil.order_items i set specs = line.specs from line where i.id = line.id;
drop table line;
delete from app.stored_file where true;
