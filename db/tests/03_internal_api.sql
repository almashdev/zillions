select test.suite('03 internal api');
-- The read models return the documented fields (hub spec section 7, kit internal/schemas.ts).
do $$
declare v jsonb; s uuid := test.mk_staff('Ina', 'sales'); l jsonb; o jsonb; pid uuid := (select id from zil.products order by name limit 1);
begin
  l := app.lead_create('{"kind":"contact","name":"Lee Test","email":"lee@example.test","phone":"416 555 0101","message":"Hello there team"}');
  o := app.order_create(jsonb_build_object('name', 'Lee Test', 'email', 'lee@example.test', 'shipping_address', '{"line1":"1 Test St","city":"Toronto","province":"ON","postal_code":"M5V 2T6"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Black', 'sizes', '{"M":10}'::jsonb, 'quantity', 10, 'print_method', 'screen_print', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 500, 'unit_cents', 1300, 'setup_cents', 10000, 'line_total_cents', 23000))));
  insert into app.todo (title, kind) values ('Call the supplier', 'task');
  v := app.internal_leads(10) -> 0;
  perform test.ok('lead has the documented keys', v ?& array['id','created_at','status','source','name','has_email','has_phone','assignee_staff_id','last_contact_at','next_step','value_cents','currency','customer_id','url']);
  perform test.ok('lead row carries no email or phone', not (v ? 'email') and not (v ? 'phone'));
  v := app.internal_orders(10) -> 0;
  perform test.ok('order has the documented keys', v ?& array['id','kind','number','status','status_group','placed_at','starts_at','ends_at','customer_id','customer_name','total_cents','paid_cents','balance_cents','currency','assignee_staff_id','url']);
  perform test.eq('order kind', v ->> 'kind', 'order');
  perform test.eq('new order group', v ->> 'status_group', 'new');
  v := app.internal_todos('open', 10) -> 0;
  perform test.ok('todo has the documented keys', v ?& array['id','kind','title','detail','priority','due_at','role','assignee_staff_id','status','url','opened_at','closed_at']);
  v := app.internal_activity(10) -> 0;
  perform test.ok('activity has the documented keys', v ?& array['id','at','actor_staff_id','actor_label','verb','object_kind','object_id','summary','url']);
  perform test.ok('activity summaries carry no email', not exists (select 1 from jsonb_array_elements(app.internal_activity(50)) a where a ->> 'summary' like '%@%'));
  v := app.internal_staff(10) -> 0;
  perform test.ok('staff has the documented keys', v ?& array['staff_id','role','functions','last_active_at','open_todos','on_shift']);
  v := app.internal_customer_changes(10) -> 0;
  perform test.ok('customer change has the documented keys', v ?& array['id','kind','name','email','email_verified','phone','phone_verified','updated_at','deleted']);
  v := app.internal_money_summary(current_date - 30, current_date + 1);
  perform test.ok('money summary has the documented keys', v ?& array['currency','gross_cents','refunds_cents','fees_cents','net_cents','payouts_cents','outstanding_cents','orders_count','average_order_cents','by_method']);
  perform test.eq('phone lookup finds the customer by any spelling of the number', jsonb_array_length(app.internal_customer_lookup('(416) 555-0101')), 1);
  perform test.eq('phone lookup of an unknown number is empty', jsonb_array_length(app.internal_customer_lookup('+14165550199')), 0);
  v := app.internal_counts();
  perform test.ok('counts: the hub finds the names it reads', v ?& array['open_leads', 'open_orders', 'unanswered']);
  update app.lead set status = 'new', created_at = now() - interval '2 hours' where id = (l ->> 'id')::uuid;
  perform test.eq('counts: a lead that is new for over an hour is unanswered', (app.internal_counts() ->> 'unanswered')::int, (v ->> 'unanswered')::int + 1);
  update app.lead set status = 'contacted' where id = (l ->> 'id')::uuid;
  perform test.eq('counts: once contacted it is answered', app.internal_counts() ->> 'unanswered', v ->> 'unanswered');
  perform test.eq('counts: and it is still open', app.internal_counts() ->> 'open_leads', v ->> 'open_leads');
  perform test.eq('paging: limit is honoured', jsonb_array_length(app.internal_activity(1)), 1);
  perform app.internal_action(jsonb_build_object('action', 'lead.note', 'target', jsonb_build_object('kind', 'lead', 'id', l ->> 'id'), 'params', '{"note":"Called back"}'::jsonb), s);
  perform test.eq('lead.note action adds the note', (select count(*) from zil.lead_notes where lead_id = (l ->> 'id')::uuid), 1::bigint);
  perform test.throws('an unknown action is refused', format('select app.internal_action(%L, %L)', '{"action":"order.delete","target":{"id":"x"}}', s), 'not available');
  perform test.throws('snooze beyond 7 days is refused', format('select app.internal_action(%L, %L)', jsonb_build_object('action', 'todo.snooze', 'target', jsonb_build_object('id', (select id from app.todo limit 1)), 'params', jsonb_build_object('until', now() + interval '9 days')), s), '7 days');
end $$;
