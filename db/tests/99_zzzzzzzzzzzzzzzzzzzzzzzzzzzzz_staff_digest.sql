-- 0238 The morning, evening and weekly summary of the team (REQ-157).
select test.suite('staff digest');
insert into app.staff (id, email, name, role) select test.id('sd:' || r), r || '.sd@example.test', initcap(r) || ' Sum', case r when 'gone' then 'sales' when 'quiet' then 'sales' else r end from unnest(array['admin', 'sales', 'support', 'production', 'finance', 'gone', 'quiet']) r;
update app.staff set suspended_at = now() where id = test.id('sd:gone');
insert into app.lead (id, name, email, message, kind, owner_id, next_on) values (test.id('sd:l'), 'Lu Lead', 'lu@sd-client.ca', 'Hats', 'quote', test.id('sd:sales'), app.today());
insert into app.lead (name, email, message, kind, created_at) values ('Old Lead', 'old@sd-client.ca', 'Hats', 'quote', now() - interval '12 days');
insert into app.todo (title, role, assignee_staff_id, due, source, url) values ('Sum today', 'sales', test.id('sd:sales'), app.today(), 'sd:1', '/staff/leads'), ('Sum later', 'sales', test.id('sd:sales'), app.today() + 1, 'sd:2', '/staff/leads');
create function pg_temp.sent(p_who text, p_when text default '%') returns text language sql as $$ select string_agg(vars ->> 'when', ',' order by created_at, vars ->> 'when') from zil.email_jobs where template = 'staff_digest' and to_address = p_who || '.sd@example.test' and dedupe_key like 'staff_digest:' || p_when || ':%' $$;
create function pg_temp.v(p_who text, p_when text) returns jsonb language sql as $$ select vars from zil.email_jobs where template = 'staff_digest' and to_address = p_who || '.sd@example.test' and vars ->> 'when' = p_when limit 1 $$;
-- a Tuesday, and a Monday two weeks on
create temp table t as select d, (d + time '08:05') at time zone 'America/Toronto' as tue, (d + time '17:05') at time zone 'America/Toronto' as eve, (d + 13 + time '08:05') at time zone 'America/Toronto' as mon, (d + 4 + time '08:05') at time zone 'America/Toronto' as sat
  from (select g::date as d from generate_series(app.today(), app.today() + 6, interval '1 day') g where extract(isodow from g) = 2) x;
select app.staff_digest_job(tue - interval '3 hours') from t;
select app.staff_digest_job(sat) from t;
select test.ok('not before eight and not on Saturday', pg_temp.sent('sales') is null);
select app.staff_digest_job(tue) from t;
select test.eq('the morning one, not for an Admin and not for who has no access', concat_ws('|', pg_temp.sent('sales'), coalesce(pg_temp.sent('admin'), '-'), coalesce(pg_temp.sent('gone'), '-')), 'morning|-|-');
select test.eq('the job again sends nothing twice', (select app.staff_digest_job(tue + interval '15 minutes') from t), 0);
select test.ok('what waits for Sales', pg_temp.v('sales', 'morning') -> 'queues' @> '[{"k": "Follow-ups due", "n": "1", "url": "/staff/leads?status=due"}]' and pg_temp.v('sales', 'morning')::text like '%Sum today%');
select test.ok('no money queues for Sales or Support', pg_temp.v('sales', 'morning')::text not like '%Payouts%' and coalesce(pg_temp.v('support', 'morning')::text, '') not like '%Payouts%');
select app.staff_digest_job(eve) from t;
select test.ok('the evening one, for an Admin too', pg_temp.sent('sales', 'evening') = 'evening' and pg_temp.sent('admin', 'evening') = 'evening');
select test.ok('only what cannot wait', pg_temp.v('admin', 'evening')::text not like '%Proofs to send%');
-- who switched it off
insert into zil.notify_pref (who, topic, channel, enabled) values ('staff:sales.sd@example.test', 'digest', 'email', false);
update app.lead set created_at = (select mon from t) - interval '3 days' where id = test.id('sd:l');
insert into zil.customers (id, email, name) values (test.id('sd:c'), 'sum@sd-client.ca', 'Sum');
insert into zil.orders (id, number, token, tenant_id, customer_id, customer_name, status, total_cents, subtotal_cents, shipping_cents, tax_cents, shipping_address, province, paid_at, paid_cents)
values (test.id('sd:o'), 'Z-880099', md5('sd:o'), (select id from zil.tenants where is_zillions limit 1), test.id('sd:c'), 'Sum', 'paid', 5000, 5000, 0, 0, '{}', 'ON', (select mon from t) - interval '2 days', 5000);
insert into zil.payments (order_id, kind, amount_cents, at) values (test.id('sd:o'), 'payment', 5000, (select mon from t) - interval '2 days');
select app.staff_digest_job(mon) from t;
select test.ok('off means off', pg_temp.sent('sales') = 'morning,evening');
select test.eq('Monday has the week, one email', pg_temp.sent('finance', 'morning') || pg_temp.sent('admin', 'morning') || pg_temp.sent('support', 'morning'), coalesce((select pg_temp.sent('finance', 'morning')), '') || 'week' || pg_temp.sent('support', 'morning'));
select test.ok('money for Finance and Admin', pg_temp.v('finance', 'week') -> 'week' @> '[{"k": "Money received", "v": "$50.00"}]' and pg_temp.v('admin', 'week') -> 'week' @> '[{"k": "Money received", "v": "$50.00"}]');
select test.ok('none for the others', (pg_temp.v('support', 'week') -> 'week')::text not like '%$%' and (pg_temp.v('production', 'week') -> 'week')::text not like '%$%' and pg_temp.v('support', 'week') -> 'week' @> '[{"k": "New leads", "v": "1"}]');
update zil.settings set value = value || '{"evening_hour": 0}' where key = 'digest';
select test.eq('an hour of 0 switches it off', (select app.staff_digest_job(mon + interval '9 hours') from t), 0);
update zil.settings set value = value || '{"evening_hour": 17}' where key = 'digest';
select test.eq('it is not held for another summary', app.admin_email_route('admin.sd@example.test', 'staff_digest', 'x'), 'now');
update app.staff set active = false where email like '%.sd@example.test';
