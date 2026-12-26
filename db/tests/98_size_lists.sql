select test.suite('98 team size lists');
do $$
declare
  sal uuid := test.mk_staff('Sy Sizes', 'sales'); r jsonb; t text; m text; a text := app.sha256_hex('a'); b text := app.sha256_hex('b'); q zil.quotes; o jsonb; lid uuid;
  v_lines jsonb := '[{"description":"Tote","print_method":"dtf","quantity":10,"unit_cents":650},{"description":"Team hoodie","print_method":"dtf","quantity":3,"unit_cents":3200}]';
begin
  -- from a cart line
  r := app.size_list_make('{"title":"Team tee","color":"White","sizes":["S","M","L","<b>"],"cart_line":{"id":"x"}}'); t := r ->> 'token'; m := r ->> 'manage_token';
  perform test.eq('only plain sizes are kept', app.size_list_view(t) -> 'sizes', '["S","M","L"]'::jsonb);
  perform app.size_list_answer(t, a, '{"name":" Ann  Example ","size":"M"}');
  perform app.size_list_answer(t, b, '{"name":"Ben Example","size":"L","quantity":2}');
  perform app.size_list_answer(t, a, '{"name":"Ann Example","size":"S"}');
  perform test.eq('a person changes their own entry, not adds one', app.size_list_manage(m) -> 'counts', '{"S":1,"L":2}'::jsonb);
  perform test.eq('a person sees their own entry', app.size_list_view(t, a) #>> '{mine,name}', 'Ann Example');
  perform test.ok('and never the names of others', app.size_list_view(t, a)::text not like '%Ben%');
  perform test.throws('a size off the list is refused', format('select app.size_list_answer(%L, %L, %L)', t, a, '{"name":"Ann","size":"6XL"}'), 'Choose a size');
  perform test.throws('a name is needed', format('select app.size_list_answer(%L, %L, %L)', t, a, '{"name":" ","size":"M"}'), 'Type your name');
  perform test.ok('the share link does not open the organizer page', app.size_list_manage(t) is null);
  perform app.size_list_do(m, 'add', '{"name":"Cy Example","size":"M"}');
  perform test.eq('the organizer adds a person', (app.size_list_manage(m) ->> 'pieces')::int, 4);
  perform app.size_list_do(m, 'use');
  perform test.eq('using the list closes it and keeps the count', app.size_list_manage(m) -> 'used_sizes', '{"S":1,"M":1,"L":2}'::jsonb);
  perform test.throws('a closed list takes no more', format('select app.size_list_answer(%L, %L, %L)', t, a, '{"name":"Ann","size":"M"}'), 'closed');
  perform app.size_list_do(m, 'open');
  update zil.size_lists set closes_on = current_date - 3 where manage_token = m;
  perform test.throws('past its last day it is closed', format('select app.size_list_answer(%L, %L, %L)', t, a, '{"name":"Ann","size":"M"}'), 'closed');

  r := app.size_list_make('{"title":"Cap","sizes":["S/M","L/XL"],"cart_line":{"id":"y"}}');
  perform test.eq('a cap: sizes with a slash are sizes too', app.size_list_view(r ->> 'token') -> 'sizes', '["S/M","L/XL"]'::jsonb);
  -- from a quote line: the count must equal the quote, and the sizes reach the order
  r := app.door(sal, 'aal2', 'staff_do', 'quote_save', jsonb_build_object('lead', app.lead_create('{"kind":"quote","name":"Tia Team","email":"tia@example.test","detail":{"product_type":"hoodie","quantity":3,"method":"dtf"}}') ->> 'id', 'lines', v_lines));
  perform app.door(sal, 'aal2', 'staff_do', 'quote_send', jsonb_build_object('id', r ->> 'id'));
  select * into q from zil.quotes where id = (r ->> 'id')::uuid;
  r := app.size_list_make(jsonb_build_object('quote_token', q.token, 'line_no', 1)); t := r ->> 'token'; m := r ->> 'manage_token';
  perform test.eq('asking twice gives the same list', app.size_list_make(jsonb_build_object('quote_token', q.token, 'line_no', 1)) ->> 'manage_token', m);
  perform test.throws('a line the quote does not have', format('select app.size_list_make(%L)', jsonb_build_object('quote_token', q.token, 'line_no', 7)), 'not on this quote');
  perform app.size_list_answer(t, a, '{"name":"Ann","size":"M","quantity":2}');
  perform test.throws('the count must match the quote', format('select app.size_list_do(%L, ''use'')', m), 'for 3 pieces and the list has 2');
  perform app.size_list_answer(t, b, '{"name":"Ben","size":"XL"}');
  perform app.size_list_do(m, 'use');
  perform test.eq('the maker of the quote is told', (select count(*) from app.alert where staff_id = sal and code = 'quote_sizes'), 1::bigint);
  o := app.quote_approve(q.token, '{"shipping_address":{"line1":"1 A St","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}}');
  perform test.eq('the approved order carries the team''s sizes on the right line', o -> 'items' -> 1 -> 'sizes', '{"M":2,"XL":1}'::jsonb);
  perform test.eq('and none on the other', o -> 'items' -> 0 -> 'sizes', '{}'::jsonb);
  perform app.size_list_do(m, 'open'); perform app.size_list_answer(t, b, '{"name":"Ben","size":"L"}'); perform app.size_list_do(m, 'use');
  perform test.eq('a change before production reaches the order', (select sizes from zil.order_items where order_id = (o ->> 'id')::uuid and product_name = 'Team hoodie'), '{"M":2,"L":1}'::jsonb);
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_size_1', 'type', 'checkout.session.completed', 'reference', o ->> 'id', 'amount_cents', (o ->> 'total_cents')::bigint));
  update zil.orders set status = 'in_production' where id = (o ->> 'id')::uuid;
  perform app.size_list_do(m, 'open');
  perform test.throws('not once it is being made', format('select app.size_list_do(%L, ''use'')', m), 'already being made');
  update zil.size_lists set updated_at = now() - interval '200 days' where manage_token = m; perform app.daily_purge();
  perform test.ok('an old list and its names are deleted', app.size_list_manage(m) is null and not exists (select 1 from zil.size_answers x where not exists (select 1 from zil.size_lists l where l.id = x.list_id)));
end $$;
