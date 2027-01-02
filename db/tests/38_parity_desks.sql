-- 0066: the Alerts desk and the Reports desk (REQ-068).
select test.suite('parity desks');
insert into app.staff (id, email, name, role, owner, active) values
  ('00000000-0000-4000-8000-0000000000f1', 'pd-sales@example.test', 'Sal Sales', 'sales', false, true),
  ('00000000-0000-4000-8000-0000000000f2', 'pd-other@example.test', 'Oli Other', 'support', false, true);
insert into app.alert (staff_id, code, tier, title, url) values
  ('00000000-0000-4000-8000-0000000000f1', 'x1', 'urgent', 'One', '/staff'),
  ('00000000-0000-4000-8000-0000000000f1', 'x2', 'normal', 'Two', '/staff'),
  ('00000000-0000-4000-8000-0000000000f2', 'x3', 'normal', 'Three', '/staff');
select test.eq('the desk counts my unread alerts only', (app.alerts_desk('00000000-0000-4000-8000-0000000000f1') ->> 'unread')::int, 2);
select test.eq('one is urgent', (app.alerts_desk('00000000-0000-4000-8000-0000000000f1') ->> 'urgent')::int, 1);
select test.eq('I never see another person''s alerts', jsonb_array_length(app.alerts_desk('00000000-0000-4000-8000-0000000000f1', '{"show":"all"}') -> 'rows'), 2);
select test.eq('read all marks mine', (app.alert_read_all('00000000-0000-4000-8000-0000000000f1') ->> 'count')::int, 2);
select test.eq('and leaves the other person''s', (select count(*)::int from app.alert where staff_id = '00000000-0000-4000-8000-0000000000f2' and read_at is null), 1);
select test.eq('unread view is empty after', jsonb_array_length(app.alerts_desk('00000000-0000-4000-8000-0000000000f1') -> 'rows'), 0);
select test.eq('all view keeps read ones', jsonb_array_length(app.alerts_desk('00000000-0000-4000-8000-0000000000f1', '{"show":"all"}') -> 'rows'), 2);
select test.eq('reports has its three parts', (select array_agg(k order by k) from jsonb_object_keys(app.reports_desk('00000000-0000-4000-8000-0000000000f1')) k), array['money', 'sources', 'statuses', 'weeks']);
select test.eq('a browser role cannot read the desks', has_function_privilege('anon', 'app.reports_desk(uuid)', 'execute') or has_function_privilege('authenticated', 'app.alerts_desk(uuid, jsonb)', 'execute'), false);
select test.eq('the door serves the alerts desk', (app.door('00000000-0000-4000-8000-0000000000f1', 'aal2', 'staff_read', 'alerts_desk', '{}') ->> 'unread')::int, 0);

-- reviews
do $$
declare
  pid uuid := (select id from zil.products where 'screen_print' = any (available_methods) order by name limit 1);
  o jsonb; tok text; oid uuid;
begin
  o := app.order_create(jsonb_build_object('name', 'Rae Reviewer', 'email', 'rae@example.test', 'phone', '647-555-0103', 'speed_tier', 'standard',
    'shipping_address', '{"line1":"2 Test Ave","city":"Toronto","province":"ON","postal_code":"m5v 2t6"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Black', 'sizes', '{"M":12,"L":12}'::jsonb, 'quantity', 24, 'print_method', 'screen_print', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 450, 'unit_cents', 1250, 'setup_cents', 10000, 'line_total_cents', 40000))));
  oid := (o ->> 'id')::uuid; tok := o ->> 'token';
  perform test.eq('an unpaid order cannot be reviewed', (app.order_review_by_token(tok) ->> 'can_review')::boolean, false);
  perform test.throws('and the review is refused', format($q$select app.order_review_submit(%L, 5, 'Great')$q$, tok), 'once it is delivered');
  update zil.orders set status = 'paid' where id = oid;
  update zil.orders set status = 'in_production' where id = oid;
  update zil.orders set status = 'shipped' where id = oid;
  update zil.orders set status = 'delivered' where id = oid;
  perform test.eq('a delivered order can be reviewed', (app.order_review_by_token(tok) ->> 'can_review')::boolean, true);
  perform test.throws('a bad rating is refused', format($q$select app.order_review_submit(%L, 9, 'x')$q$, tok), '1 to 5');
  perform test.throws('a short token is not an order', $q$select app.order_review_submit('abc', 5, 'x')$q$, 'not valid');
  perform app.order_review_submit(tok, 2, 'The ink cracked after a wash.');
  perform test.eq('the name is first name and initial', (select name from zil.order_reviews where order_id = oid), 'Rae R.');
  perform test.eq('a low rating alerts staff as urgent', (select count(*)::int from app.alert where code = 'review_new' and tier = 'urgent' and staff_id = '00000000-0000-4000-8000-0000000000f2'), 1);
  perform test.eq('a sales alert is for sales too', (select count(*)::int from app.alert where code = 'review_new' and staff_id = '00000000-0000-4000-8000-0000000000f1'), 1);
  perform test.throws('one review per order', format($q$select app.order_review_submit(%L, 5, 'again')$q$, tok), 'already reviewed');
  perform test.eq('not public until published', jsonb_array_length(app.reviews_published()), 0);
  -- the hub decides it too (0231): hide with a reason, or publish
  perform test.eq('a new review waits in the hub, with no customer name', (select a ->> 'kind' || ':' || (a ->> 'decide') || ':' || (a ->> 'requested_by') from jsonb_array_elements(app.internal_approvals()) a where a ->> 'id' = 'review:' || (select id from zil.order_reviews where order_id = oid)), 'review:hub:Customer');
  perform test.throws('hiding it needs a reason', format($q$select app.internal_approval_decide('00000000-0000-4000-8000-0000000000f1', 'review:%s', false, null)$q$, (select id from zil.order_reviews where order_id = oid)), 'why');
  perform app.internal_approval_decide('00000000-0000-4000-8000-0000000000f1', 'review:' || (select id from zil.order_reviews where order_id = oid), false, 'Names a person');
  perform test.eq('the hub hides it', (select status from zil.order_reviews where order_id = oid), 'hidden');
  perform test.throws('one decided already is not decided again from an old hub card', format($q$select app.internal_approval_decide('00000000-0000-4000-8000-0000000000f1', 'review:%s', true, null)$q$, (select id from zil.order_reviews where order_id = oid)), 'already decided');
  update zil.order_reviews set status = 'new' where order_id = oid;
  perform app.internal_approval_decide('00000000-0000-4000-8000-0000000000f1', 'review:' || (select id from zil.order_reviews where order_id = oid), true, null);
  perform test.eq('the hub publishes it', (select status from zil.order_reviews where order_id = oid), 'published');
  perform test.eq('a decided review left the queue', (select count(*)::int from jsonb_array_elements(app.internal_approvals()) a where a ->> 'kind' = 'review'), 0);
  perform app.review_set('00000000-0000-4000-8000-0000000000f1', jsonb_build_object('id', (select id from zil.order_reviews limit 1), 'status', 'published'));
  perform test.throws('a stranger cannot publish', format($q$select app.review_set(%L, jsonb_build_object('id', %L, 'status', 'published'))$q$, '00000000-0000-4000-8000-0000000000aa', (select id from zil.order_reviews limit 1)), 'Sales, Support and Admin');
  perform test.eq('published reviews are public', jsonb_array_length(app.reviews_published()), 1);
  perform test.eq('the desk shows the average', (app.reviews_desk() ->> 'average')::numeric, 2.00);
  perform test.throws('a bad status is refused', format($q$select app.review_set('00000000-0000-4000-8000-0000000000f1', jsonb_build_object('id', %L, 'status', 'gone'))$q$, (select id from zil.order_reviews limit 1)), 'publish or hide');
end $$;
select test.eq('a browser role cannot submit a review', has_function_privilege('anon', 'app.order_review_submit(text, integer, text)', 'execute'), false);
select test.eq('and has no table access', has_table_privilege('anon', 'zil.order_reviews', 'select'), false);

do $$
declare c uuid;
begin
  insert into zil.customers (email, name) values ('pd-cust@example.test', 'Pat Old') returning id into c;
  perform app.customer_profile_set(c, '{"name": "Pat New", "phone": "(416) 555-0100"}');
  perform test.eq('the profile keeps the new name', app.customer_profile(c) ->> 'name', 'Pat New');
  perform test.eq('and a +1 phone', app.customer_profile(c) ->> 'phone', '+14165550100');
  perform test.throws('a short phone is refused', format($q$select app.customer_profile_set(%L, '{"phone": "555"}')$q$, c), '10 digits');
  perform app.customer_profile_set(c, '{"name": "", "phone": ""}');
  perform test.eq('a blank phone clears it', app.customer_profile(c) ->> 'phone', null);
  perform test.eq('a stranger has no profile', app.customer_profile('00000000-0000-4000-8000-0000000000aa'), null);
end $$;
select test.eq('a browser role cannot read a profile', has_function_privilege('anon', 'app.customer_profile(uuid)', 'execute'), false);

-- ---------------------------------------------------------------- the profile fills in a checkout; the print methods read as names (0114)
do $$
declare c uuid; first jsonb := '{"line1": "1 Example St", "line2": null, "city": "Toronto", "province": "ON", "postal_code": "M5V 2T6", "country": "CA"}';
begin
  insert into zil.customers (email, name) values ('pd-addr@example.test', 'Ada Address') returning id into c;
  perform test.eq('no order, no address', app.customer_profile(c) -> 'address', 'null'::jsonb);
  insert into zil.orders (number, token, tenant_id, province, customer_id, customer_name, shipping_address, subtotal_cents, shipping_cents, tax_cents, total_cents, paid_cents, created_at)
    select 'Z-ADDR-' || n, repeat('address-' || n, 4), (select id from zil.tenants order by created_at limit 1), 'ON', c, 'Ada Address', first || jsonb_build_object('line1', n || ' Example St'), 1000, 0, 0, 1000, case when n < 3 then 1000 else 0 end, now() - (4 - n) * interval '1 day' from generate_series(1, 3) n;
  perform test.eq('the address is where the last paid order went, never an unpaid one somebody else could have placed', app.customer_profile(c) #>> '{address,line1}', '2 Example St');
end $$;
select test.eq('every method has a name', (select string_agg(app.method_name(m), ', ') from unnest(array['screen_print', 'embroidery', 'dtf', 'dtg']) m), 'screen printing, embroidery, DTF transfers, DTG');
select test.eq('a browser role cannot call it', has_function_privilege('anon', 'app.method_name(text)', 'execute'), false);
