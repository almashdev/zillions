-- 0064: the Zillions wiring of site errors, self-healing and the Admin's quiet inbox. The kit's own rules are in 34 to 36.
select test.suite('self heal wiring');
insert into app.staff (id, email, name, role, owner, active) values
  ('00000000-0000-4000-8000-0000000006a1', 'wire-admin@example.test', 'Wren Admin', 'admin', false, true),
  ('00000000-0000-4000-8000-0000000006a2', 'wire-sales@example.test', 'Sol Sales', 'sales', false, true);
select test.eq('the urgent Zillions kinds go at once', (select count(*)::int from app.admin_email_rule where mode = 'now' and template in ('staff_dispute_due', 'staff_payment_failed', 'staff_site_alert', 'staff_text_line_paused')), 4);
select test.eq('no table grant to the server role', (select count(*)::int from information_schema.role_table_grants where table_schema = 'app' and grantee = 'service_role'
  and table_name in ('site_error', 'crash_group', 'heal_playbook', 'heal_incident', 'admin_email_rule', 'admin_digest_line')), 0);
-- a rendered staff email keeps its template, so the gate holds an Admin's ordinary one for the daily email
select app.email_enqueue('staff_order_paid', 'wire-admin@example.test', '{"order_number": "Z-1"}', 'staff') as wire_job \gset
select app.email_job_done(:'wire_job', 'Order Z-1 paid', 'x', 'x');
select test.eq('the outbox row keeps its template', (select template from app.notification_outbox where subject = 'Order Z-1 paid'), 'staff_order_paid');
select test.eq('an Admin''s ordinary staff email waits for the daily email', (select status || ' ' || last_error from app.notification_outbox where subject = 'Order Z-1 paid'), 'suppressed admin digest');
select test.eq('as one line', (select count(*)::int from app.admin_digest_line where subject = 'Order Z-1 paid'), 1);
select app.email_enqueue('staff_order_paid', 'wire-sales@example.test', '{"order_number": "Z-2"}', 'staff') as wire_job2 \gset
select app.email_job_done(:'wire_job2', 'Order Z-2 paid', 'x', 'x');
select test.eq('other staff get theirs at once', (select status from app.notification_outbox where subject = 'Order Z-2 paid'), 'queued');
select jsonb_agg(id)::text as wire_ids from app.admin_digest_line where subject = 'Order Z-1 paid' \gset
set role service_role;
select test.eq('the daily email is queued as a Zillions email job and the lines marked sent',
  app.admin_digest_queue('00000000-0000-4000-8000-0000000006a1', 'wire-admin@example.test', '{"items": [{"line": "Order Z-1 paid", "more": 0}], "count": 1}', array(select jsonb_array_elements_text(:'wire_ids'::jsonb)::bigint)), 1);
select test.eq('nothing to queue is a no-op', app.admin_digest_queue('00000000-0000-4000-8000-0000000006a1', 'wire-admin@example.test', '{}', '{}'::bigint[]), 0);
select test.throws('the server role reads no table', $$select count(*) from app.heal_playbook$$, 'permission denied');
reset role;
select test.eq('one admin_digest job waits to render', (select count(*)::int from zil.email_jobs where template = 'admin_digest' and to_address = 'wire-admin@example.test' and rendered_at is null), 1);
