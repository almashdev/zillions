-- 0163 (platform REQ-112): each person's sort of a list, and the late and unpaid orders on Today, equal to the lists they open.
select test.suite('list sorts');
select test.mk_staff('ls_' || r, r) from unnest(array['admin', 'sales', 'support', 'production', 'finance']) r;
create function pg_temp.d(p_who text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('staff:ls_' || p_who), 'aal2', 'staff_read', p_name, p) $$;
create function pg_temp.q(p_who text, p_k text) returns text language sql as $$ select x ->> 'n' from jsonb_array_elements(pg_temp.d(p_who, 'dashboard') -> 'queues') x where x ->> 'k' = p_k $$;
create function pg_temp.listed(p_status text) returns text language sql as $$ select nullif(jsonb_array_length(pg_temp.d('admin', 'orders', jsonb_build_object('status', p_status, 'limit', 200)) -> 'rows'), 0)::text $$;
create function pg_temp.has(p_status text) returns text language sql as $$ select string_agg(x ->> 'number', ' ' order by x ->> 'number') from jsonb_array_elements(pg_temp.d('finance', 'orders', jsonb_build_object('status', p_status, 'limit', 200)) -> 'rows') x where x ->> 'number' like 'ZLS-%' $$;

select app.list_sort_save(test.id('staff:ls_sales')::text, 'customers', 'az'), app.list_sort_save(test.id('staff:ls_sales')::text, 'customers', 'oldest');
select test.eq('one sort for each list, the last one', app.list_sorts(test.id('staff:ls_sales')::text), '{"customers": "oldest"}'::jsonb);
select test.eq('and it is only this person''s', app.list_sorts(test.id('staff:ls_admin')::text), '{}'::jsonb);
select test.throws('a sort that does not exist is refused', $$select app.list_sort_save('x', 'customers', 'price')$$, 'check constraint');
select test.eq('no browser role may call them', (select count(*) from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('list_sorts', 'list_sort_save', 'order_late', 'order_unpaid')
  and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))), 0::bigint);

insert into zil.customers (id, email, name) values (test.id('ls:c'), 'ls-cust@example.test', 'Lena List');
insert into zil.orders (id, number, token, tenant_id, customer_id, customer_name, shipping_address, province, subtotal_cents, shipping_cents, tax_cents, total_cents, status, paid_cents, paid_at, expected_to)
  select test.id('ls:' || n), 'ZLS-' || n, md5('ls' || n), (select id from zil.tenants where is_zillions), test.id('ls:c'), 'Lena List', '{"postal_code":"K1A 0B1","province":"ON"}', 'ON', 5000, 0, 0, 5000, s, p, case when s <> 'new' then now() end, d
  from (values ('1late', 'paid', 5000, current_date - 3), ('2ontime', 'in_production', 5000, current_date + 5), ('3shipped', 'shipped', 5000, current_date - 3), ('4part', 'new', 2000, null), ('5left', 'new', 0, null),
    ('6etransfer', 'new', 0, current_date - 3), ('7owes', 'delivered', 4000, null), ('8cancelled', 'cancelled', 0, null)) v(n, s, p, d);
insert into zil.order_events (order_id, kind) values (test.id('ls:6etransfer'), 'etransfer_told');
select test.eq('late: paid, not shipped, past its day', pg_temp.has('late'), 'ZLS-1late');
select test.eq('unpaid: part paid, e-Transfer or owing; a card checkout somebody left is not', pg_temp.has('unpaid'), 'ZLS-4part ZLS-6etransfer ZLS-7owes');
select test.eq('an empty status still leaves out what is not paid', pg_temp.has(''), 'ZLS-1late ZLS-2ontime ZLS-3shipped ZLS-7owes ZLS-8cancelled');
select test.eq('late on Today: ' || r, pg_temp.q(r, 'Late orders'), case when r <> 'finance' then pg_temp.listed('late') end) from unnest(array['admin', 'sales', 'support', 'production', 'finance']) r;
select test.eq('unpaid on Today: ' || r, pg_temp.q(r, 'Unpaid orders'), case when r <> 'production' then pg_temp.listed('unpaid') end) from unnest(array['admin', 'sales', 'support', 'production', 'finance']) r;
select test.eq('the board says late for the same orders', (select string_agg(x ->> 'number', ' ') from jsonb_array_elements(pg_temp.d('production', 'orders_board') -> 'rows') x where (x ->> 'late')::boolean and x ->> 'number' like 'ZLS-%'), 'ZLS-1late');
