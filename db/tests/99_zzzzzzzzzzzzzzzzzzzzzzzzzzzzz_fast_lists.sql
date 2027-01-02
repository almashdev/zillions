-- 0234 (failed-page-told): the lists answer as before, and the slow rule is asked only for rows that can match.
select test.suite('fast lists');
select test.mk_staff('Flo Lists', 'admin');
create function pg_temp.r(p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:Flo Lists'), 'aal2', 'staff_read', p_name, p) $$;
select test.eq('unpaid orders are the ones the rule calls unpaid', (select coalesce(jsonb_agg(x ->> 'id' order by x ->> 'id'), '[]') from jsonb_array_elements(pg_temp.r('orders', '{"status": "unpaid"}') -> 'rows') x),
  (select coalesce(jsonb_agg(id order by id), '[]') from (select o.id from zil.orders o where app.order_unpaid(o) order by o.created_at desc, o.id desc limit 100) q));
select test.ok('there are unpaid orders to compare', (select jsonb_array_length(pg_temp.r('orders', '{"status": "unpaid"}') -> 'rows') > 0));
select test.ok('late orders are late by the rule', (select count(*) = 0 from jsonb_array_elements(pg_temp.r('orders', '{"status": "late"}') -> 'rows') x join zil.orders o on o.id = (x ->> 'id')::uuid where not app.order_late(o)));
select test.ok('data checks list only customers with an order in work', (select count(*) = 0 from jsonb_array_elements(app.data_checks_view() -> 'customers') x where not exists (select 1 from zil.orders o where o.customer_id = (x ->> 'id')::uuid and o.status in ('paid', 'in_production'))));
select test.eq('words that only close a chat', (select string_agg(app.message_is_closing(w)::text, ' ' order by n) from unnest(array['Thanks!', 'ok thank you', 'Thanks, can you also send a quote?', 'Where is my order?', '']) with ordinality t(w, n)), (select string_agg(v, ' ') from unnest(array['true', 'true', 'false', 'false', 'false']) v));
select test.ok('the new indexes stand', (select count(*) = 5 from pg_indexes where indexname in ('todo_source', 'orders_paid_at', 'orders_invoiced', 'notification_outbox_failed', 'alert_staff_all')));
select test.ok('thanks after many signs closes, wherever the first 200 end', (select bool_and(app.message_is_closing(repeat('>', n) || ' Thanks!') and not app.message_is_closing(repeat('>', n) || ' Than we wait')) from generate_series(150, 300) n) and not app.message_is_closing(repeat('.', 300)));
