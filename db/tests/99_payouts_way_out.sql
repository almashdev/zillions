-- 0112: a payout that does not go has a way out on Payouts to banks, for an Admin; a hand To do never settles a tried one (REQ-112, REQ-088).
select test.suite('payouts way out');
select test.mk_staff('Wo Adm', 'admin') as adm \gset
select test.mk_staff('Wo Fin', 'finance') as fin \gset
select gen_random_uuid() as pl \gset
insert into app.payout_bank (party_id, account_holder, institution_no, transit_no, account_no, account_last4, is_current, verified_at, verified_by) values (:'pl', 'Wes Out', '004', '12345', 'v1.aaa.bbb', '4567', true, now(), :'adm');
select on_ as sw from app.payout_switch \gset
update app.payout_switch set on_ = true where one;
create temp table wo as select :'adm'::uuid as adm, :'fin'::uuid as fin;
create function pg_temp.id(p_n text) returns uuid language sql as $$ select ('00000000-0000-4000-8000-0000001040a' || p_n)::uuid $$;
create function pg_temp.adm(p_name text, p_n text, p jsonb default '{}'::jsonb) returns jsonb language sql as $$ select app.door(adm, 'aal2', 'admin_do', 'payout_desk_do', p || jsonb_build_object('what', p_name, 'id', pg_temp.id(p_n))) from wo $$;
create function pg_temp.st(p_n text) returns text language sql as $$ select status || ':' || coalesce(request_id, '-') || ':' || coalesce(transfer_id, '-') from app.payout where id = pg_temp.id(p_n) $$;
create function pg_temp.seen(p_n text) returns text language sql as $$ select f ->> 'status' from wo, jsonb_array_elements(app.door(adm, 'aal2', 'admin_read', 'payout_approvals') -> 'failed') f where f ->> 'id' = pg_temp.id(p_n)::text $$;
create function pg_temp.open(p_n text) returns text language sql as $$ select coalesce(string_agg(split_part(source, ':', 1) || ':' || split_part(source, ':', 3), ',' order by source), 'none') from app.todo where source like '%:' || pg_temp.id(p_n) || '%' and done_at is null $$;
insert into app.payout (id, party_id, reference, amount_cents, eligible_at, status, attempts, request_id, transfer_id, awx_status, sent_at, error) values
  (pg_temp.id('1'), :'pl', 'WO-1', 30000, now() - interval '1 hour', 'failed', 5, 'payout_wo_1', null, null, null, 'fetch failed'),
  (pg_temp.id('2'), :'pl', 'WO-2', 40000, now() - interval '1 hour', 'sent', 1, 'payout_wo_2', 'tr_wo_2', 'APPROVAL_REJECTED', now(), null),
  (pg_temp.id('3'), :'pl', 'WO-3', 50000, now() - interval '1 hour', 'sent', 1, 'payout_wo_3', 'tr_wo_3', 'PROCESSING', now(), null),
  (pg_temp.id('4'), :'pl', 'WO-4', 60000, now() - interval '1 hour', 'failed', 1, null, null, null, null, 'bad account');
select app.payouts_manual_todos(500);
select test.eq('the page lists what has a way out, and no transfer on its way', concat_ws(',', pg_temp.seen('1'), pg_temp.seen('2'), pg_temp.seen('3'), pg_temp.seen('4')), 'failed,sent,failed');
select test.throws('Finance cannot release', format($$select app.door(%L, 'aal2', 'admin_do', 'payout_desk_do', jsonb_build_object('what', 'release', 'id', pg_temp.id('1')))$$, :'fin'), 'administrators');
select test.throws('Finance cannot cancel', format($$select app.door(%L, 'aal2', 'admin_do', 'payout_desk_do', jsonb_build_object('what', 'cancel', 'id', pg_temp.id('4'), 'reason', 'Not owed'))$$, :'fin'), 'administrators');
select test.throws('a transfer on its way is left alone', $$select pg_temp.adm('cancel', '3', '{"reason": "Not owed", "checked": true}')$$, 'cannot be changed now');

-- tried, no answer kept
select pg_temp.adm('release', '1');
select test.eq('released: it waits for an approval and keeps its request id', pg_temp.st('1'), 'pending:payout_wo_1:-');
select pg_temp.adm('approve', '1');
select test.eq('approved: the first try is looked up', (select (c ->> 'recover') || ' ' || (c ->> 'request_id') from app.payout_awx_claim(pg_temp.id('1')) c), 'true payout_wo_1');
select test.throws('not cancelled while it is being sent', $$select pg_temp.adm('cancel', '1', '{"reason": "Not owed", "checked": true}')$$, 'being sent right now');
update app.payout set status = 'failed', claimed_at = null where id = pg_temp.id('1');
select test.throws('a cancel says why', $$select pg_temp.adm('cancel', '1', '{"checked": true}')$$, 'Write the reason');
select test.throws('and only after a look in Airwallex', $$select pg_temp.adm('cancel', '1', '{"reason": "Paid another way"}')$$, 'request id payout_wo_1');
select pg_temp.adm('cancel', '1', '{"reason": "Paid another way", "checked": true}');
select test.eq('cancelled with the tick, the look is in the audit log, nothing is open', concat_ws(' ', pg_temp.st('1'), (select (actor = :'adm') || ' ' || (detail ->> 'request_id') from app.audit_log where action = 'payout.airwallex_checked' and subject = pg_temp.id('1')::text), pg_temp.open('1')), 'canceled:payout_wo_1:- true payout_wo_1 none');

-- not approved in Airwallex
select test.eq('told, and the words name buttons that exist', (select title from app.todo where source = 'payout_failed:' || pg_temp.id('2') || ':unpaid' and done_at is null), 'Airwallex did not approve the transfer for WO-2. Approve it there, or cancel it there and then release or cancel it on Payouts to banks.');
select test.throws('not sent again before the transfer is cancelled there', $$select pg_temp.adm('release', '2')$$, 'Cancel the transfer tr_wo_2');
select pg_temp.adm('release', '2', '{"checked": true}');
select test.eq('then it waits for an approval, its To do closed', pg_temp.st('2') || ' ' || pg_temp.open('2'), 'pending:-:- none');
select pg_temp.adm('approve', '2');
select test.eq('and goes under a new request id', (select (c ->> 'recover') || ' ' || right(c ->> 'request_id', 4) from app.payout_awx_claim(pg_temp.id('2')) c), 'false a2_1');
-- the books: owed, then posted as sent; it never went, so a cancel takes both back
select app.ledger_post('shopdue:' || pg_temp.id('4'), 'shop_payout', current_date, 'WO-4', 'Owed', jsonb_build_array(jsonb_build_object('a', '5100', 'cents', 60000), jsonb_build_object('a', '2000', 'party', :'pl', 'cents', -60000)));
select app.ledger_post('shoppay:' || pg_temp.id('4'), 'shop_payout', current_date, 'WO-4', 'Sent', jsonb_build_array(jsonb_build_object('a', '2000', 'party', :'pl', 'cents', 60000), jsonb_build_object('a', '1000', 'cents', -60000)));
select pg_temp.adm('cancel', '4', '{"reason": "Not owed"}');
select test.eq('one Airwallex never had is cancelled without the tick', pg_temp.st('4'), 'canceled:-:-');
select app.ledger_sweep(500), app.ledger_sweep(500);
select test.eq('and the books hold nothing of it', (select string_agg(account_code || ':' || s, ' ' order by account_code) from (select l.account_code, sum(l.debit_cents - l.credit_cents) s from zil.journal j join zil.journal_lines l on l.journal_id = j.id
  where j.source_key like '%:' || pg_temp.id('4') group by 1) x), '1000:0 2000:0 5100:0');

-- the e-Transfer To do of a payee with no verified account
update app.payout_bank set verified_at = null where party_id = :'pl';
insert into app.payout (id, party_id, reference, amount_cents, eligible_at) values (pg_temp.id('5'), :'pl', 'WO-5', 7000, now() - interval '1 hour'), (pg_temp.id('6'), :'pl', 'WO-6', 8000, now() - interval '1 hour');
select app.payouts_manual_todos(500);
select test.eq('asked for by hand, and the To do names the button', pg_temp.open('5') || ' ' || (select title from app.todo where source = 'payout:' || pg_temp.id('5')), 'payout: Pay out $70.00 CAD by e-Transfer for WO-5, then press Paid by e-Transfer on Payouts to banks');
select test.eq('the page has that button on it', (select x ->> 'hand' from wo, jsonb_array_elements(app.door(adm, 'aal2', 'admin_read', 'payout_approvals') -> 'waiting') x where x ->> 'reference' = 'WO-5'), 'true');
select app.door(fin, 'aal2', 'staff_do', 'shop_payout_hold', jsonb_build_object('id', pg_temp.id('5'), 'hold', true, 'reason', 'Look first')) from wo;
select test.eq('on hold: not asked for, and on the page', pg_temp.open('5') || ' ' || pg_temp.seen('5'), 'none held');
select pg_temp.adm('release', '5');
select app.payouts_manual_todos(500);
select test.eq('released: asked for again', pg_temp.st('5') || ' ' || pg_temp.open('5'), 'pending:-:- payout:');
update app.payout set request_id = 'payout_wo_6' where id = pg_temp.id('6');
select test.throws('Paid by e-Transfer refuses one Airwallex may hold', $$select pg_temp.adm('paid', '6')$$, 'does not wait for an e-Transfer');
update app.todo set done_at = now() where source = 'payout:' || pg_temp.id('6');
select test.eq('closing the To do of a tried payout does not mark it sent', pg_temp.st('6'), 'pending:payout_wo_6:-');
select test.throws('Finance cannot say it was paid', format($$select app.door(%L, 'aal2', 'admin_do', 'payout_desk_do', jsonb_build_object('what', 'paid', 'id', pg_temp.id('5')))$$, :'fin'), 'administrators');
select pg_temp.adm('paid', '5');
select test.eq('Paid by e-Transfer records it as sent by hand', pg_temp.st('5') like 'sent:-:manual:%', true);

update app.payout set status = 'canceled' where party_id = :'pl' and status <> 'canceled';
select app.payout_awx_fit('{"ids": []}');
delete from app.todo where source like '%:00000000-0000-4000-8000-0000001040a%';
update app.payout_switch set on_ = :'sw' where one;
delete from app.payout where party_id = :'pl';
delete from app.payout_bank where party_id = :'pl';
