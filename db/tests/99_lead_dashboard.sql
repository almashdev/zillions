-- The leads dashboard (REQ-112): every lead, request and win of the range counted once, with its money; Sales see their own leads and the
-- open pool, as in the leads list; a role that does not work leads or money is refused.
select test.suite('lead dashboard');
select test.mk_staff('ld_a', 'sales');
select test.mk_staff('ld_b', 'sales');
select test.mk_staff('ld_adm', 'admin');
select test.mk_staff('ld_pro', 'production');
create temp table ld_before as select app.door(test.id('staff:ld_a'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}') as sales, app.door(test.id('staff:ld_adm'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}') as adm;
insert into app.lead (kind, name, email, owner_id) values ('quote', 'Dana Dash', 'ld-dana@example.test', test.id('staff:ld_a')), ('contact', 'Hal Held', 'ld-hal@example.test', test.id('staff:ld_b'));
insert into zil.customers (id, email, name) values (test.id('ld:cust'), 'ld-dana@example.test', 'Dana Dash');
insert into zil.orders (number, token, tenant_id, customer_id, customer_name, shipping_address, province, subtotal_cents, shipping_cents, tax_cents, total_cents, discount_cents, status, paid_at)
  select 'ZLD-01', repeat('e', 32), (select id from zil.tenants where is_zillions), test.id('ld:cust'), 'Dana Dash', '{"postal_code":"V6B 1A1","province":"ON"}', 'ON', 6000, 0, 0, 5300, 700, 'paid', now();
create temp table ld_after as select app.door(test.id('staff:ld_a'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}') as sales, app.door(test.id('staff:ld_adm'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}') as adm;
create function pg_temp.up(p_who text, p_key text) returns bigint language sql as $$
  select case p_who when 'sales' then (a.sales #>> array['totals', p_key])::bigint - (b.sales #>> array['totals', p_key])::bigint else (a.adm #>> array['totals', p_key])::bigint - (b.adm #>> array['totals', p_key])::bigint end from ld_after a, ld_before b $$;
select test.eq('Sales count their own lead, not the one a colleague holds', pg_temp.up('sales', 'captured'), 1::bigint);
select test.eq('an Admin counts both leads', pg_temp.up('adm', 'captured'), 2::bigint);
select test.eq('the order counts as one request', pg_temp.up('adm', 'requested'), 1::bigint);
select test.eq('and as one paid order', pg_temp.up('adm', 'booked'), 1::bigint);
select test.eq('with its money', pg_temp.up('adm', 'revenue_cents'), 5300::bigint);
select test.eq('and what was taken off or added', pg_temp.up('adm', 'discount_cents'), 700::bigint);
select test.ok('the source is named in words', exists (select 1 from ld_after, jsonb_array_elements(adm -> 'sources') x where x ->> 'label' = 'Quote requests'));
select test.eq('30 days has a bar a day', jsonb_array_length(app.door(test.id('staff:ld_adm'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"30"}') -> 'series'), 30);
select test.ok('all time adds up to at least today', (app.door(test.id('staff:ld_adm'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"all"}') #>> '{totals,captured}')::bigint >= (select (adm #>> '{totals,captured}')::bigint from ld_after));
select test.throws('Production cannot open it', $$select app.door(test.id('staff:ld_pro'), 'aal2', 'staff_read', 'lead_dashboard', '{"range":"today"}')$$, 'This is for');
select test.eq('the server role cannot read it around the door', has_function_privilege('service_role', 'app.lead_dashboard(jsonb)', 'execute'), false);
-- mark read takes every alert of a card at once
insert into app.alert (id, staff_id, code, tier, title, url) select test.id('ld:al' || i), test.id('staff:ld_a'), 'test', 'normal', 'Alert ' || i, '/staff/leads' from generate_series(1, 3) i;
select app.door(test.id('staff:ld_a'), 'aal2', 'staff_do', 'alert_read', jsonb_build_object('ids', test.id('ld:al1') || ',' || test.id('ld:al2')));
select test.eq('two of the three are read', (select count(*) from app.alert where staff_id = test.id('staff:ld_a') and id in (test.id('ld:al1'), test.id('ld:al2'), test.id('ld:al3')) and read_at is not null), 2::bigint);
