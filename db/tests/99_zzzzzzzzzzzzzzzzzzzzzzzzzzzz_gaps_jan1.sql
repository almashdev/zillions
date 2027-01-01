-- 0226 (REQ-150): money above an order, refunds of a part, emails on the record, and charges of print shops with a number.
select test.suite('gaps jan1');
create temp table keep_gj as select key, value from zil.settings;
select test.mk_staff('Gwen Money', 'finance'), test.mk_staff('Sol Sales', 'sales'), test.mk_staff('Saba Sales', 'sales'), test.mk_staff('Pru Prod', 'production');
update zil.settings set value = value || '{"etransfer_email": "pay@example.test"}' where key = 'invoice';
update zil.settings set value = value || '{"required_before_production": true}' where key = 'proof';
create function pg_temp.ord(p_name text, p_mail text, n integer) returns uuid language sql as $$
  select (app.order_create(jsonb_build_object('name', p_name, 'email', p_mail || '@example.test', 'speed_tier', 'standard', 'shipping_address', '{"line1":"9 Pay St","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', (select id from zil.products where sanmar_style = 'PC61'), 'color', 'White', 'sizes', jsonb_build_object('M', n), 'quantity', n, 'print_method', 'dtg', 'locations', '["front"]'::jsonb, 'specs', '{"print_size":"medium"}'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 1500 * n)))) ->> 'id')::uuid $$;
create function pg_temp.o(k uuid) returns zil.orders language sql as $$ select x from zil.orders x where id = k $$;
create function pg_temp.due(k uuid) returns bigint language sql as $$ select app.order_due(x) from zil.orders x where id = k $$;
create function pg_temp.dol(c bigint) returns text language sql as $$ select (c / 100.0)::numeric(12, 2)::text $$;
create function pg_temp.fin(p_do text, p jsonb, p_who text default 'Gwen Money', p_tier text default 'staff_do') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_tier, p_do, p) $$;
create function pg_temp.pay(k uuid, c bigint, p_ref text, p jsonb default '{}') returns jsonb language sql as $$ select pg_temp.fin('order_payment', jsonb_build_object('id', k, 'do', 'payment', 'accepted', 'on', 'amount', pg_temp.dol(c), 'reference', p_ref) || p) $$;
create function pg_temp.x(p_ref text) returns zil.extra_payments language sql as $$ select x from zil.extra_payments x where stripe_ref = 'etransfer:' || p_ref $$;
create function pg_temp.act(p_ref text, p jsonb, p_who text default 'Gwen Money') returns jsonb language sql as $$ select pg_temp.fin('extra_payment_act', jsonb_build_object('extra', (pg_temp.x(p_ref)).id) || p, p_who) $$;
create function pg_temp.todo(p_ref text) returns text language sql as $$ select string_agg(title || ' | ' || role || ' | ' || case when done_at is null then 'open' else 'done' end, ' & ') from app.todo where source = 'extra_payment:' || (pg_temp.x(p_ref)).id $$;
create function pg_temp.mails(k uuid) returns text language sql as $$ select coalesce(string_agg(concat_ws(' ', vars ->> 'refunded', vars ->> 'method', 'over ' || (vars ->> 'over'), 'left ' || (vars ->> 'left')), ', ' order by created_at, vars ->> 'refunded'), 'none') from zil.email_jobs where template = 'customer_payment_refunded' and vars ->> 'order_number' = (pg_temp.o(k)).number $$;
create temp table s as select pg_temp.ord('Ola Twice', 'gj1', 4) a, pg_temp.ord('Ola Twice', 'gj1', 10) b, pg_temp.ord('Rex Other', 'gj2', 5) c, pg_temp.ord('Cy Gone', 'gj3', 4) d, pg_temp.ord('Pat Part', 'gj4', 6) e;
create temp table n as select (pg_temp.o(a)).number a, (pg_temp.o(b)).number b, (pg_temp.o(c)).number c, (pg_temp.o(d)).number d, pg_temp.due(a) due_a, pg_temp.due(b) due_b from s;

-- 1. more than the order owes: $50.00 above
select test.throws('without the tick nothing above the order is taken', format($$ select pg_temp.pay(%L, %s, 'GJOVER01') $$, a, pg_temp.due(a) + 5000), 'Record that amount and send the rest back.') from s;
select test.eq('and nothing was written', (select (pg_temp.o(a)).status || ' ' || (pg_temp.o(a)).paid_cents || ' ' || (select count(*) from zil.extra_payments where order_id = a) from s), 'new 0 0');
select test.throws('the tick alone is no money: a person accepted it first', format($$ select pg_temp.pay(%L, %s, 'GJOVER01', '{"over": "on", "accepted": ""}') $$, a, pg_temp.due(a) + 5000), 'Accept the e-Transfer first.') from s;
select app.bank_receipt_take(jsonb_build_object('ref', 'gj-1', 'amount_cents', pg_temp.due(a) + 5000, 'sender_name', 'Ola Twice', 'memo', (pg_temp.o(a)).number, 'bank_reference', 'GJOVER01', 'sent_at', now(), 'verified', true, 'deposited', true)) from s;
select pg_temp.pay(a, pg_temp.due(a) + 5000, 'GJOVER01', '{"over": "on"}') from s;
select test.eq('the order is paid with its own amount, the rest is apart', (select (pg_temp.o(a)).status || ' ' || ((pg_temp.o(a)).paid_cents = (pg_temp.o(a)).total_cents) || ' ' || (pg_temp.x('GJOVER01')).amount_cents from s), 'paid true 5000');
select test.eq('one To do for Finance with the order and the amount', pg_temp.todo('GJOVER01'), (select 'Too much came in on ' || a || ': give back $50.00 or credit it | finance | open' from n));
select test.ok('it opens the payment part of the order', (select bool_and(url = '/staff/orders/' || s.a || '#payment') from app.todo, s where source = 'extra_payment:' || (pg_temp.x('GJOVER01')).id));
select test.eq('the bank''s email about all of it is settled too', (select status || ' ' || how from app.bank_receipt where ref = 'gj-1'), 'recorded recorded before');
select test.throws('the same reference again', format($$ select pg_temp.pay(%L, 1000, 'gj over01', '{"over": "on"}') $$, s.c), 'That e-Transfer is already recorded on order ' || n.a) from s, n;

-- 2. the whole amount again: paid twice
select test.throws('a second e-Transfer on a paid order needs the tick', format($$ select pg_temp.pay(%L, 3000, 'GJTWICE1') $$, a), 'This order is already paid.') from s;
select pg_temp.pay(a, 3000, 'GJTWICE1', '{"over": "on"}') from s;
select test.eq('paid twice says so', pg_temp.todo('GJTWICE1'), (select 'Paid twice on ' || a || ': give back $30.00 or credit it | finance | open' from n));
select test.ok('the order did not change', (select (pg_temp.o(a)).paid_cents = (pg_temp.o(a)).total_cents and (pg_temp.o(a)).status = 'paid' from s));
select test.eq('the order page lists both', (select jsonb_array_length(pg_temp.fin('order', jsonb_build_object('id', a), 'Gwen Money', 'staff_read') -> 'extra_payments') from s), 2);
select app.order_status_set((select d from s), 'cancelled', test.id('staff:Pru Prod'));
select pg_temp.pay(d, 2000, 'GJGONE01', '{"over": "on"}') from s;
select test.eq('money for a cancelled order never pays it', (select (pg_temp.o(d)).status || ' ' || (pg_temp.o(d)).paid_cents from s), 'cancelled 0');
select test.eq('and its To do says cancelled', pg_temp.todo('GJGONE01'), (select 'Paid on cancelled order ' || d || ': give back $20.00 or credit it | finance | open' from n));
-- one way in for a person only
select test.throws('no extra money without a person', format($$ select app.payment_over(pg_temp.o(%L), 'etransfer:NOBODY1', 100, 'double', null) $$, a), 'A person accepts each e-Transfer') from s;

-- 3. it goes back, or on another order: $20.00 back and $30.00 credited makes the $50.00
select test.throws('Sales does not settle it', $$ select pg_temp.act('GJOVER01', '{"do": "back", "reference": "GJOUT001", "sent": "on"}', 'Sol Sales') $$, 'This is for Finance and Admin.');
select test.throws('not before it was sent', $$ select pg_temp.act('GJOVER01', '{"do": "back", "amount": "20", "reference": "GJOUT001"}') $$, 'Send it from the bank first.');
select test.throws('never more than is left', $$ select pg_temp.act('GJOVER01', '{"do": "back", "amount": "50.01", "reference": "GJOUT001", "sent": "on"}') $$, 'At most $50.00 of it is left to give back.');
select pg_temp.act('GJOVER01', '{"do": "back", "amount": "20", "reference": "GJOUT001", "sent": "on"}');
select test.eq('a part went back: the To do names the rest', pg_temp.todo('GJOVER01'), (select 'Too much came in on ' || a || ': give back $30.00 or credit it | finance | open' from n));
select test.throws('the same transfer is not recorded twice', $$ select pg_temp.act('GJOVER01', '{"do": "back", "amount": "20", "reference": "gjout001", "sent": "on"}') $$, 'already recorded as sent back');
select test.throws('nor as a refund of the order', format($$ select pg_temp.fin('order_payment', jsonb_build_object('id', %L, 'do', 'refund', 'amount', '20', 'reference', 'GJOUT001')) $$, s.a), 'already recorded on order ' || n.a) from s, n;
select test.throws('never on the order of somebody else', format($$ select pg_temp.act('GJOVER01', '{"do": "credit", "to": "%s"}') $$, c), 'belongs to another customer.') from n;
select pg_temp.act('GJOVER01', jsonb_build_object('do', 'credit', 'to', lower(replace(b, '-', ' ')))) from n;
select test.eq('credited: the other order has a part, and owes the rest', (select (pg_temp.o(s.b)).paid_cents || ' ' || (n.due_b - pg_temp.due(s.b)) from s, n), '3000 3000');
select test.eq('nothing is left, so the To do closes', right(pg_temp.todo('GJOVER01'), 4), 'done');
-- a credit that is taken back would leave the money on no list
create temp table cr as select y.id, n.a from zil.payments y, s, n where y.order_id = s.b and y.stripe_ref = 'etransfer:GJOVER01-CREDIT1';
select test.throws('a credit is not ' || w, format($$ select pg_temp.fin('order_payment_fix', jsonb_build_object('id', %L, 'payment_id', %L, 'reason', 'Put on the wrong order') || %L) $$, s.b, cr.id, f), 'This money was credited from order ' || cr.a || ', where it was more than that order owed, so it stays here.')
  from s, cr, n, lateral (values ('taken back', '{}'::jsonb), ('changed', '{"amount": "10"}'), ('moved', jsonb_build_object('to', n.a))) v(w, f);
select test.eq('so the order and the list still agree', (select (pg_temp.o(s.b)).paid_cents || ' ' || (pg_temp.x('GJOVER01')).returned_cents from s), '3000 5000');
select test.eq('the page says where it came from', (select string_agg(y ->> 'credit_from', ',') from s, jsonb_array_elements(pg_temp.fin('order', jsonb_build_object('id', s.b), 'Gwen Money', 'staff_read') -> 'payments') y), (select a from n));
select test.throws('and nothing more can be taken', $$ select pg_temp.act('GJOVER01', '{"do": "back", "reference": "GJOUT002", "sent": "on"}') $$, 'Nothing of this payment is left here.');
select test.throws('a closed order takes no credit', format($$ select pg_temp.act('GJTWICE1', '{"do": "credit", "to": "%s"}') $$, a), 'owes nothing now.') from n;
select test.eq('the customer hears what was sent back, not the credit', (select pg_temp.mails(a) from s), '$20.00 etransfer over true');
select app.ledger_sweep(100000);
select test.eq('in the books: in the bank, 50 in and 50 out, nothing owed', (select string_agg(l.account_code || ' ' || (l.debit_cents - l.credit_cents), ', ' order by j.id, l.account_code) from zil.journal j join zil.journal_lines l on l.journal_id = j.id where j.source_key like 'x%:' || (pg_temp.x('GJOVER01')).id || '%'),
  '1010 5000, 2400 -5000, 1010 -5000, 2400 5000');
-- a card payment keeps its own way
select app.stripe_event_apply(jsonb_build_object('id', 'evt_gj_1', 'type', 'payment_intent.succeeded', 'reference', a, 'amount_cents', 4500, 'payment_intent', 'pi_gj_1')) from s;
select test.throws('a card payment goes back in the card account', $$ select pg_temp.fin('extra_payment_act', jsonb_build_object('extra', (select id from zil.extra_payments where stripe_ref = 'pi_gj_1'), 'do', 'back', 'reference', 'GJOUT003', 'sent', 'on')) $$, 'A card payment is given back in the card account.');
select app.stripe_event_apply('{"id": "evt_gj_2", "type": "charge.refunded", "amount_cents": 4500, "payment_intent": "pi_gj_1"}');
select app.stripe_event_apply('{"id": "evt_gj_3", "type": "charge.refunded", "amount_cents": 4500, "payment_intent": "pi_gj_1"}');
select test.eq('and the customer is told once', (select pg_temp.mails(a) from s), '$20.00 etransfer over true, $45.00 card over true');

select test.eq('money put aside is told once for each: all that came in, the part on the order, the rest', (select string_agg(concat_ws(' ', vars ->> 'arrived', 'on ' || (vars ->> 'on_order'), 'extra ' || (vars ->> 'extra'), vars ->> 'why', vars ->> 'method'), ', ' order by vars ->> 'extra') from zil.email_jobs, n where template = 'customer_payment_extra' and vars ->> 'order_number' = n.a),
  (select '$30.00 extra $30.00 double etransfer, $45.00 extra $45.00 double card, ' || app.money(due_a + 5000) || ' on ' || app.money(due_a) || ' extra $50.00 amount etransfer' from n));
select test.eq('also for a cancelled order, to its own customer', (select string_agg(to_address || ' ' || (vars ->> 'why'), ',') from zil.email_jobs, n where template = 'customer_payment_extra' and vars ->> 'order_number' = n.d), 'gj3@example.test cancelled');

create function pg_temp.both() returns void language plpgsql as $$ declare k uuid := pg_temp.ord('Bo Both', 'gj6', 4); v bigint; begin
  v := pg_temp.due(k) + 6000;
  perform app.bank_receipt_take(jsonb_build_object('ref', 'gj-8', 'amount_cents', v, 'sender_name', 'Bo Both', 'memo', (pg_temp.o(k)).number, 'bank_reference', 'GJBOTH1', 'sent_at', now(), 'verified', true, 'deposited', true));
  perform pg_temp.pay(k, v, 'GJBOTH1', '{"over": "on"}'); end $$;
-- typed by mistake: $5,000.00 instead of what the order owes
create temp table ms as select pg_temp.ord('Mia Typo', 'gj5', 4) k;
select pg_temp.pay(k, pg_temp.due(k) + 450000, 'GJTYPO1', '{"over": "on"}'), pg_temp.pay(k, 7000, 'GJTYPO2', '{"over": "on"}') from ms;
select app.ledger_sweep(100000);
create temp table mx as select (pg_temp.x('GJTYPO1')).id a, (pg_temp.x('GJTYPO2')).id b, (pg_temp.x('GJTWICE1')).id used;
create function pg_temp.slip(k uuid, p_why text default 'One zero too many', p_who text default 'Gwen Money') returns jsonb language sql as $$ select pg_temp.fin('extra_payment_act', jsonb_build_object('extra', k, 'do', 'mistake', 'reason', p_why), p_who) $$;
select test.throws('a mistake is for Finance and Admin', format($$ select pg_temp.slip(%L, 'One zero too many', 'Sol Sales') $$, a), 'This is for Finance and Admin.') from mx;
select test.throws('with a reason', format($$ select pg_temp.slip(%L, 'no') $$, a), 'Say what happened.') from mx;
select pg_temp.act('GJTWICE1', '{"do": "back", "amount": "10,00", "reference": "GJOUT009", "sent": "on"}');
select test.throws('never once a part went back', format($$ select pg_temp.slip(%L) $$, used), 'Part of this money was sent back to the customer, so it did arrive.') from mx;
select pg_temp.slip(a) from mx;
select test.eq('the order keeps its own payment, and the To do closes', (select (pg_temp.o(k)).status || ' ' || ((pg_temp.o(k)).paid_cents = (pg_temp.o(k)).total_cents) || ' ' || (select count(*) from app.todo t, mx where t.source = 'extra_payment:' || mx.a and t.done_at is null) from ms), 'paid true 0');
select app.ledger_sweep(100000); select app.ledger_sweep(100000);
select test.eq('the books take it out again, once', (select string_agg(l.account_code || ' ' || (l.debit_cents - l.credit_cents), ', ' order by j.id, l.account_code) from mx, zil.journal j join zil.journal_lines l on l.journal_id = j.id where j.source_key like 'x%:' || mx.a || '%'),
  '1010 450000, 2400 -450000, 1010 -450000, 2400 450000');
select test.ok('the books say why', (select exists (select 1 from zil.journal j, mx where j.source_key like 'xret:' || mx.a || ':%' and j.memo like 'Extra e-Transfer that never arrived, order %')));
select test.throws('only once', format($$ select pg_temp.slip(%L) $$, a), 'This money is off the list already.') from mx;
select test.eq('the customer hears that it did not arrive, and of no refund', (select pg_temp.mails(k) || ' ' || (select string_agg(vars ->> 'removed' || ' ' || (vars ->> 'extra'), ',') from zil.email_jobs where template = 'customer_payment_corrected' and vars ->> 'order_number' = (pg_temp.o(k)).number) from ms), 'none $4,500.00 true');
select test.eq('the page says so', (select string_agg(e ->> 'ref' || ': ' || (e ->> 'mistake'), '') from ms, jsonb_array_elements(pg_temp.fin('order', jsonb_build_object('id', k), 'Gwen Money', 'staff_read') -> 'extra_payments') e), 'GJTYPO1: One zero too many');
-- the bank's email is for what came: the order's part alone
select test.eq('a bank email about the order''s own amount still fits', (select count(*) from app._bank_paid(current_date - 2) q, ms where to_jsonb(q)::text like '%GJTYPO1%' and to_jsonb(q)::text not like '%450000%' and to_jsonb(q)::text like '%' || (pg_temp.o(k)).total_cents || '%'), 1::bigint);
select pg_temp.slip(b, 'It was $700.00') from mx;
select pg_temp.pay(k, 70000, 'GJTYPO2', '{"over": "on"}') from ms;
select test.eq('the same reference can be typed again with the right amount', (pg_temp.x('GJTYPO2')).amount_cents, 70000::bigint);
select app.bank_receipt_take(jsonb_build_object('ref', 'gj-7', 'amount_cents', 70000, 'sender_name', 'Mia Typo', 'memo', (pg_temp.o(k)).number, 'bank_reference', 'GJTYPO2', 'sent_at', now(), 'verified', true, 'deposited', true)) from ms;
select test.throws('what the bank''s own email proves is no mistake', format($$ select pg_temp.slip(%L) $$, (pg_temp.x('GJTYPO2')).id), 'The bank''s own email says this money came in');
select test.throws('nor all of it when one email covers the order and the rest', $$ select pg_temp.slip((select id from zil.extra_payments where stripe_ref = 'etransfer:GJBOTH1')) $$, 'The bank''s own email says this money came in')
  from (select pg_temp.both()) z;

-- one e-Transfer, a part on the order and a part above it: put right as one. Owed 500.00 in each example, scaled to the order
create function pg_temp.right_(k uuid, p jsonb default '{}', p_ref text default null) returns jsonb language sql as $$ select pg_temp.fin('order_payment_fix', jsonb_build_object('id', k, 'reason', 'It bounced at the bank', 'payment_id', (select id from zil.payments where order_id = k and kind = 'payment' and (p_ref is null or stripe_ref = 'etransfer:' || p_ref) order by at desc limit 1)) || p) $$;
create function pg_temp.st(k uuid) returns text language sql as $$ select (x.total_cents - x.paid_cents) || ' owed, ' || (select count(*) from app.todo t join zil.extra_payments e on t.source = 'extra_payment:' || e.id where e.order_id = k and t.done_at is null) || ' to do, ' || (select coalesce(sum(amount_cents - returned_cents), 0) from zil.extra_payments where order_id = k) || ' apart' from zil.orders x where id = k $$;
create function pg_temp.net(k uuid) returns text language sql as $$ select coalesce(string_agg(a || ' ' || c, ', ' order by a), 'nothing') from (select l.account_code a, sum(l.debit_cents - l.credit_cents) c from zil.journal j join zil.journal_lines l on l.journal_id = j.id where l.account_code in ('1010', '2400') and (j.source_key like any (select 'x%:' || id || '%' from zil.extra_payments where order_id = k) or j.source_key like any (select '%:' || id || '%' from zil.payments where order_id = k)) group by 1 having sum(l.debit_cents - l.credit_cents) <> 0) q $$;
create temp table wh as select pg_temp.ord('Una Whole', 'gj7', 4) a, pg_temp.ord('Una Whole', 'gj7', 4) b, pg_temp.ord('Una Whole', 'gj7', 6) c, pg_temp.ord('Una Whole', 'gj7', 4) d, pg_temp.ord('Una Whole', 'gj7', 8) f, pg_temp.ord('Una Whole', 'gj7', 9) g;
select pg_temp.pay(a, pg_temp.due(a) + 5000, 'GJWHOLE1', '{"over": "on"}') from wh; select app.ledger_sweep(100000);
select test.eq('50.00 above the order waits', pg_temp.st(a), '0 owed, 1 to do, 5000 apart') from wh;
select pg_temp.right_(a) from wh; select app.ledger_sweep(100000);
select test.eq('it bounces: all of the order is owed again, and no $50.00 waits to go back', pg_temp.st(a) || ' ' || (pg_temp.o(a)).paid_cents, (pg_temp.o(a)).total_cents || ' owed, 0 to do, 0 apart 0') from wh;
select test.eq('the books hold nothing of it', pg_temp.net(a), 'nothing') from wh;
select test.eq('one email, about all of it', (select string_agg(vars ->> 'removed', ',') from zil.email_jobs where template = 'customer_payment_corrected' and vars ->> 'order_number' = (pg_temp.o(a)).number), app.money((pg_temp.o(a)).total_cents + 5000)) from wh;
select pg_temp.pay(a, pg_temp.due(a), 'GJWHOLE1') from wh;
select test.eq('and the same reference can be recorded again', pg_temp.st(a), '0 owed, 0 to do, 0 apart') from wh;
-- ten times the amount was typed, and corrected
select pg_temp.pay(b, pg_temp.due(b) * 10, 'GJWHOLE2', '{"over": "on"}') from wh;
select test.throws('the amount it has already', format($$ select pg_temp.right_(%L, '{"amount": "%s"}') $$, b, pg_temp.dol((pg_temp.o(b)).total_cents * 10)), 'already.') from wh;
select pg_temp.right_(b, jsonb_build_object('amount', pg_temp.dol((pg_temp.o(b)).total_cents))) from wh; select app.ledger_sweep(100000);
select test.eq('corrected: paid in full, and nothing waits to go back', pg_temp.st(b) || ' ' || (pg_temp.o(b)).status, '0 owed, 0 to do, 0 apart paid') from wh;
select test.eq('the bank has the right amount', pg_temp.net(b), '1010 ' || (pg_temp.o(b)).total_cents) from wh;
select pg_temp.pay(c, pg_temp.due(c) + 90000, 'GJWHOLE3', '{"over": "on"}') from wh;
select pg_temp.right_(c, jsonb_build_object('amount', pg_temp.dol((pg_temp.o(c)).total_cents + 2000))) from wh;
select test.eq('still $20.00 above it: that waits, no more', pg_temp.st(c), '0 owed, 1 to do, 2000 apart') from wh;
select pg_temp.right_(c, jsonb_build_object('to', (pg_temp.o(f)).number)) from wh;
select test.eq('moved: both parts go, and fill the larger order', pg_temp.st(c) || ' / ' || (pg_temp.o(f)).paid_cents || ' ' || (select count(*) from zil.extra_payments where order_id = f), (pg_temp.o(c)).total_cents || ' owed, 0 to do, 0 apart / ' || ((pg_temp.o(c)).total_cents + 2000) || ' 0') from wh;
-- above a paid order, credited, then it never arrived
select pg_temp.pay(d, pg_temp.due(d) + 5000, 'GJWHOLE4', '{"over": "on"}') from wh;
select pg_temp.act('GJWHOLE4', jsonb_build_object('do', 'credit', 'to', (pg_temp.o(g)).number)) from wh; select app.ledger_sweep(100000);
select test.eq('$50.00 is on the other order', (pg_temp.o(g)).paid_cents, 5000::bigint) from wh;
select test.throws('once a part is credited, it is not changed as one', format($$ select pg_temp.right_(%L) $$, d), 'say so beside that money first.') from wh;
create temp table wx as select (pg_temp.x('GJWHOLE4')).id x;
select test.throws('Finance and Admin only', format($$ select pg_temp.slip(%L, 'It never arrived', 'Sol Sales') $$, x), 'This is for Finance and Admin.') from wx;
select test.ok('the answer says what is owed again', pg_temp.slip(x, 'It never arrived') ->> 'message' like '$50.00 is off the list.%$50.00 is owed again on ' || (pg_temp.o(g)).number || '.') from wx, wh;
select app.ledger_sweep(100000);
select test.eq('the other order owes it again', (pg_temp.o(g)).paid_cents || ' ' || (select count(*) from zil.payments where order_id = g and kind = 'payment'), '0 0') from wh;
select test.eq('its customer is told about that order, once', (select string_agg(to_address || ' ' || (vars ->> 'removed') || ' ' || (vars ->> 'left'), ',') from zil.email_jobs where template = 'customer_payment_corrected' and vars ->> 'order_number' = (pg_temp.o(g)).number), 'gj7@example.test $50.00 ' || app.money((pg_temp.o(g)).total_cents)) from wh;
select test.eq('the first order keeps its own payment', pg_temp.st(d), '0 owed, 0 to do, 0 apart') from wh;
select test.eq('the books: only the payment of the first order', pg_temp.net(d) || ' / ' || pg_temp.net(g), '1010 ' || (pg_temp.o(d)).total_cents || ' / nothing') from wh;
select test.throws('once', format($$ select pg_temp.slip(%L) $$, x), 'This money is off the list already.') from wx;
select pg_temp.right_(d) from wh;
select test.eq('and then the rest of it can be taken back too', pg_temp.st(d), (pg_temp.o(d)).total_cents || ' owed, 0 to do, 0 apart') from wh;
-- credited in part, the rest still waits: both go. A refund on the other order stops it, with its name
select pg_temp.pay(a, 9000, 'GJWHOLE5', '{"over": "on"}') from wh;
select pg_temp.act('GJWHOLE5', jsonb_build_object('do', 'credit', 'to', (pg_temp.o(f)).number)) from wh;
select test.eq('a part credited, or all when the order owes more', (pg_temp.x('GJWHOLE5')).returned_cents > 0, true);
create temp table wy as select (pg_temp.x('GJWHOLE5')).id x;
insert into zil.order_claims (number, order_id, customer_id, kind, note, status, refund_cents) select 'C-GJ9', id, customer_id, 'misprint', 'Two shirts are smudged', 'refund_pending', 700 from zil.orders where id = (select f from wh);
select test.throws('an open refund there comes first, and it says where', format($$ select pg_temp.slip(%L) $$, x), 'Order ' || (pg_temp.o(f)).number || ', where a part was credited: A refund on this order is still open.') from wy, wh;
select test.eq('and nothing changed', (select count(*) from zil.extra_payments, wy where id = x and mistake_at is null), 1::bigint);
delete from zil.order_claims where number = 'C-GJ9';
select pg_temp.slip(x) from wy;
select test.eq('with that done, all of it comes off', (select string_agg(amount_cents::text, ',') from zil.payments, wh where order_id = f and kind = 'payment'), ((pg_temp.o(c)).total_cents + 2000)::text) from wh;
select pg_temp.pay(b, 4000, 'GJWHOLE6', '{"over": "on"}') from wh;
select pg_temp.act('GJWHOLE6', '{"do": "back", "amount": "10", "reference": "GJOUT020", "sent": "on"}');
select test.throws('a part went back, so it did arrive', format($$ select pg_temp.slip(%L) $$, (pg_temp.x('GJWHOLE6')).id), 'Part of this money was sent back to the customer, so it did arrive.');

-- 4. a refund of a part is told
select app.stripe_event_apply(jsonb_build_object('id', 'evt_gj_4', 'type', 'payment_intent.succeeded', 'reference', e, 'amount_cents', pg_temp.due(e), 'payment_intent', 'pi_gj_4')) from s;
select app.stripe_event_apply('{"id": "evt_gj_5", "type": "charge.refunded", "amount_cents": 1000, "payment_intent": "pi_gj_4"}');
select app.stripe_event_apply('{"id": "evt_gj_6", "type": "charge.refunded", "amount_cents": 1000, "payment_intent": "pi_gj_4"}');
select app.stripe_event_apply('{"id": "evt_gj_7", "type": "charge.refunded", "amount_cents": 1500, "payment_intent": "pi_gj_4"}');
select test.eq('each part once, with its own amount', (select pg_temp.mails(e) from s), '$10.00 card, $5.00 card');
insert into zil.order_claims (number, order_id, customer_id, kind, note, status, refund_cents) select 'C-GJ1', id, customer_id, 'misprint', 'Two shirts are smudged', 'refund_pending', 700 from zil.orders where id = (select e from s);
select app.stripe_event_apply('{"id": "evt_gj_8", "type": "charge.refunded", "amount_cents": 2200, "payment_intent": "pi_gj_4"}');
select test.eq('the refund of a problem report had its own email', (select pg_temp.mails(e) from s), '$10.00 card, $5.00 card');
select app.stripe_event_apply(jsonb_build_object('id', 'evt_gj_9', 'type', 'charge.refunded', 'amount_cents', (pg_temp.o(e)).total_cents, 'payment_intent', 'pi_gj_4')) from s;
select test.eq('a full refund keeps its own email', (select pg_temp.mails(e) || ' ' || (select count(*) from zil.email_jobs where template = 'customer_order_refunded' and vars ->> 'order_number' = (pg_temp.o(e)).number) from s), '$10.00 card, $5.00 card 1');
select pg_temp.pay(c, 4000, 'GJPART01') from s;
select app.order_refunded(c, 1500, 'etransfer', 'etransfer_out:GJPART02', test.id('staff:Gwen Money')) from s;
select test.eq('an order that is not paid yet says what is open again', (select pg_temp.mails(c) from s), (select '$15.00 etransfer left ' || app.money(pg_temp.due(c)) from s));

-- 5. what a customer wrote shows on the order and on their page
select app.inbound_mail_take(jsonb_build_object('message_id', '<gj1>', 'from', 'gj1@example.test', 'name', 'Ola Twice', 'to', 'hello@example.test', 'subject', 'Re: order ' || a, 'body', 'The blue is right', 'words', 'The blue is right', 'proven', true, 'received_at', now())) from n;
select app.inbound_mail_take(jsonb_build_object('message_id', '<gj2>', 'from', 'gj1@example.test', 'name', 'Ola Twice', 'to', 'hello@example.test', 'subject', 'Another thing', 'body', 'Do you make caps?', 'words', 'Do you make caps?', 'proven', false, 'received_at', now())) from n;
select app.inbound_mail_take(jsonb_build_object('message_id', '<gj3>', 'from', 'stranger.gj@example.test', 'name', 'Stan Ger', 'to', 'hello@example.test', 'subject', 'Re: order ' || a, 'body', 'Send it to my house', 'words', 'Send it to my house', 'proven', true, 'received_at', now())) from n;
create function pg_temp.mail(p jsonb, p_who text) returns text language sql as $$ select coalesce(string_agg(m ->> 'body' || ' ' || (m ->> 'proven'), ', ' order by m ->> 'body'), 'none') from jsonb_array_elements(pg_temp.fin('record_mail', p, p_who, 'staff_read')) m $$;
select test.eq('the reply is on its order, for everyone who opens it', (select pg_temp.mail(jsonb_build_object('order', a), 'Pru Prod') from s), 'The blue is right true');
select test.eq('a stranger who names the order is not on it', (select pg_temp.mail(jsonb_build_object('order', a), 'Sol Sales') from s) like '%my house%', false);
select test.eq('both are on the customer, with the one that is not proven marked', (select pg_temp.mail(jsonb_build_object('customer', (pg_temp.o(a)).customer_id), 'Sol Sales') from s), 'Do you make caps? false, The blue is right true');
select test.eq('Production reads no customer page mail', (select pg_temp.mail(jsonb_build_object('customer', (pg_temp.o(a)).customer_id), 'Pru Prod') from s), 'none');
update app.lead set owner_id = test.id('staff:Saba Sales') where id = (select lead_id from app.inbound_mail where message_id = '<gj2>');
select test.eq('a request of a colleague in Sales stays with them', (select pg_temp.mail(jsonb_build_object('customer', (pg_temp.o(a)).customer_id), 'Sol Sales') from s), 'The blue is right true');

-- 6. charges of a print shop
insert into zil.print_shops (slug, name, email, status, capabilities, agreement_signed_at) values ('gj-press', 'GJ Press', 'gj.press@example.test', 'active', array['dtg'], now()), ('gj-else', 'GJ Else', 'gj.else@example.test', 'active', array['dtg'], now());
insert into zil.print_shop_members (shop_id, email, role) select id, email, 'owner' from zil.print_shops where slug in ('gj-press', 'gj-else');
select app.customer_upsert('gj.press@example.test', 'Gil Press'), app.customer_upsert('gj.else@example.test', 'Ed Else');
create temp table p as select (select id from zil.print_shops where slug = 'gj-press') shop, (select id from zil.customers where email = 'gj.press@example.test') me, (select id from zil.customers where email = 'gj.else@example.test') other;
create function pg_temp.fee(p_reason text, c bigint) returns uuid language plpgsql as $$ declare v uuid; begin
  insert into zil.shop_charges (shop_id, reason, amount_cents) select shop, p_reason, c from p returning id into v; return v; end $$;
create function pg_temp.told(k uuid) returns text language sql as $$ select coalesce(string_agg(substr(template, 13) || coalesce(' ' || (vars ->> 'how'), '') || coalesce(' part ' || (vars ->> 'part'), ''), ', ' order by created_at, id), 'none') from zil.email_jobs where vars ->> 'number' = (select number from zil.shop_charges where id = k) and template like 'shop\_charge\_%' $$;
create function pg_temp.ok(k uuid) returns void language sql as $$ update zil.shop_charges set evidence_state = 'override' where id = k $$;
create temp table f as select pg_temp.fee('Blanks for reprint A', 4800) a, pg_temp.fee('Blanks for reprint B', 2000) b, pg_temp.fee('Blanks for reprint C', 1000) c;
update zil.shop_charges set created_at = now() - interval '1 day' where id = (select a from f);
select test.ok('every charge has its own number', (select count(distinct number) = 3 and bool_and(number ~ '^FEE-[0-9]{4,}$') from zil.shop_charges, p where shop_id = p.shop));
select test.eq('a charge without its evidence is not told', (select pg_temp.told(a) from f), 'none');
-- the first run of 0226 itself, on these three that still wait for their evidence: they stay unmarked, and are told below
\set firstrun `sed -n '/^update zil.shop_charges set told_at = now(), late_told_at/,/;/p' db/migrations/0226_gaps_jan1.sql`
:firstrun
select test.eq('the first run leaves a charge that waits for its evidence alone', (select count(*) from zil.shop_charges, f where id in (a, b, c) and told_at is null and late_told_at is null), 3::bigint);
select test.eq('and the shop does not see it', (select jsonb_array_length(app.shop_charges(me)) from p), 0);
select pg_temp.ok(a), pg_temp.ok(b) from f;
select test.eq('told when it counts', (select pg_temp.told(a) from f), 'added');
select test.eq('the shop sees its two', (select jsonb_array_length(app.shop_charges(me)) from p), 2);
select test.eq('another shop sees none of them', (select jsonb_array_length(app.shop_charges(other)) from p), 0);
-- $48.00: a payout of $30.00 takes a part, an e-Transfer of $10.00 leaves $8.00, the next payout closes it
select app.shop_charges_take(shop, null, 3000) from p;
select test.eq('a part off a payout closes nothing', (select pg_temp.told(a) from f), 'added');
select test.throws('only Finance', format($$ select pg_temp.fin('shop_charge_act', jsonb_build_object('id', %L, 'do', 'void', 'reason', 'Not theirs'), 'Pru Prod') $$, a), 'This is for Finance and Admin.') from f;
select test.throws('money is accepted first', format($$ select pg_temp.fin('shop_charge_act', jsonb_build_object('id', %L, 'do', 'paid', 'amount', '10', 'reference', 'GJFEE001')) $$, a), 'Accept the e-Transfer first.') from f;
select test.throws('not more than is open', format($$ select pg_temp.fin('shop_charge_act', jsonb_build_object('id', %L, 'do', 'paid', 'amount', '18.01', 'reference', 'GJFEE001', 'accepted', 'on')) $$, a), '$18.00 is open on ') from f;
select pg_temp.fin('shop_charge_act', jsonb_build_object('id', a, 'do', 'paid', 'amount', '10', 'reference', 'GJFEE001', 'accepted', 'on')) from f;
select test.throws('one e-Transfer pays once', format($$ select pg_temp.fin('shop_charge_act', jsonb_build_object('id', %L, 'do', 'paid', 'amount', '5', 'reference', 'gjfee001', 'accepted', 'on')) $$, b), 'That e-Transfer is already recorded.') from f;
select test.eq('the payment is told with what is left', (select pg_temp.told(a) || ' ' || (select amount_cents - taken_cents from zil.shop_charges where id = a) from f), 'added, paid etransfer part $10.00 800');
select app.shop_charges_take(shop, null, 800) from p;
select test.eq('the last of it off a payout: paid, once', (select pg_temp.told(a) || ' ' || (select status from zil.shop_charges where id = a) from f), 'added, paid etransfer part $10.00, paid payout taken');
select app.ledger_sweep(100000); select app.ledger_sweep(100000);
select test.eq('only what the shop sent itself is in the bank', (select string_agg(l.account_code || ' ' || (l.debit_cents - l.credit_cents), ', ' order by l.account_code) from zil.journal j join zil.journal_lines l on l.journal_id = j.id where j.source_key like 'shopfee:%' and j.ref = (select number from zil.shop_charges, f where id = f.a)), '1010 1000, 5100 -1000');
-- late: once, only what the shop was told of
select app.shop_charges_late();
select test.eq('not late in its first month', (select pg_temp.told(b) from f), 'added');
update zil.shop_charges set told_at = now() - interval '31 days' where id = (select b from f);
select app.shop_charges_late(); select app.shop_charges_late();
select test.eq('after a month: one email', (select pg_temp.told(b) from f), 'added, late');
select test.eq('and one To do that opens the shop', (select string_agg(title || ' ' || role || ' ' || (url = '/staff/print-shops/' || p.shop || '#charges'), '') from app.todo, f, p where source = 'shop_charge:' || f.b and done_at is null), (select number || ' of GJ Press is still open: $20.00 finance true' from zil.shop_charges, f where id = f.b));
select test.throws('a void has a reason', format($$ select pg_temp.fin('shop_charge_act', jsonb_build_object('id', %L, 'do', 'void', 'reason', 'no')) $$, b), 'Say why it is void.') from f;
select pg_temp.fin('shop_charge_act', jsonb_build_object('id', b, 'do', 'void', 'reason', 'The blanks came damaged')) from f;
select test.eq('void is told, and its To do closes', (select pg_temp.told(b) || ' ' || (select count(*) from app.todo where source = 'shop_charge:' || b and done_at is null) from f), 'added, late, void 0');
select app.shop_charges_take(shop, null, 9000) from p;
select test.eq('nothing is taken for it any more', (select taken_cents from zil.shop_charges, f where id = f.b), 0::bigint);
select test.throws('and it stays closed', format($$ select pg_temp.fin('shop_charge_act', jsonb_build_object('id', %L, 'do', 'void', 'reason', 'Once more')) $$, b), 'is closed: it was made void.') from f;
select pg_temp.fin('shop_charge_act', jsonb_build_object('id', c, 'do', 'void', 'reason', 'Made by mistake')) from f;
select test.eq('a charge the shop never heard of goes quietly', (select pg_temp.told(c) from f), 'none');
select test.ok('charges are mail about money: always sent', (select audience = 'shop' and topic = 'money' from app.notify_class('shop_charge_void')));
-- the Pro plan: the payment that was open when it ended unpaid is void, by its number, unless the card provider never answered about it
create temp table t as select (app.shop_store_save(me, '{"slug": "gjpress", "name": "GJ Press Store"}') ->> 'id')::uuid id from p;
insert into app.plan_subscription (subject, family, plan, source, status, party_id, price_cents, ended_at, end_reason) select id, 'site', 'pro', 'card', 'ended', id, 1500, now(), 'unpaid' from t;
insert into app.plan_charge (subscription_id, period_no, number, amount_cents, status) select u.id, 2, 'PLAN-GJ2', 1500, 'void' from app.plan_subscription u, t where u.subject = t.id;
select app.plan_tell(jsonb_build_object('kind', 'ended', 'subject', t.id, 'subscription_id', u.id, 'dedupe', 'gj-' || r, 'reason', r)) from t join app.plan_subscription u on u.subject = t.id cross join unnest(array['unpaid', 'cancelled']) r;
select test.eq('a plan that ended unpaid names the void payment, a stopped one does not', (select string_agg(coalesce(vars ->> 'void', '-'), ' ' order by dedupe_key) from zil.email_jobs where template = 'shop_domain_ended' and dedupe_key like 'plan:gj-%'), '- PLAN-GJ2');
select test.ok('and the shop sees it in its list', (select exists (select 1 from jsonb_array_elements(app.shop_charges(me)) c where c ->> 'number' = 'PLAN-GJ2' and c ->> 'status' = 'void') from p));
-- 7. the live chat of a customer answers only to them
create function pg_temp.chat(p jsonb) returns text language sql as $$ select app.chat_open(p || '{"greeting": "Hi"}') ->> 'token' $$;
create function pg_temp.who(t text) returns text language sql as $$ select concat_ws(' ', coalesce(client_email, '-'), coalesce(name, '-'), coalesce(email, '-')) from app.chat_conversation where token = t $$;
create function pg_temp.mine(t text, p_client text default null) returns boolean language sql as $$ select app.chat_mine(jsonb_build_object('token', t, 'client', p_client)) $$;
create temp table ch as select pg_temp.chat('{"client": "GJ1@example.test", "name": "Somebody Else", "email": "x@example.test"}') own, pg_temp.chat('{"vid": "00000000-0000-4000-8000-0000000000a1"}') free, pg_temp.chat('{"vid": "00000000-0000-4000-8000-0000000000a2", "email": "gj2@example.test"}') named;
select test.eq('a signed-in customer opens it as themselves, whatever the page sent', (select pg_temp.who(own) from ch), 'gj1@example.test Ola Twice gj1@example.test');
select test.eq('only they go on with it', (select concat_ws(' ', pg_temp.mine(own), pg_temp.mine(own, 'gj2@example.test'), pg_temp.mine(own, 'gj1@example.test')) from ch), 'f f t');
select test.ok('the next person on the computer gets a new chat, not theirs', (select pg_temp.chat(jsonb_build_object('token', own)) <> own and pg_temp.chat(jsonb_build_object('token', own, 'client', 'gj2@example.test')) <> own from ch));
select test.eq('they get their own back', (select pg_temp.chat(jsonb_build_object('token', own, 'client', 'gj1@example.test')) = own from ch), true);
select test.eq('a chat with the address of somebody else does not go along', (select pg_temp.mine(named, 'gj1@example.test') from ch), false);
select test.eq('a chat without a name goes along at the sign-in, with their name', (select pg_temp.mine(free) and pg_temp.mine(free, 'gj1@example.test') from ch), true);
select test.eq('and is theirs from then on', (select pg_temp.who(free) || ' ' || pg_temp.mine(free) from ch), 'gj1@example.test Ola Twice gj1@example.test false');
select test.eq('an unknown key is nobody''s', pg_temp.mine('nope', 'gj1@example.test'), false);
update app.chat_conversation set email = 'other.gj@example.test' where token = (select own from ch);
update zil.customers set deletion_requested_at = now() where email = 'gj.else@example.test';
select pg_temp.chat('{"client": "gj.else@example.test"}') gone \gset
update app.chat_conversation set email = 'other.gj@example.test' where token = :'gone';
delete from zil.print_shop_members where email = 'gj.else@example.test';
select test.mk_staff('Sue Port', 'support');
select pg_temp.fin('customer_remove', jsonb_build_object('id', (select other from p)), 'Sue Port');
select test.eq('an account that is removed takes its chat along', (select count(*) from app.chat_conversation where token = :'gone'), 0::bigint);
update zil.settings t set value = k.value from keep_gj k where k.key = t.key and t.value <> k.value;
