select test.suite('54 proof watch');
update zil.settings set value = value || '{"required_before_production": true}' where key = 'proof';
do $$
declare
  pid uuid := (select id from zil.products where 'screen_print' = any (available_methods) order by name limit 1);
  pro uuid := test.mk_staff('Wade Watch', 'production'); sal uuid := test.mk_staff('Wilma Watch', 'sales'); fin uuid := test.mk_staff('Fern Watch', 'finance');
  o jsonb; oid uuid; n0 timestamptz := (date_trunc('day', now() at time zone 'America/Toronto') + interval '10 hours') at time zone 'America/Toronto'; r jsonb; v_day date := (now() at time zone 'America/Toronto')::date;
  tok text := 'watch-token-one-aaaaaaaaaaaaaaaaaaaaaa'; q uuid; f uuid;
begin
  o := app.order_create(jsonb_build_object('name', 'Wanda Waits', 'email', 'wanda@example.test', 'speed_tier', 'standard', 'expected_from', v_day + 10, 'expected_to', v_day + 15,
    'shipping_address', '{"line1":"3 Test Ave","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Navy', 'sizes', '{"M":24}'::jsonb, 'quantity', 24, 'print_method', 'screen_print', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 450, 'unit_cents', 1250, 'setup_cents', 10000, 'line_total_cents', 40000))));
  oid := (o ->> 'id')::uuid;
  update zil.orders set expected_to = v_day + 9 where id = oid;
  perform app.proofs_watch(n0);
  perform test.ok('an unpaid order is not watched', not exists (select 1 from app.todo where url like '%' || oid || '%'));
  update zil.orders set expected_to = v_day + 15 where id = oid;
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_watch_1', 'type', 'checkout.session.completed', 'reference', oid, 'amount_cents', (o ->> 'total_cents')::bigint));
  perform app.proofs_watch(n0);
  perform test.ok('nor one with days to spare', not exists (select 1 from app.todo where url like '%' || oid || '%'));
  perform test.eq('the customer page knows the day', app.order_progress(o ->> 'token') ->> 'print_by', (v_day + 8)::text);

  update zil.orders set expected_to = '2026-12-20' where id = oid;
  perform app.proofs_watch(n0);
  perform test.ok('nor one from before the rule', not exists (select 1 from app.todo where url like '%' || oid || '%'));
  -- no proof sent: our turn
  update zil.orders set expected_to = v_day + 9 where id = oid;
  perform app.proofs_watch(n0 - interval '6 hours');
  perform test.ok('at night the To do stands and nobody is alerted', (select count(*) = 1 and bool_and(role = 'production') and bool_and(title like 'Send the proof of %') from app.todo where url like '%' || oid || '%' and done_at is null) and not exists (select 1 from app.alert where url like '%' || oid || '%' and code like 'proof_%'));
  perform app.proofs_watch(n0); perform app.proofs_watch(n0 + interval '3 hours');
  perform test.ok('by day Production and Sales hear once, Finance does not', (select count(*) filter (where staff_id = pro) = 1 and count(*) filter (where staff_id = sal) = 1 and count(*) filter (where staff_id = fin) = 0 and bool_and(code = 'proof_waiting') from app.alert where url like '%' || oid || '%' and code in ('proof_waiting', 'proof_late')));
  perform test.ok('the board shows the day', (select x ->> 'print_by' = (v_day + 2)::text and x ->> 'print_late' = 'false' from jsonb_array_elements(app.door(pro, 'aal2', 'staff_read', 'orders_board', '{}') -> 'rows') x where x ->> 'id' = oid::text));
  perform test.eq('the customer is not chased for our work', (select count(*) from zil.email_jobs where template = 'customer_proof_due' and to_address = 'wanda@example.test'), 0::bigint);

  -- the proof is sent: the customer's turn
  r := app.door(pro, 'aal2', 'staff_do', 'proof_add', jsonb_build_object('order_id', oid, 'storage_key', 'proofs/2026/12/54545454-1111-4111-8111-111111111111.png', 'sha256', repeat('5', 64), 'bytes', 1200, 'content_type', 'image/png', 'filename', 'p.png')); f := (r ->> 'id')::uuid;
  q := app.sign_request_create(pro, jsonb_build_object('token_sha256', app.sha256_hex(tok), 'kind', 'artwork_approval', 'subject', 'order:' || oid, 'party_id', o ->> 'customer_id', 'signer_name', 'Wanda Waits', 'signer_email', 'wanda@example.test', 'fields', r -> 'fields', 'content_sha256', repeat('c', 64)));
  perform app.door(pro, 'aal2', 'staff_do', 'proof_send', jsonb_build_object('id', f, 'sign_request_id', q, 'token', tok));
  update zil.order_proofs set sent_at = n0 - interval '2 hours' where id = f;
  perform app.proofs_watch(n0);
  perform test.ok('our To do closes by itself and Sales get the customer''s', (select count(*) filter (where done_at is null) = 1 and bool_or(done_at is null and role = 'sales' and title like 'Get the proof approved:%') from app.todo where url like '%' || oid || '%'));
  perform test.eq('a proof two hours old is not chased', (select count(*) from zil.email_jobs where template = 'customer_proof_due' and to_address = 'wanda@example.test'), 0::bigint);
  update zil.order_proofs set sent_at = n0 - interval '2 days' where id = f;
  perform app.proofs_watch(n0 + interval '30 minutes'); perform app.proofs_watch(n0 + interval '1 day');
  perform test.ok('then the customer is told the day, once', (select count(*) = 1 and bool_and(vars ->> 'due_line' like 'approve your proof by %') from zil.email_jobs where template = 'customer_proof_due' and to_address = 'wanda@example.test'));
  perform app.proofs_watch(n0 + interval '2 days'); perform app.proofs_watch(n0 + interval '3 days');
  perform test.ok('and once more on the day', (select count(*) = 2 and count(*) filter (where vars ->> 'late' = 'true') = 1 from zil.email_jobs where template = 'customer_proof_due' and to_address = 'wanda@example.test'));
  perform test.ok('the day itself is urgent for staff', exists (select 1 from app.alert where url like '%' || oid || '%' and code = 'proof_late' and tier = 'urgent' and staff_id = sal));
  perform test.eq('a person reads one line, not one for each time', (select count(*) from app.alert where url like '%' || oid || '%' and staff_id = sal and read_at is null and code in ('proof_waiting', 'proof_late')), 1::bigint);

  -- somebody takes it
  perform test.ok('the To do can be closed by hand', (select (x ->> 'may_done')::boolean from jsonb_array_elements(app.door(sal, 'aal2', 'staff_read', 'dashboard', '{}') -> 'todos') x where x ->> 'url' like '%' || oid || '%'));
  perform app.door(sal, 'aal2', 'staff_do', 'todo_act', jsonb_build_object('id', (select id from app.todo where url like '%' || oid || '%' and done_at is null), 'do', 'done'));
  perform app.proofs_watch(n0 + interval '4 days');
  perform test.ok('and then nothing more is said', not exists (select 1 from app.todo where url like '%' || oid || '%' and done_at is null) and not exists (select 1 from app.watch_open where key like oid || '%' and alerted_at > n0 + interval '3 days 1 hour'));

  -- approved
  update zil.order_proofs set status = 'approved' where id = f;
  perform app.proofs_watch(n0 + interval '5 days');
  perform test.ok('an approved proof leaves the watch', not exists (select 1 from app.watch_open where key like oid || '%'));
end $$;
select test.throws('no browser role may run the watch', $$set local role anon; select app.proofs_watch()$$, 'permission denied');
