-- 0216 (REQ-150): e-Transfers on the orders of this site. The matching rules themselves are tested in the kit (54_bank_receipts.sql).
select test.suite('e-transfer match');
create temp table keep_et as select key, value from zil.settings;
create function pg_temp.say(p_key text, p jsonb) returns void language sql as $$ update zil.settings set value = value || p where key = p_key $$;
select pg_temp.say('invoice', '{"etransfer_email": "pay@example.test"}'), pg_temp.say('proof', '{"required_before_production": true}'), test.mk_staff('Etta Bank', 'finance'), test.mk_staff('Solo Bank', 'sales'), test.mk_staff('Opal Bank', 'admin', true), test.mk_staff('Prod Bank', 'production');
create function pg_temp.ord(p_name text, p_mail text, n integer) returns uuid language sql as $$
  select (app.order_create(jsonb_build_object('name', p_name, 'email', p_mail || '@example.test', 'speed_tier', 'standard', 'shipping_address', '{"line1":"9 Pay St","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', (select id from zil.products where sanmar_style = 'PC61'), 'color', 'White', 'sizes', jsonb_build_object('M', n), 'quantity', n, 'print_method', 'dtg', 'locations', '["front"]'::jsonb, 'specs', '{"print_size":"medium"}'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 1500 * n)))) ->> 'id')::uuid $$;
create function pg_temp.o(k uuid) returns zil.orders language sql as $$ select x from zil.orders x where id = k $$;
create function pg_temp.due(k uuid) returns integer language sql as $$ select app.order_due(x)::integer from zil.orders x where id = k $$;
create function pg_temp.dol(c bigint) returns text language sql as $$ select (c / 100.0)::numeric(12, 2)::text $$;
create function pg_temp.fin(p_do text, p jsonb, p_who text default 'Etta Bank') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', 'staff_do', p_do, p) $$;
create function pg_temp.pay(k uuid, c bigint, p_ref text, p jsonb default '{}') returns jsonb language sql as $$ select pg_temp.fin('order_payment', jsonb_build_object('id', k, 'do', 'payment', 'accepted', 'on', 'amount', pg_temp.dol(c), 'reference', p_ref) || p) $$;
create function pg_temp.take(p_ref text, c bigint, p_from text, p_memo text, p_bank text, p jsonb default '{}') returns text language sql as $$
  select app.bank_receipt_take(jsonb_build_object('ref', p_ref, 'amount_cents', c, 'sender_name', p_from, 'memo', p_memo, 'bank_reference', p_bank, 'sent_at', now(), 'verified', true, 'deposited', true) || p) $$;
create function pg_temp.acc(p_ref text, k uuid) returns text language sql as $$ select pg_temp.fin('bank_receipt_settle', jsonb_build_object('id', (select id from app.bank_receipt where ref = p_ref), 'do', 'record', 'item', 'order:' || k)) ->> 'ok' $$;
create function pg_temp.pid(p_ref text) returns uuid language sql as $$ select id from zil.payments where stripe_ref = 'etransfer:' || p_ref $$;
create function pg_temp.mails(k uuid, p_template text) returns integer language sql as $$ select count(*)::integer from zil.email_jobs where template = p_template and vars ->> 'order_number' = (select number from zil.orders where id = k) $$;
create temp table s as select pg_temp.ord('Tara Vance', 'et1', 4) a, pg_temp.ord('Omar Quill', 'et2', 5) b, pg_temp.ord('Ines Roth', 'et3', 6) c, pg_temp.ord('Hugo Lamb', 'et4', 7) d, pg_temp.ord('Mia Stone', 'et5', 8) e, pg_temp.ord('Mia Stone', 'et5', 9) e2;

-- 1. the bank's email
select test.ok('nothing switches it on', to_regprocedure('app.bank_receipt_switch(boolean, uuid)') is null and to_regclass('app.bank_receipt_setting') is null);
select test.eq('a proven email with the number and the exact amount waits for a person', pg_temp.take('et-1', pg_temp.due(a), 'Tara Vance', (pg_temp.o(a)).number, 'ETZIL001'), 'new') from s;
update app.bank_receipt set received_at = now() - interval '30 minutes' where ref = 'et-1';
select app.bank_receipt_tick();
select test.ok('as one To do of Finance that opens Money', (select count(*) = 1 and bool_and(role = 'finance' and url = '/staff/money?on=' || split_part(source, ':', 2) and kind = 'money') from app.todo where source = 'bank_receipt:' || (select id from app.bank_receipt where ref = 'et-1') and done_at is null));
select test.ok('with the order it is for', (select app.door(test.id('staff:Etta Bank'), 'aal2', 'staff_read', 'bank_receipts', '{}') #>> '{waiting,0,number}' = (pg_temp.o(a)).number from s));
select test.throws('Sales does not read it', $$ select app.door(test.id('staff:Solo Bank'), 'aal2', 'staff_read', 'bank_receipts', '{}') $$, 'You do not have access.');
select app.bank_receipt_tick();
select test.eq('looked at again and again, the order is not paid', (select (pg_temp.o(a)).status || ' ' || (pg_temp.o(a)).paid_cents from s), 'new 0');
select test.throws('the database records no e-Transfer without a person', format($$ select app._bank_record('order:%s', 1000, app.today(), 'ETZIL999', null) $$, a), 'A person accepts each e-Transfer') from s;
select test.throws('and has no name for it', $$ update app.bank_receipt set how = 'by itself' where ref = 'et-1' $$, 'bank_receipt_how_check');
select test.throws('the same money typed by hand under another reference stops at the email that waits', format($$ select pg_temp.pay(%L, %s, 'OTHER-REF-1') $$, a, pg_temp.due(a)), 'waits on Money. Record it there.') from s;
select test.throws('no "it did not work" while an email that may be for the order waits', format($$ select pg_temp.fin('order_etransfer_declined', jsonb_build_object('id', %L, 'reason', 'The answer was wrong')) $$, a), 'Settle that one first') from s;
select pg_temp.fin('bank_receipt_settle', jsonb_build_object('id', (select id from app.bank_receipt where ref = 'et-1'), 'do', 'record', 'item', 'order:' || a)) from s;
select test.eq('a person records it: the order is paid', (select (pg_temp.o(a)).status || ' ' || pg_temp.due(a) from s), 'paid 0');
select test.eq('one receipt that says how it came', (select string_agg(vars ->> 'method', ',') from zil.email_jobs, s where template = 'customer_payment_receipt' and vars ->> 'order_number' = (pg_temp.o(s.a)).number), 'Interac e-Transfer');
select test.ok('its To do is closed', not exists (select 1 from app.todo where source = 'bank_receipt:' || (select id from app.bank_receipt where ref = 'et-1') and done_at is null));

select test.eq('the number and the exact amount: only a suggestion', pg_temp.take('et-2', pg_temp.due(b), 'Someone Else', 'order ' || replace((pg_temp.o(b)).number, '-', ' '), 'ETZIL002'), 'new') from s;
select test.eq('which names the order', (select w ->> 'number' from jsonb_array_elements(app.door(test.id('staff:Etta Bank'), 'aal2', 'staff_read', 'bank_receipts', '{}') -> 'waiting') w where w ->> 'bank_reference' = 'ETZIL002'), (select (pg_temp.o(b)).number from s));
select pg_temp.acc('et-2', b) from s;
select test.eq('the same email again: nothing', pg_temp.take('et-2', 9500, 'Someone Else', 'x', 'ETZIL002'), 'repeat');
select test.eq('the exact amount tells two open orders of one person apart', pg_temp.take('et-3', pg_temp.due(e), 'Mia Stone', null, 'ETZIL003'), 'new') from s;
select test.ok('and the right one is named', (select w ->> 'item' = 'order:' || e from s, jsonb_array_elements(app.door(test.id('staff:Etta Bank'), 'aal2', 'staff_read', 'bank_receipts', '{}') -> 'waiting') w where w ->> 'bank_reference' = 'ETZIL003'));
select pg_temp.acc('et-3', e) from s;
select test.eq('a forged email waits too', pg_temp.take('et-4', pg_temp.due(c), 'Ines Roth', (pg_temp.o(c)).number, 'ETZIL004', '{"verified": false}'), 'new') from s;
select test.eq('more than is owed: a person', pg_temp.take('et-5', pg_temp.due(d) + 500, 'Hugo Lamb', (pg_temp.o(d)).number, 'ETZIL005'), 'new') from s;
select test.eq('the security answer in a message is no order number', app._mail_numbers('Z1234567 and ZAB12345'), '{}'::text[]);
select pg_temp.fin('bank_receipt_settle', jsonb_build_object('id', id, 'do', 'ignore', 'note', 'Test only')) from app.bank_receipt where ref in ('et-4', 'et-5');

-- 2. a part, by hand, twice the same only when Finance says so
select pg_temp.take('et-6', 2000, 'Nobody', (pg_temp.o(d)).number, 'ETZIL006') from s;
select pg_temp.acc('et-6', d) from s;
select test.eq('a part with the number: recorded', (select (pg_temp.o(d)).paid_cents::integer from s), 2000);
select test.eq('a part gets a receipt with what is left', (select string_agg(concat_ws(' ', vars ->> 'received', vars ->> 'left'), ',') from zil.email_jobs, s where template = 'customer_payment_receipt' and vars ->> 'order_number' = (pg_temp.o(s.d)).number), '$20.00 ' || (select app.money(pg_temp.due(d)) from s));
select test.throws('the same amount by hand is refused', format($$ select pg_temp.pay(%L, 2000, 'HAND-D1') $$, d), 'An e-Transfer of $20.00 is on this order already, from its bank email. If this is another one, tick "Record it anyway".') from s;
select pg_temp.pay(d, 2000, 'HAND-D1', '{"anyway": "on"}') from s;
select test.eq('with the tick it is another one', (select (pg_temp.o(d)).paid_cents::integer from s), 4000);

-- 3. it did not work
select app.order_etransfer_sent((pg_temp.o(d)).token) from s;
select test.ok('the customer said it was sent', (select app.order_said_sent(pg_temp.o(d)) from s));
select test.throws('Sales does not decline', format($$ select pg_temp.fin('order_etransfer_declined', jsonb_build_object('id', %L, 'reason', 'The answer was wrong'), 'Solo Bank') $$, d), 'This is for Finance and Admin.') from s;
select test.throws('no reason, no email', format($$ select pg_temp.fin('order_etransfer_declined', jsonb_build_object('id', %L, 'reason', 'no')) $$, d), 'Say what went wrong. The customer reads it.') from s;
select test.throws('no address of somebody else', format($$ select pg_temp.fin('order_etransfer_declined', jsonb_build_object('id', %L, 'reason', 'Write to other@else.example')) $$, d), 'a message carries no address of somebody else') from s;
select pg_temp.fin('order_etransfer_declined', jsonb_build_object('id', d, 'reason', 'The security answer was wrong for et4@example.test.')) from s;
select test.ok('the customer reads why and what is open', exists (select 1 from zil.email_jobs, s where template = 'customer_etransfer_declined' and vars ->> 'reason' like 'The security answer%' and vars ->> 'amount' = app.money(pg_temp.due(s.d))));
select test.ok('it is not "sent" any more, its To do is closed, and it can be said again', (select not app.order_said_sent(pg_temp.o(d)) and app.order_progress((pg_temp.o(d)).token) ->> 'etransfer_sent_at' is null from s) and not exists (select 1 from app.todo, s where source = 'etransfer_in:' || s.d and done_at is null));
select test.throws('not twice in ten minutes', format($$ select pg_temp.fin('order_etransfer_declined', jsonb_build_object('id', %L, 'reason', 'The security answer was wrong')) $$, d), 'Wait ten minutes') from s;
select app.order_etransfer_sent((pg_temp.o(d)).token) from s;
select test.ok('said again', (select app.order_said_sent(pg_temp.o(d)) from s));
select test.throws('a paid order has nothing to send again', format($$ select pg_temp.fin('order_etransfer_declined', jsonb_build_object('id', %L, 'reason', 'The answer was wrong')) $$, a), 'Nothing is open on this order') from s;

-- 4. taken back: owes again, and waits
select test.throws('Sales does not take it back', format($$ select pg_temp.fin('order_payment_fix', jsonb_build_object('id', %L, 'payment_id', %L, 'reason', 'Wrong order'), 'Solo Bank') $$, a, pg_temp.pid('ETZIL001')), 'This is for Finance and Admin.') from s;
select test.throws('a reason is needed', format($$ select pg_temp.fin('order_payment_fix', jsonb_build_object('id', %L, 'payment_id', %L)) $$, a, pg_temp.pid('ETZIL001')), 'Say why it is put right.') from s;
select test.throws('the amount of a bank email stays', format($$ select pg_temp.fin('order_payment_fix', jsonb_build_object('id', %L, 'payment_id', %L, 'reason', 'Wrong amount', 'amount', '5.00')) $$, a, pg_temp.pid('ETZIL001')), 'comes from the bank''s own email') from s;
select test.throws('an order nobody knows', format($$ select pg_temp.fin('order_payment_fix', jsonb_build_object('id', %L, 'payment_id', %L, 'reason', 'Wrong order', 'to', 'Z-999999')) $$, a, pg_temp.pid('ETZIL001')), 'There is no order Z-999999.') from s;
select app.ledger_sweep();
create temp table books as select coalesce(sum(debit_cents - credit_cents), 0) v from zil.journal_lines where account_code = '1010';
create temp table y as select pg_temp.pid('ETZIL001') id, (pg_temp.o(a)).paid_cents c from s;
update zil.orders set created_at = now() - interval '40 days' where id = (select a from s);
update zil.blank_purchase_orders set status = 'draft', sent_at = null where job_id in (select id from zil.fulfilment_jobs where order_id = (select a from s));
select pg_temp.fin('order_payment_fix', jsonb_build_object('id', a, 'payment_id', (select id from y), 'reason', 'It was for somebody else')) from s;
select test.eq('it owes all of it again, from today', (select pg_temp.due(a) || ' ' || (app.order_owed_since(pg_temp.o(a)) > now() - interval '1 minute') from s), (select c || ' true' from y));
select test.ok('the row stays, with who, when and why, and the bank email stays closed', (select kind = 'taken_back' and back_ref = 'etransfer:ETZIL001' and back_why = 'It was for somebody else' and back_by = test.id('staff:Etta Bank') from zil.payments where id = (select id from y)) and (select status from app.bank_receipt where ref = 'et-1') = 'ignored');
select test.ok('every page reads it as waiting for the payment', (select app.order_held(pg_temp.o(a)) and (app.order_progress((pg_temp.o(a)).token) ->> 'held')::boolean and app.order_progress((pg_temp.o(a)).token) ->> 'paid_at' is null and app.order_unpaid(pg_temp.o(a)) from s));
select test.eq('the customer hears it once, with what is open and without our reason', (select string_agg(concat_ws(' ', vars ->> 'removed', vars ->> 'left', vars ->> 'waits', position('somebody else' in vars::text)), ',') from zil.email_jobs, s where template = 'customer_payment_corrected' and vars ->> 'order_number' = (pg_temp.o(s.a)).number), (select app.money(c) || ' ' || app.money(c) || ' true 0' from y));
select test.ok('nothing is flagged: no work began', not exists (select 1 from app.todo, s where source = 'payment_back:' || s.a));
select pg_temp.fin('proof_add', jsonb_build_object('order_id', a, 'storage_key', 'proofs/2026/11/44444444-4444-4444-8444-444444444444.png', 'sha256', repeat('a', 64), 'bytes', 1200, 'content_type', 'image/png', 'filename', 'proof-1.png'), 'Prod Bank') from s;
update zil.order_proofs set status = 'approved' where order_id = (select a from s);
select test.throws('staff cannot start it', format($$ select app.order_status_set(%L, 'in_production', %L) $$, a, test.id('staff:Prod Bank')), 'a payment was taken back. It goes into production when the rest is in.') from s;
select test.throws('no line goes to a print shop', format($$ select app.job_route((select id from zil.order_items where order_id = %L)) $$, a), 'Nothing goes to a print shop until the rest is in.') from s;
select test.throws('no blanks are ordered', format($$ select app.po_send((select p.id from zil.blank_purchase_orders p join zil.fulfilment_jobs f on f.id = p.job_id where f.order_id = %L and p.status = 'draft' limit 1)) $$, a), 'The blanks are ordered when the rest is in.') from s
  where exists (select 1 from zil.blank_purchase_orders p join zil.fulfilment_jobs f on f.id = p.job_id where f.order_id = s.a and p.status = 'draft');
select test.ok('no agent is told that it can go into production', not exists (select 1 from app._agent_work('production') w, s where w.ref = 'order:' || s.a || '@production'));
select app.ledger_sweep();
select test.eq('the books turn it round', (select sum(debit_cents - credit_cents) from zil.journal_lines where account_code = '1010') - (select v from books), (select -c from y));
select test.eq('a second look posts nothing more', (select count(*)::integer from zil.journal, y where source_key = 'payback:' || y.id), 1);
select test.ok('the month counts it as never paid', not exists (select 1 from jsonb_array_elements(app.statement_lines(date_trunc('month', app.today())::date) -> 'lines') l where l ->> 'label' like 'Payments of earlier%'));
update zil.payments set at = at - interval '40 days' where id = (select id from y);
select test.eq('from an earlier month it comes off in this one', (select (l ->> 'cents')::bigint from jsonb_array_elements(app.statement_lines(date_trunc('month', app.today())::date) -> 'lines') l where l ->> 'label' = 'Payments of earlier months taken back'), (select c from y));
-- the rest comes in
update zil.orders set payment_back_at = now() - interval '3 days', expected_from = current_date + 9, expected_to = current_date + 12 where id = (select a from s);
create temp table was as select expected_to from zil.orders where id = (select a from s);
select pg_temp.pay(a, 1000, 'HAND-A1') from s;
select test.eq('a part does not start it', (select (pg_temp.o(a)).status from s), 'paid');
select pg_temp.pay(a, pg_temp.due(a), 'HAND-A2') from s;
select test.eq('all of it in: the approved proof starts production, and the waiting days come on top', (select (pg_temp.o(a)).status || ' ' || ((pg_temp.o(a)).expected_to - (select expected_to from was)) || ' ' || ((pg_temp.o(a)).payment_back_at is null) from s), 'in_production 3 true');

-- 5. one in production is only flagged
select pg_temp.fin('order_payment_fix', jsonb_build_object('id', a, 'payment_id', pg_temp.pid('HAND-A2'), 'reason', 'The bank took it back')) from s;
select test.eq('it goes on', (select (pg_temp.o(a)).status || ' ' || app.order_held(pg_temp.o(a)) from s), 'in_production false');
select test.ok('Production gets one To do with what is open', (select count(*) = 1 and bool_and(t.role = 'production' and t.title = 'In production: ' || (pg_temp.o(s.a)).number || ', and ' || app.money(pg_temp.due(s.a)) || ' is open again') from app.todo t, s where t.source = 'payment_back:' || s.a and t.done_at is null group by s.a));
select pg_temp.pay(a, pg_temp.due(a), 'HAND-A3') from s;
select test.ok('paid again: the To do is done', not exists (select 1 from app.todo, s where source = 'payment_back:' || s.a and done_at is null));

-- 6. moved, and a typing mistake
update zil.order_events set at = at - interval '1 minute' where order_id = (select d from s);
select pg_temp.fin('order_payment_fix', jsonb_build_object('id', d, 'payment_id', pg_temp.pid('ETZIL006'), 'reason', 'It was for the other order', 'to', lower((pg_temp.o(c)).number))) from s;
select test.eq('moved: one order less, the other more', (select (pg_temp.o(d)).paid_cents || ' ' || (pg_temp.o(c)).paid_cents from s), '2000 2000');
select test.ok('the bank email and the known payer move too', (select b.item = 'order:' || s.c and b.payer_of = app._bank_name('Ines Roth') and b.payment_ref = pg_temp.pid('ETZIL006')::text and b.status = 'recorded' from app.bank_receipt b, s where b.ref = 'et-6'));
select test.ok('the customer of the first order does not read the other order', not exists (select 1 from zil.email_jobs, s where template = 'customer_payment_corrected' and vars ->> 'order_number' = (pg_temp.o(s.d)).number and vars::text like '%' || (pg_temp.o(s.c)).number || '%'));
select pg_temp.fin('order_payment_fix', jsonb_build_object('id', d, 'payment_id', pg_temp.pid('HAND-D1'), 'reason', 'A zero too many', 'amount', '2.00')) from s;
select test.eq('the right amount under the same reference', (select (pg_temp.o(d)).paid_cents || ' ' || (select amount_cents from zil.payments where stripe_ref = 'etransfer:HAND-D1') from s), '200 200');
select test.throws('never more than is owed', format($$ select pg_temp.fin('order_payment_fix', jsonb_build_object('id', %L, 'payment_id', %L, 'reason', 'Wrong amount', 'amount', '99999')) $$, d, pg_temp.pid('HAND-D1')), 'The order owes') from s;
select test.eq('refused as a whole: the payment is still there', (select (pg_temp.o(d)).paid_cents::integer from s), 200);
select test.throws('a payment taken back is not taken back again', format($$ select pg_temp.fin('order_payment_fix', jsonb_build_object('id', %L, 'payment_id', %L, 'reason', 'Once more')) $$, a, (select id from y)), 'Only an e-Transfer that is on the order now') from s;
select test.ok('each order ties to its payments', not exists (select 1 from s, zil.orders x where x.id in (s.a, s.b, s.c, s.d, s.e) and x.paid_cents <> (select coalesce(sum(amount_cents) filter (where kind = 'payment'), 0) from zil.payments where order_id = x.id)));

-- 7. money sent back stays sent back, and a closed order is closed
select pg_temp.fin('order_payment', jsonb_build_object('id', b, 'do', 'refund', 'amount', '5.00', 'reference', 'BACK-1')) from s;
select test.throws('a payment partly sent back is not taken back', format($$ select pg_temp.fin('order_payment_fix', jsonb_build_object('id', %L, 'payment_id', %L, 'reason', 'Wrong order')) $$, b, pg_temp.pid('ETZIL002')), 'Part of this money was sent back') from s;
select app.order_cancel_unpaid((pg_temp.o(e2)).token) from s;
select test.throws('a closed order has nothing to decline', format($$ select pg_temp.fin('order_etransfer_declined', jsonb_build_object('id', %L, 'reason', 'The answer was wrong')) $$, e2), 'Nothing is open on this order') from s;
select test.ok('the new functions are for the server only', not exists (select 1 from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('order_money_in', 'order_held', 'order_sent_base', 'order_hold_over', 'order_payment_fix', 'order_etransfer_declined', 'bank_receipt_take', 'bank_receipt_settle', '_bank_may') and (has_function_privilege('anon', p.oid, 'execute') or has_function_privilege('authenticated', p.oid, 'execute'))));
-- 8. the receipt of the last part says that part; a right amount on the same order is told once, and not also as a receipt
create function pg_temp.receipts(k uuid) returns text language sql as $$ select coalesce(string_agg(vars ->> 'received', ',' order by created_at, id), 'none') from zil.email_jobs where template = 'customer_payment_receipt' and vars ->> 'order_number' = (select number from zil.orders where id = k) $$;
create temp table n as select pg_temp.ord('Lena Part', 'et8', 6) a, pg_temp.ord('Lena Part', 'et8', 7) b, pg_temp.ord('Pia Hold', 'et9', 8) h, pg_temp.ord('Cora Stop', 'et10', 9) x, pg_temp.ord('Cora Stop', 'et10', 10) y;
select pg_temp.pay(a, 3000, 'PART-1') from n;
update zil.email_jobs set created_at = created_at - interval '1 minute' where template = 'customer_payment_receipt';
select pg_temp.pay(a, pg_temp.due(a), 'PART-2') from n;
select test.eq('each receipt says its own part', (select pg_temp.receipts(a) from n), (select '$30.00,' || app.money((pg_temp.o(a)).total_cents - 3000) from n));
select pg_temp.pay(b, 9000, 'TYPO-1') from n;
select pg_temp.fin('order_payment_fix', jsonb_build_object('id', b, 'payment_id', pg_temp.pid('TYPO-1'), 'reason', 'Typed wrong', 'amount', '40.00')) from n;
select test.eq('a right amount sends no second receipt', (select pg_temp.receipts(b) || ' ' || pg_temp.mails(b, 'customer_payment_corrected') from n), '$90.00 1');
select pg_temp.fin('order_payment_fix', jsonb_build_object('id', b, 'payment_id', pg_temp.pid('TYPO-1'), 'reason', 'Typed wrong', 'amount', pg_temp.dol((pg_temp.o(b)).total_cents))) from n;
select test.eq('nor when it pays the order', (select pg_temp.receipts(b) || ' ' || (pg_temp.o(b)).status || ' ' || pg_temp.mails(b, 'customer_order_confirmed') from n), '$90.00 paid 1');

-- 9. two open orders with one code: the code and its price go along with the payment
insert into zil.promo_codes (code, amount_cents, expires_at) values ('ZMOVE001', 1000, now() + interval '9 days'), ('ZMOVE002', 1000, now() + interval '9 days');
create function pg_temp.coded(n integer, p_code text) returns uuid language sql as $$
  select (app.order_create(jsonb_build_object('name', 'Cody Two', 'email', 'et11@example.test', 'speed_tier', 'standard', 'promo_code', p_code, 'shipping_address', '{"line1":"9 Pay St","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', (select id from zil.products where sanmar_style = 'PC61'), 'color', 'White', 'sizes', jsonb_build_object('M', n), 'quantity', n, 'print_method', 'dtg', 'locations', '["front"]'::jsonb, 'specs', '{"print_size":"medium"}'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 1500 * n)))) ->> 'id')::uuid $$;
create temp table c as select pg_temp.coded(5, 'ZMOVE001') a, pg_temp.coded(6, 'ZMOVE001') b, pg_temp.coded(7, 'ZMOVE002') d, pg_temp.coded(8, 'ZMOVE002') e;
create temp table c0 as select (pg_temp.o(a)).total_cents a, (pg_temp.o(b)).total_cents b, (pg_temp.o(d)).total_cents d, (pg_temp.o(e)).total_cents e from c;
select pg_temp.pay(a, 5000, 'CODE-1'), pg_temp.pay(d, pg_temp.due(d), 'CODE-2') from c;
select test.ok('the code is on the order with money only', (select (pg_temp.o(c.a)).promo_code = 'ZMOVE001' and (pg_temp.o(c.b)).promo_code is null and (pg_temp.o(c.b)).total_cents > c0.b from c, c0));
select pg_temp.fin('order_payment_fix', jsonb_build_object('id', a, 'payment_id', pg_temp.pid('CODE-1'), 'reason', 'It was for the other one', 'to', (pg_temp.o(b)).number)) from c;
select test.eq('moved: the other order has the code and its old price again', (select concat_ws(' ', (pg_temp.o(c.b)).promo_code, (pg_temp.o(c.b)).total_cents - c0.b, (pg_temp.o(c.b)).paid_cents) from c, c0), 'ZMOVE001 0 5000');
select test.ok('and the first one has neither', (select (pg_temp.o(c.a)).promo_code is null and (pg_temp.o(c.a)).total_cents > c0.a from c, c0) and (select used_order_id from zil.promo_codes where code = 'ZMOVE001') = (select b from c));
select pg_temp.fin('order_payment_fix', jsonb_build_object('id', d, 'payment_id', pg_temp.pid('CODE-2'), 'reason', 'It was for the other one', 'to', (pg_temp.o(e)).number)) from c;
select test.eq('the same when the first one was paid in full', (select concat_ws(' ', (pg_temp.o(c.e)).promo_code, (pg_temp.o(c.e)).total_cents - c0.e, pg_temp.due(c.e) = c0.e - c0.d, coalesce((pg_temp.o(c.d)).promo_code, 'none'), (pg_temp.o(c.d)).total_cents > c0.d) from c, c0), 'ZMOVE002 0 t none t');

-- a move made by mistake is moved back: the code and the old price come back with it
select pg_temp.fin('order_payment_fix', jsonb_build_object('id', e, 'payment_id', pg_temp.pid('CODE-2'), 'reason', 'The first was right', 'to', (pg_temp.o(d)).number)) from c;
select test.eq('moved back: the first order is paid at its old price, with the code', (select concat_ws(' ', (pg_temp.o(c.d)).promo_code, (pg_temp.o(c.d)).total_cents - c0.d, pg_temp.due(c.d), (pg_temp.o(c.d)).payment_back_at is null) from c, c0), 'ZMOVE002 0 0 t');
select test.ok('and the other one has no code', (select (pg_temp.o(c.e)).promo_code is null and (pg_temp.o(c.e)).total_cents > c0.e from c, c0) and (select used_order_id from zil.promo_codes where code = 'ZMOVE002') = (select d from c));

-- 10. a cancelled order lets go of a payment that was never its own, and its refund is not asked for
select pg_temp.pay(x, pg_temp.due(x), 'STOP-1') from n;
select app.order_status_set(x, 'cancelled', test.id('staff:Opal Bank')) from n;
select test.ok('cancelled with money: Finance is asked to send it back', exists (select 1 from app.todo, n where source = 'order_refund:' || n.x and done_at is null));
select test.throws('its amount stays', format($$ select pg_temp.fin('order_payment_fix', jsonb_build_object('id', %L, 'payment_id', %L, 'reason', 'Typed wrong', 'amount', '5.00')) $$, x, pg_temp.pid('STOP-1')), 'This order is cancelled, so its amount stays') from n;
select pg_temp.fin('order_payment_fix', jsonb_build_object('id', x, 'payment_id', pg_temp.pid('STOP-1'), 'reason', 'It was for the other one', 'to', (pg_temp.o(y)).number)) from n where pg_temp.pid('STOP-1') is not null;
select test.eq('moved off it, and the refund To do is done', (select concat_ws(' ', (pg_temp.o(x)).paid_cents, (pg_temp.o(y)).paid_cents > 0, (pg_temp.o(x)).payment_back_at is null, exists (select 1 from app.todo where source = 'order_refund:' || x and done_at is null)) from n), '0 t t f');

create temp table r as select pg_temp.ord('Rex Half', 'et12', 10) k;
select pg_temp.pay(k, 6000, 'HALF-1') from r; select pg_temp.pay(k, pg_temp.due(k), 'HALF-2') from r;
update zil.orders set status = 'in_production' where id = (select k from r);
select app.order_status_set(k, 'cancelled', test.id('staff:Opal Bank')) from r;
create temp table half as select title t0, (pg_temp.o(k)).paid_cents p from app.todo, r where source = 'order_refund:' || r.k and done_at is null;
select pg_temp.fin('order_payment_fix', jsonb_build_object('id', k, 'payment_id', pg_temp.pid('HALF-1'), 'reason', 'The bank returned it')) from r;
select test.eq('cancelled in production: the same share of what is left', (select title from app.todo, r where source = 'order_refund:' || r.k and done_at is null), (select 'Refund ' || app.money(round(round(p * coalesce((app.setting('refunds') ->> 'in_production_pct')::numeric, 50) / 100) * (p - 6000) / p)::bigint) || ' on cancelled order ' || (pg_temp.o(k)).number from half, r));

-- 11. a commission: booked each time it changes, and a partner who was paid is a matter for Finance
insert into zil.partners (code, name, email, commission_pct, portal_sha256) values ('et-ptn', 'Petra Partner', 'petra@example.test', 10, encode(sha256('et-ptn'::bytea), 'hex'));
insert into zil.partner_commissions (partner_id, order_id, base_cents, pct, amount_cents, status) select p.id, n.a, 9000, 10, 900, 'approved' from zil.partners p, n where p.code = 'et-ptn';
select app.ledger_sweep();
create function pg_temp.comm(c bigint) returns void language plpgsql as $$ begin update zil.partner_commissions set amount_cents = c where order_id = (select a from n); perform app.ledger_sweep(); end $$;
select pg_temp.comm(0); select pg_temp.comm(900); select pg_temp.comm(0);
select test.eq('down, up and down again: the books end at nothing', (select sum(l.credit_cents - l.debit_cents)::bigint from zil.journal_lines l where l.account_code = '2300' and l.party_id = (select id from zil.partners where code = 'et-ptn')), 0::bigint);
update zil.partner_commissions set amount_cents = 900, status = 'paid', paid_at = now(), paid_reference = 'PTN-1' where order_id = (select a from n);
select pg_temp.fin('order_payment_fix', jsonb_build_object('id', a, 'payment_id', pg_temp.pid('PART-2'), 'reason', 'The bank returned it')) from n;
select pg_temp.fin('order_payment_fix', jsonb_build_object('id', a, 'payment_id', pg_temp.pid('PART-1'), 'reason', 'The bank returned it')) from n;
select test.eq('Finance reads who was paid too much, and how much', (select string_agg(t.role || ': ' || t.title, '|') from app.todo t, n where t.source = 'partner_back:' || n.a and t.done_at is null), (select 'finance: Petra Partner was paid $9.00 too much for order ' || (pg_temp.o(a)).number from n));

-- 12. while it waits: no late job, nothing on the shop's list, no blanks at the supplier, and "new" for the customer and the hub
select pg_temp.pay(h, pg_temp.due(h), 'HOLD-1') from n;
insert into zil.print_shops (slug, name, status, email) values ('et-press', 'Et Press', 'active', 'et.press@example.test');
delete from zil.fulfilment_jobs where order_id = (select h from n);
insert into zil.fulfilment_jobs (number, order_id, order_item_id, shop_id, quantity, status, ship_due) select 'J-ET1', i.order_id, i.id, (select id from zil.print_shops where slug = 'et-press'), 8, 'blanks_ordered', '2000-01-01' from zil.order_items i where i.order_id = (select h from n);
insert into zil.customers (email, name) values ('et.press@example.test', 'Et Press') on conflict (email) do nothing;
insert into zil.print_shop_members (shop_id, email, role) select id, 'et.press@example.test', 'owner' from zil.print_shops where slug = 'et-press';
update zil.settings set value = value || '{"po_mode": "live", "po_contact": {"name": "Orders Desk", "phone": "4165550111", "email": "orders@example.test"}}' where key = 'sanmar';
insert into zil.blank_purchase_orders (number, job_id, provider_id, ship_to, lines, total_cents, status, sent_at, created_at)
  select 'PO-ET1', id, app.sanmar_provider(), '{}', '[{"qty":8,"provider_sku":"1-1"}]', 4000, 'sent', now(), '2000-01-01' from zil.fulfilment_jobs where number = 'J-ET1';
create temp table looks (at text, late_shop bigint, late_list integer, late_row boolean, agent boolean, po text, mine text, hub text);
create function pg_temp.look(p_at text) returns void language plpgsql as $$
declare m timestamptz := (date_trunc('week', now() at time zone 'America/Toronto') + interval '9 hours') at time zone 'America/Toronto'; v_h uuid := (select h from n); v_po text;
begin
  update zil.blank_purchase_orders set api_tried_at = null where number = 'PO-ET1';
  v_po := app.sanmar_po_next() ->> 'number';
  delete from zil.email_jobs where template = 'shop_job_week'; perform app.shop_week_mail(m);
  insert into looks select p_at, (select (vars ->> 'open')::bigint from zil.email_jobs where template = 'shop_job_week' and to_address = 'et.press@example.test'), (app.fulfilment_list('{}') #>> '{counts,late}')::integer, (select (app.job_staff_json(j) ->> 'late')::boolean from zil.fulfilment_jobs j where number = 'J-ET1'),
    exists (select 1 from app._agent_work('production') w where w::text like '%J-ET1%'), case when v_po = 'PO-ET1' then v_po end,
    (select q ->> 'status' from jsonb_array_elements(app.glance_facts('customer:' || (pg_temp.o(v_h)).customer_id) -> 'orders') q where q ->> 'id' = v_h::text),
    (select q ->> 'status' || '/' || (q ->> 'status_group') from jsonb_array_elements(app.internal_orders(50, null, null, (pg_temp.o(v_h)).customer_id)) q where q ->> 'id' = v_h::text);
end $$;
update app.agent_item set created_at = created_at - interval '2 days' where role = 'production' and source = 'routine';   -- the day's room for routine work is free again
select pg_temp.look('paid');
update zil.payments set at = at - interval '3 days' where stripe_ref = 'etransfer:HOLD-1';
create temp table m0 as select app.internal_money_days(app.today() - 3, app.today() - 3) v, app.internal_money_summary(app.today(), app.today()) t;
create temp table hold as select pg_temp.pid('HOLD-1') id, (pg_temp.o(h)).paid_cents c from n;
select pg_temp.fin('order_payment_fix', jsonb_build_object('id', h, 'payment_id', hold.id, 'reason', 'The bank returned it')) from n, hold;
select pg_temp.look('held');
select test.eq('before', (select concat_ws(' ', late_shop, late_row, agent, po, mine, hub) from looks where at = 'paid'), '1 t t PO-ET1 paid paid/waiting');
select test.eq('while it waits', (select concat_ws(' ', coalesce(late_shop, 0), late_row, agent, coalesce(po, 'none'), mine, hub, late_list - (select late_list from looks where at = 'paid')) from looks where at = 'held'), '0 f f none new new/new -1');
select test.eq('the glance of its shop is empty too', (select (g ->> 'late') || ' ' || jsonb_array_length(g -> 'jobs') from app.glance_facts('customer:' || (select id from zil.customers where email = 'et.press@example.test')) g), '0 0');
select test.eq('the day it was paid stays as it was for the hub', app.internal_money_days(app.today() - 3, app.today() - 3), (select v from m0));
select test.eq('and it comes off on the day it was taken back', (app.internal_money_summary(app.today(), app.today()) ->> 'gross_cents')::bigint - (select (t ->> 'gross_cents')::bigint from m0), (select -c from hold));


update zil.settings t set value = k.value from keep_et k where k.key = t.key and t.value <> k.value;
