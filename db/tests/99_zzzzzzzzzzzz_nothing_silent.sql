-- 0180 refunds of reports stay inside what was paid, stopped jobs come back, a waiting chat hears back (REQ-035)
select test.suite('99 nothing silent');
do $$
declare adm uuid := test.mk_staff('Nia Silent', 'admin'); sup uuid := test.mk_staff('Noah Silent', 'support'); buyer uuid; pid uuid := (select id from zil.products where sanmar_style = 'DT6000'); oid uuid;
  a uuid; b uuid; v_act text := 'select app.door(%L, ''aal2'', ''staff_do'', ''claim_act'', %L)'; v jsonb; conv uuid := gen_random_uuid(); noon timestamptz := (((now() at time zone 'America/Toronto')::date + 1) + time '12:00') at time zone 'America/Toronto'; n integer; r jsonb;
begin
  -- two reports on one $180 order: $150 and $30 fit, $40 does not
  r := app.order_create(jsonb_build_object('name', 'Rui Refund', 'email', 'rui-silent@example.test', 'speed_tier', 'standard', 'shipping_address', '{"line1":"5 Test Ave","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Black', 'sizes', '{"M":12}'::jsonb, 'quantity', 12, 'print_method', 'dtg', 'locations', '["front"]'::jsonb, 'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 18000))));
  oid := (r ->> 'id')::uuid;
  perform set_config('session_replication_role', 'replica', true);   -- straight to a delivered, paid order
  update zil.orders set status = 'delivered', paid_cents = 18000, refunded_cents = 0 where id = oid;
  perform set_config('session_replication_role', 'origin', true);
  insert into zil.order_claims (number, order_id, kind, note) values ('CL-SIL1', oid, 'sizing', 'The first report of the test') returning id into a;
  perform app.door(adm, 'aal2', 'staff_do', 'claim_act', jsonb_build_object('id', a, 'do', 'refund', 'fault', 'zillions', 'amount_cents', 15000));
  insert into zil.order_claims (number, order_id, kind, note) values ('CL-SIL2', oid, 'other', 'The second report of the test') returning id into b;
  perform test.eq('the page names what is left', (app.claim_json(k) ->> 'left_to_refund_cents')::bigint, 3000::bigint) from zil.order_claims k where k.id = b;
  perform test.throws('two approved refunds never pass what was paid', format(v_act, adm, jsonb_build_object('id', b, 'do', 'refund', 'fault', 'zillions', 'amount_cents', 4000)), 'what is left to refund');
  perform app.door(adm, 'aal2', 'staff_do', 'claim_act', jsonb_build_object('id', b, 'do', 'refund', 'fault', 'zillions', 'amount_cents', 3000));
  perform app.order_refunded(oid, 3000, 'etransfer', 'silent-1', adm);
  perform test.eq('the small refund closes its own report', (select status from zil.order_claims where id = b), 'resolved');
  perform test.eq('and leaves the other waiting', (select status from zil.order_claims where id = a), 'refund_pending');
  perform test.eq('with its Finance To do', (select count(*) from app.todo where source = 'claim_refund:' || a and done_at is null), 1::bigint);
  perform app.order_refunded(oid, 15000, 'etransfer', 'silent-2', adm);
  perform test.eq('then the big one closes too', (select status from zil.order_claims where id = a), 'resolved');
  -- one refund for both
  perform set_config('session_replication_role', 'replica', true);
  update zil.orders set paid_cents = 36000, status = 'delivered' where id = oid;
  perform set_config('session_replication_role', 'origin', true);
  update zil.order_claims set status = 'refund_pending' where id in (a, b);
  perform app.order_refunded(oid, 18000, 'etransfer', 'silent-3', adm);
  perform test.eq('one refund of both amounts closes both', (select count(*) from zil.order_claims where id in (a, b) and status = 'resolved'), 2::bigint);

  -- jobs
  delete from app.heal_tick_run where job in ('sil_ok', 'sil_late', 'sil_gone', 'jobs_watch'); delete from app.heal_rerun;
  insert into app.heal_tick_run (job, ok, at) values ('sil_ok', true, now() - interval '20 hours'), ('sil_late', true, now() - interval '26 hours'), ('sil_gone', true, now() - interval '3 days');
  v := app.jobs_watch('[{"name":"sil_ok","minutes":1500},{"name":"sil_late","minutes":1500},{"name":"sil_gone","minutes":1500}]');
  perform test.eq('a job that missed its time runs again', v -> 'again', '["sil_late", "sil_gone"]'::jsonb);
  perform test.eq('the first look after a stop only starts them', v -> 'told', '[]'::jsonb);
  perform test.eq('the tick starts both', app.heal_tick_report('[]') , '["sil_gone", "sil_late"]'::jsonb);
  insert into app.heal_tick_run (job, ok, at) values ('jobs_watch', true, now() - interval '15 minutes');
  perform test.eq('one that stays away is told', app.jobs_watch('[{"name":"sil_late","minutes":1500},{"name":"sil_gone","minutes":1500}]') -> 'told', '["sil_gone"]'::jsonb);
  perform app.jobs_watch('[{"name":"sil_gone","minutes":1500}]');
  perform test.eq('the same silence is told once, by name', (select string_agg(error, '|') from zil.job_runs where name = 'jobs_stopped' and error like '%sil_gone%') ~ '^Not run since: sil_gone [^|]+$', true);
  delete from app.heal_rerun;

  -- a chat nobody answers
  insert into app.chat_conversation (id, status, email, name) values (conv, 'waiting', 'cleo-silent@example.test', 'Cleo Silent');
  insert into app.chat_message (conversation_id, sender, body, at) values (conv, 'visitor', 'Can you match our school green?', noon - interval '90 minutes');
  update app.reply_event set held_at = now() where channel = 'chat' and replied_at is null and ref <> conv::text;
  perform test.eq('ninety minutes is not two hours', app.chat_hold(noon), 0);
  perform test.eq('nobody is written to at night', app.chat_hold(noon + interval '14 hours'), 0);
  perform test.eq('after two hours the visitor hears from us', app.chat_hold(noon + interval '31 minutes'), 1);
  perform test.eq('once', app.chat_hold(noon + interval '3 hours'), 0);
  perform test.eq('in the chat', (select count(*) from app.chat_message where conversation_id = conv and sender = 'ai' and body like 'We still have your question%'), 1::bigint);
  perform test.eq('and by email', (select count(*) from zil.email_jobs where template = 'customer_chat_waiting' and to_address = 'cleo-silent@example.test'), 1::bigint);
  perform test.ok('it still counts as not answered', (select replied_at is null from app.reply_event where ref = conv::text));
  perform test.eq('an urgent To do names it', (select count(*) from app.todo where source = 'reply_unanswered:chat:' || conv and priority = 1 and done_at is null and title like '%over two hours%'), 1::bigint);
  insert into app.chat_message (conversation_id, sender, staff_id, body, at) values (conv, 'staff', sup, 'Yes, we match it from a photo.', noon + interval '4 hours');
  perform test.eq('the answer ends the To do', (select count(*) from app.todo where source = 'reply_unanswered:chat:' || conv and done_at is null), 0::bigint);
  insert into app.chat_message (conversation_id, sender, body, at) values (conv, 'visitor', 'And the back in white?', noon + interval '5 hours');
  perform test.eq('a new question starts a new wait', app.chat_hold(noon + interval '7 hours 5 minutes'), 1);

  insert into app.chat_message (conversation_id, sender, staff_id, body, at) values (conv, 'staff', sup, 'White is fine.', noon + interval '8 hours');
  insert into app.chat_message (conversation_id, sender, body, at) values (conv, 'visitor', 'Perfect, I will order tonight.', noon + interval '20 hours');
  update app.chat_conversation set status = 'human', closed_reason = null where id = conv;
  perform test.eq('thanks after an answer is no question', app.chat_hold(noon + interval '23 hours'), 0);

  -- late emails
  insert into app.notification_outbox (to_address, subject, html, body_text, category, template, created_at, send_after) values
    ('late-silent@example.test', 'x', 'x', 'x', 'transactional', 'account_sign_in_link', now() - interval '2 hours', now() - interval '2 hours'),
    ('late-silent@example.test', 'x', 'x', 'x', 'transactional', 'account_sign_in_link', now(), now()),
    ('late-silent@example.test', 'x', 'x', 'x', 'payment', 'customer_payment_receipt', now() - interval '2 days', now() - interval '2 days');
  perform app.outbox_drop_late();
  perform test.eq('an old sign-in link is dropped, a new one and an old receipt still go', (select string_agg(status, ',' order by status) from app.notification_outbox where to_address = 'late-silent@example.test'), 'queued,queued,suppressed');
  delete from app.notification_outbox where to_address = 'late-silent@example.test';

  -- only a person writes to them
  insert into zil.customers (email, name) values ('pia-silent@example.test', 'Pia Silent') returning id into buyer;
  perform app.door(sup, 'aal2', 'staff_do', 'customer_note', jsonb_build_object('id', buyer, 'notes', 'Call first', 'person_only', 'true'));
  perform test.eq('no news', app.email_may_send('pia-silent@example.test', 'marketing'), false);
  perform test.eq('no reminder', app.notify_allows('customer_quote_reminder', 'pia-silent@example.test', 'email'), false);
  perform test.eq('no e-Transfer reminder either', app.notify_allows('customer_etransfer_reminder', 'pia-silent@example.test', 'email'), false);
  perform test.ok('and the job that sends it asks first', (select prosrc like '%not app.person_only(v_email)%' from pg_proc f where f.oid = 'app.orders_unpaid_remind()'::regprocedure));
  perform test.eq('what they must know still goes', app.notify_allows('customer_order_price_changed', 'pia-silent@example.test', 'email') and app.notify_allows('customer_order_shipped', 'pia-silent@example.test', 'push'), true);
  perform test.throws('an agent does not answer their question either', $q$select app._agent_may_write('pia-silent@example.test')$q$, 'Only a person on the team');
  perform test.eq('no agent', app._agent_opted_out('pia-silent@example.test'), true);
  perform test.eq('a receipt still goes', app.notify_allows('customer_payment_receipt', 'pia-silent@example.test', 'email'), true);
  perform test.eq('and what a person writes', app.notify_allows('customer_message', 'pia-silent@example.test', 'email'), true);
  perform app.door(sup, 'aal2', 'staff_do', 'customer_note', jsonb_build_object('id', buyer, 'notes', 'Call first'));
  perform test.eq('saving a note alone keeps the choice', (app.customer_page(buyer) ->> 'person_only')::boolean, true);

  -- an agent's text at night
  perform test.eq('23:30 waits for 08:00', app.morning_after('2026-12-26 23:30 America/Toronto'), '2026-12-27 08:00 America/Toronto'::timestamptz);
  perform test.eq('03:00 too', app.morning_after('2026-12-26 03:00 America/Toronto'), '2026-12-26 08:00 America/Toronto'::timestamptz);
  perform test.ok('noon goes now', app.morning_after('2026-12-26 12:00 America/Toronto') is null);

  -- a topic that could not be written rests
  perform test.eq('the topic is noted', app.note_topic_failed('silent-topic'), '["silent-topic"]'::jsonb);
  update zil.note_topic_fail set at = now() - interval '31 days';
  perform test.eq('for 30 days', app.note_topic_failed(), '[]'::jsonb);
end $$;
