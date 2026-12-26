-- 0191 a To do goes to somebody who can finish it (REQ-037, REQ-051)
select test.suite('99 to do ends');
do $$
declare adm uuid := test.mk_staff('Ada Ends', 'admin'); sup uuid := test.mk_staff('Sue Ends', 'support'); prod uuid := test.mk_staff('Pat Ends', 'production'); sal uuid := test.mk_staff('Sal Ends', 'sales');
  pid uuid := (select id from zil.products where sanmar_style = 'DT6000'); cid uuid; oid uuid; other uuid; tok text; lid uuid; tid uuid; v jsonb; r uuid; po uuid;
begin
  -- an account a customer asked to delete
  oid := (app.order_create(jsonb_build_object('name', 'Ed Ends', 'email', 'ed-ends@example.test', 'speed_tier', 'standard', 'shipping_address', '{"line1":"5 Test Ave","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Black', 'sizes', '{"M":12}'::jsonb, 'quantity', 12, 'print_method', 'dtg', 'locations', '["front"]'::jsonb, 'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 18000)))) ->> 'id')::uuid;
  select customer_id, token into cid, tok from zil.orders where id = oid;
  insert into zil.customers (email, name) values ('eve-ends@example.test', 'Eve Ends') returning id into other;
  update zil.customers set phone = '+15550100999', birthday = '1990-05-05', notes = 'Likes navy' where id = cid;
  insert into app.lead (name, email, message, detail, owner_id) values ('Ed Ends', 'Ed-Ends@example.test', 'For my club', '{"file":"x"}', sal) returning id into lid;
  insert into app.lead (name, email) values ('Eve Ends', 'eve-ends@example.test');
  insert into app.chat_conversation (token, email, name) values (repeat('e', 48), 'ed-ends@example.test', 'Ed');
  perform test.throws('not before they ask', format($q$select app.door(%L, 'aal2', 'staff_do', 'customer_remove', '{"id":"%s"}')$q$, sup, cid), 'have not asked');
  perform app.customer_deletion(cid, 'request');
  perform test.eq('the To do opens the person, with no address in the link', (select url from app.todo where source = 'deletion:' || cid), '/staff/customers/' || cid);
  perform test.throws('an order under way comes first', format($q$select app.door(%L, 'aal2', 'staff_do', 'customer_remove', '{"id":"%s"}')$q$, sup, cid), 'Finish this first: Order Z-% is not finished');
  perform test.eq('and the page says so before the press', jsonb_array_length(app.customer_page(cid) -> 'removal' -> 'waits'), 1);
  update zil.orders set status = 'paid', paid_cents = total_cents, paid_at = now() where id = oid; update zil.orders set status = 'in_production' where id = oid;
  update zil.orders set status = 'shipped' where id = oid; update zil.orders set status = 'delivered' where id = oid;
  -- the same number with somebody else: what came by that number stays
  update zil.customers set phone = '+15550100999' where id = other; insert into app.phone_thread (phone) values ('+15550100999');
  insert into app.lead (name, phone) values ('Somebody Ends', '+15550100999');
  perform test.throws('Sales removes nobody', format($q$select app.door(%L, 'aal2', 'staff_do', 'customer_remove', '{"id":"%s"}')$q$, sal, cid), 'Support and Admin');
  v := app.door(sup, 'aal2', 'staff_do', 'customer_remove', jsonb_build_object('id', cid));
  perform test.ok('nothing of the person is left on the account', (select name is null and phone is null and birthday is null and notes is null and deleted_at is not null and email not like '%ends%' from zil.customers where id = cid));
  perform test.eq('nor in requests, chats and mail', (select count(*) from app.lead where lower(email) = 'ed-ends@example.test' or id = lid and (name is not null or message is not null or detail <> '{}'))
    + (select count(*) from app.chat_conversation where lower(email) = 'ed-ends@example.test') + (select count(*) from app.notification_outbox where to_address = 'ed-ends@example.test'), 0::bigint);
  perform test.eq('they are told, and only that is queued', (select string_agg(template, ',') from zil.email_jobs where to_address = 'ed-ends@example.test'), 'account_deleted');
  perform test.ok('the order stays for the books', (select customer_name = 'Ed Ends' and shipping_address ->> 'line1' = '5 Test Ave' from zil.orders where id = oid));
  perform test.ok('its old private link ends', (select token <> tok and length(token) >= 32 from zil.orders where id = oid));
  perform test.eq('the To do is done', (select count(*) from app.todo where source = 'deletion:' || cid and done_at is null), 0::bigint);
  perform test.eq('no news to that address', app.email_may_send('ed-ends@example.test', 'marketing'), false);
  perform test.throws('once', format($q$select app.door(%L, 'aal2', 'staff_do', 'customer_remove', '{"id":"%s"}')$q$, sup, cid), 'does not exist');
  perform test.ok('nobody else is touched', (select name = 'Eve Ends' from zil.customers where id = other) and exists (select 1 from app.lead where email = 'eve-ends@example.test' and name = 'Eve Ends'));

  perform test.ok('nor what came by a number two people gave', exists (select 1 from app.phone_thread where phone = '+15550100999') and exists (select 1 from app.lead where name = 'Somebody Ends'));
  -- alone with the number, and an order nobody paid
  oid := (app.order_create(jsonb_build_object('name', 'Eve Ends', 'email', 'eve-ends@example.test', 'speed_tier', 'standard', 'shipping_address', '{"line1":"6 Test Ave","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Black', 'sizes', '{"M":12}'::jsonb, 'quantity', 12, 'print_method', 'dtg', 'locations', '["front"]'::jsonb, 'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 18000)))) ->> 'id')::uuid;
  update zil.orders set status = 'cancelled' where id = oid; perform app.customer_deletion(other, 'request');
  perform app.door(adm, 'aal2', 'staff_do', 'customer_remove', jsonb_build_object('id', other));
  perform test.ok('their texts and phone requests go', not exists (select 1 from app.phone_thread where phone = '+15550100999') and not exists (select 1 from app.lead where name = 'Somebody Ends'));
  perform test.ok('an unpaid order keeps no name or address', (select customer_name = 'Account removed' and shipping_address = '{"province":"ON"}' from zil.orders where id = oid));
  insert into zil.customers (email, name) values ('kit-ends@example.test', 'Kit Ends') returning id into other;

  -- a rewards kit
  insert into zil.reward_kit_requests (customer_id, kit_code, points, address) select other, code, points, '{"line1":"5 Test Ave"}' from zil.reward_kits limit 1 returning id into r;
  insert into app.todo (title, source, kind, role, object_id) values ('Mail a kit', 'kit:' || r, 'rewards', 'production', r::text) returning id into tid;
  perform app.door(prod, 'aal2', 'staff_do', 'todo_act', jsonb_build_object('id', tid, 'do', 'done'));
  perform test.ok('Production presses Done and the kit counts as mailed', (select status = 'sent' and sent_at is not null from zil.reward_kit_requests where id = r));

  -- a payout by hand
  insert into app.todo (title, source) values ('ends payout', 'payout:ends');
  perform test.eq('a payout by e-Transfer goes to the Admin who can record it', (select role from app.todo where title = 'ends payout'), 'admin');
  delete from app.todo where title = 'ends payout';
  perform test.eq('no To do of another role opens an Admin page', (select count(*) from app.todo where role <> 'admin' and url like '/admin%'), 0::bigint);

  -- Today
  update app.lead set status = 'lost' where status = 'new';
  insert into app.lead (name, email) values ('Una Ends', 'una-ends@example.test'); insert into app.lead (name, email, owner_id, next_on) values ('Due Ends', 'due-ends@example.test', sal, current_date - 2);
  perform set_config('app.staff_role', 'sales', true), set_config('app.staff_id', sal::text, true);
  v := app.staff_today(sal) -> 'queues';
  perform test.eq('leads with no owner: the number is the list', (select (x ->> 'n')::integer from jsonb_array_elements(v) x where x ->> 'url' = '/staff/leads?status=unowned'), jsonb_array_length(app.door(sal, 'aal2', 'staff_read', 'leads', '{"status":"unowned"}') -> 'rows'));
  perform test.eq('follow-ups due: the number is the list', (select (x ->> 'n')::integer from jsonb_array_elements(v) x where x ->> 'url' = '/staff/leads?status=due'), jsonb_array_length(app.door(sal, 'aal2', 'staff_read', 'leads', '{"status":"due"}') -> 'rows'));
end $$;
