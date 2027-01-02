-- 0237 (REQ-001): an Admin reads a customer's account as that person, for 30 minutes, and can change nothing.
select test.suite('view as');
select test.mk_staff('Va Admin', 'admin'), test.mk_staff('Va Support', 'support'), test.mk_staff('Va Finance', 'finance');
create function pg_temp.v(p jsonb, p_who text default 'Va Admin', p_aal text default 'aal2') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), p_aal, 'admin_do', 'view_as', p) $$;
create function pg_temp.h(k text) returns text language sql as $$ select app.sha256_hex('va-' || k) $$;
create temp table c as select app.customer_upsert('vera@example.test', 'Vera View', null) id;
insert into zil.customer_notice (customer_id, template, title, body, link) select id, (select min(template) from zil.notice_kind), 'Hello', 'A note', '/account' from c;

select test.throws('Support does not view as', format($$ select pg_temp.v(%L, 'Va Support') $$, jsonb_build_object('id', id, 'reason', 'A question', 'token_hash', pg_temp.h('1'))), 'administrators') from c;
select test.throws('Finance does not either', format($$ select pg_temp.v(%L, 'Va Finance') $$, jsonb_build_object('id', id, 'reason', 'A question', 'token_hash', pg_temp.h('1'))), 'administrators') from c;
select test.throws('the second step is needed', format($$ select pg_temp.v(%L, 'Va Admin', 'aal1') $$, jsonb_build_object('id', id, 'reason', 'A question', 'token_hash', pg_temp.h('1'))), 'second step') from c;
select test.throws('a reason is needed', format($$ select pg_temp.v(%L) $$, jsonb_build_object('id', id, 'reason', ' x ', 'token_hash', pg_temp.h('1'))), 'Write why') from c;
select test.throws('an unknown account', format($$ select pg_temp.v(%L) $$, jsonb_build_object('id', gen_random_uuid(), 'reason', 'A question', 'token_hash', pg_temp.h('1'))), 'not there');
select test.eq('nothing opened by a refusal', (select count(*) from zil.customer_views), 0::bigint);

select pg_temp.v(jsonb_build_object('id', id, 'reason', 'They cannot find an invoice', 'token_hash', pg_temp.h('1'))) from c;
select test.eq('the view is that person', app.view_as(pg_temp.h('1')) ->> 'email', 'vera@example.test');
select test.ok('a view is no sign-in of the customer', app.session_customer(pg_temp.h('1')) is null and not exists (select 1 from zil.customer_sessions s, c where s.customer_id = c.id));
select test.eq('the reason is kept', (select detail ->> 'reason' from app.audit_log, c where action = 'customer.view_as' and subject = c.id::text), 'They cannot find an invoice');
select test.ok('the customer gets no message', not exists (select 1 from app.notification_outbox where to_address = 'vera@example.test') and not exists (select 1 from zil.email_jobs where to_address = 'vera@example.test'));
select test.ok('another key opens nothing', app.view_as(pg_temp.h('2')) is null);

-- the website reads through a read only transaction: a change is refused by Postgres itself, whatever function is called
begin; set transaction read only;
select app.view_as(pg_temp.h('1')), app.customer_profile(id) from c;
rollback;
do $$ begin
  begin set local transaction_read_only = on; perform app.customer_notices_read((select id from c)); perform set_config('va.got', 'written', false);
  exception when read_only_sql_transaction then perform set_config('va.got', 'refused', false); end;
end $$;
select test.eq('a change in a read only transaction is refused', current_setting('va.got', true), 'refused');

select pg_temp.v(jsonb_build_object('id', id, 'reason', 'Once more', 'token_hash', pg_temp.h('3'))) from c;
select test.ok('a new view ends the one before', app.view_as(pg_temp.h('1')) is null and app.view_as(pg_temp.h('3')) is not null);
select test.eq('stop says whose page to go back to', app.view_as_end(pg_temp.h('3')), (select id from c));
select test.eq('pressed twice, the same answer', app.view_as_end(pg_temp.h('3')), (select id from c));
select test.eq('and one line in the record', (select count(*) from app.audit_log where action = 'customer.view_as_ended'), 1::bigint);
select test.ok('a stopped view is closed', app.view_as(pg_temp.h('3')) is null);
select pg_temp.v(jsonb_build_object('id', id, 'reason', 'Once more', 'token_hash', pg_temp.h('4'))) from c;
update zil.customer_views set expires_at = now() - interval '1 second' where token_hash = pg_temp.h('4');
select test.ok('30 minutes later it is over', app.view_as(pg_temp.h('4')) is null);
select pg_temp.v(jsonb_build_object('id', id, 'reason', 'Once more', 'token_hash', pg_temp.h('5'))) from c;
update app.staff set suspended_at = now() where id = test.id('staff:Va Admin');
select test.ok('an Admin whose access ended sees nothing', app.view_as(pg_temp.h('5')) is null);
update app.staff set suspended_at = null where id = test.id('staff:Va Admin');
select test.ok('a visitor role cannot open the table', not has_table_privilege('service_role', 'zil.customer_views', 'select') and not has_function_privilege('service_role', 'app.view_as_start(jsonb,uuid)', 'execute') and not has_function_privilege('anon', 'app.view_as(text)', 'execute'));
-- the friend code is written on the person's own first visit, so a view shows none and does not fail
begin read only;
select app.customer_referral((select id from c)) ->> 'code' as code \gset
commit;
select test.eq('a view reads the rewards of somebody without a friend code', :'code', 'ZF...');
select test.ok('and the person gets one on their own visit', app.customer_referral((select id from c)) ->> 'code' ~ '^ZF[0-9A-F]{8}$');
