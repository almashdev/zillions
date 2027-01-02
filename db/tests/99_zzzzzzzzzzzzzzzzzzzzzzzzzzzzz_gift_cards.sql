-- 0244 (REQ-001): a gift card is worth something only after Finance took the money, pays orders as a payment, and the books show it as owed.
select test.suite('gift cards');
select test.mk_staff('Gc Finance', 'finance'), test.mk_staff('Gc Support', 'support'), test.mk_staff('Gc Sales', 'sales');
create function pg_temp.d(p jsonb, p_who text default 'Gc Finance', p_name text default 'gift_card') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', 'staff_do', p_name, p) $$;
create function pg_temp.h(k text) returns text language sql as $$ select app.sha256_hex('gc-' || k) $$;
create function pg_temp.ask(p jsonb default '{}') returns zil.gift_cards language plpgsql as $$ declare r jsonb; g zil.gift_cards; begin
  r := app.gift_card_request('{"dollars": "100", "name": "Gil Giver", "email": "gil@example.test", "for": "other", "for_name": "Rae Receiver", "for_email": "rae@example.test", "message": "Happy birthday"}'::jsonb || p);
  select * into g from zil.gift_cards where token = r ->> 'token'; return g; end $$;
create function pg_temp.ord(p_cents bigint, p_mail text default 'rae') returns zil.orders language plpgsql as $$ declare v uuid; o zil.orders; begin   -- p_cents a piece, 10 pieces
  v := (app.order_create(jsonb_build_object('name', 'Rae Receiver', 'email', p_mail || '@example.test', 'speed_tier', 'standard', 'shipping_address', '{"line1":"9 Pay St","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', (select id from zil.products where sanmar_style = 'PC61'), 'color', 'White', 'sizes', '{"M":10}'::jsonb, 'quantity', 10, 'print_method', 'dtg', 'locations', '["front"]'::jsonb, 'specs', '{}'::jsonb,
      'garment_unit_cents', 0, 'decoration_unit_cents', p_cents, 'unit_cents', p_cents, 'setup_cents', 0, 'line_total_cents', p_cents * 10)))) ->> 'id')::uuid; select * into o from zil.orders where id = v; return o; end $$;
create function pg_temp.bal(p_code text) returns bigint language sql as $$ select coalesce(sum(l.credit_cents - l.debit_cents), 0)::bigint from zil.journal_lines l where l.account_code = p_code $$;
create function pg_temp.g(p_id uuid) returns zil.gift_cards language sql as $$ select g from zil.gift_cards g where id = p_id $$;
update zil.settings set value = value || '{"etransfer_email": "pay@example.test"}' where key = 'invoice';

select test.eq('switched off until an Admin turns it on', (app.gift_cards_public() ->> 'enabled')::boolean, false);
select test.throws('and then nothing is sold', $$ select pg_temp.ask() $$, 'not sold right now');
update zil.settings set value = value || '{"enabled": true}' where key = 'gift_cards';
select test.throws('not below the smallest', $$ select pg_temp.ask('{"dollars": "5"}') $$, 'between $10.00 and $500.00');
select test.throws('not above the largest', $$ select pg_temp.ask('{"dollars": "501"}') $$, 'between');
select test.throws('whole dollars', $$ select pg_temp.ask('{"dollars": "20.50"}') $$, 'whole dollars');
select test.throws('no web address in a message to a third person', $$ select pg_temp.ask('{"message": "look at evil.example.com now"}') $$, 'web addresses');
select test.throws('somebody has to get it', $$ select pg_temp.ask('{"for_email": "nobody"}') $$, 'who gets it');
select test.throws('not in the past', format($$ select pg_temp.ask('{"send_on": "%s"}') $$, app.today() - 1), 'from today');

create temp table k as select (select id from pg_temp.ask()) a, (select id from pg_temp.ask(jsonb_build_object('send_on', app.today() + 3))) b;
select test.ok('asked for, worth nothing', (select (pg_temp.g(a)).status = 'waiting' and (pg_temp.g(a)).balance_cents = 0 and (pg_temp.g(a)).code_hash is null from k));
select test.eq('nothing is sent before the money', app.gift_cards_due(), '[]'::jsonb);
select test.eq('the buyer reads how to pay', (select app.gift_card_by_token((pg_temp.g(a)).token) ->> 'etransfer_email' from k), 'pay@example.test');
select test.ok('a made up link opens nothing', app.gift_card_by_token('x') is null);
select app.gift_card_said((pg_temp.g(a)).token), app.gift_card_said((pg_temp.g(a)).token) from k;
select test.eq('"I sent it" makes one To do for Finance', (select count(*) || ' ' || max(role) from app.todo, k where source = 'gift_card:' || a), '1 finance');

select test.throws('Support takes no money', format($$ select pg_temp.d(%L, 'Gc Support') $$, jsonb_build_object('id', a, 'do', 'paid', 'reference', 'CA1001', 'accepted', 'on')), 'Finance and Admin') from k;
select test.throws('Sales does nothing here', format($$ select pg_temp.d(%L, 'Gc Sales') $$, jsonb_build_object('id', a, 'do', 'resend')), 'Finance and Admin') from k;
select test.throws('the money is accepted first', format($$ select pg_temp.d(%L) $$, jsonb_build_object('id', a, 'do', 'paid', 'reference', 'CA1001')), 'Accept the e-Transfer first') from k;
select pg_temp.d(jsonb_build_object('id', a, 'do', 'paid', 'reference', 'ca 1001', 'accepted', 'on')), pg_temp.d(jsonb_build_object('id', b, 'do', 'paid', 'reference', 'CA1002', 'accepted', 'on')) from k;
select test.eq('now it is worth its amount', (select (pg_temp.g(a)).balance_cents from k), 10000::bigint);
select test.throws('pressed twice, paid once', format($$ select pg_temp.d(%L) $$, jsonb_build_object('id', a, 'do', 'paid', 'reference', 'CA1003', 'accepted', 'on')), 'paid already') from k;
select test.throws('one e-Transfer pays one card', format($$ select pg_temp.d(%L) $$, jsonb_build_object('id', (pg_temp.ask()).id, 'do', 'paid', 'reference', 'CA1001', 'accepted', 'on')), 'already recorded on gift card GC-');
select test.ok('the To do is done', not exists (select 1 from app.todo, k where source = 'gift_card:' || a and done_at is null));
select test.eq('only the card whose day has come is sent', (select jsonb_agg(x ->> 'id') from jsonb_array_elements(app.gift_cards_due()) x), (select jsonb_build_array(a) from k));
select test.ok('sent once', (select app.gift_card_deliver(a, pg_temp.h('1'), '1111', 'S', '<p>CODE</p>', 'CODE') and not app.gift_card_deliver(a, pg_temp.h('2'), '2222', 'S', 'x', 'x') from k));
select test.ok('the job row holds no code', (select vars = '{}'::jsonb from zil.email_jobs where template = 'customer_gift_card'));
select app.outbox_result(id, 'sent', 'ses', 'm') from app.notification_outbox where template = 'customer_gift_card';
select test.eq('and the email is emptied once it left', (select html || body_text from app.notification_outbox where template = 'customer_gift_card'), '');

-- $40.00 of goods + $25.00 shipping + 13% HST of $65.00 ($8.45) = $73.45. The card pays all of it and keeps $26.55.
create temp table o1 as select * from pg_temp.ord(400);
select test.eq('the order by hand', (select total_cents from o1), 7345::bigint);
select test.throws('a wrong code', format($$ select app.gift_card_pay(%L, pg_temp.h('nope')) $$, token), 'do not know this gift card') from o1;
create temp table p1 as select app.gift_card_pay(token, pg_temp.h('1')) r from o1;
select test.eq('paid, left and due', (select (r ->> 'paid_cents') || ' ' || (r ->> 'left_cents') || ' ' || (r ->> 'due_cents') from p1), '7345 2655 0');
select test.eq('a payment, not a discount: the tax stays', (select o.status || ' ' || o.discount_cents || ' ' || o.tax_cents || ' ' || o.paid_cents from zil.orders o join o1 using (id)), 'paid 0 845 7345');
select test.ok('the order and the receipt say so', (select note = '$73.45 by gift card' from zil.order_events e, o1 where e.order_id = o1.id and e.kind = 'paid') and (select vars ->> 'method' = 'Gift card' from zil.email_jobs j, o1 where j.template = 'customer_payment_receipt' and j.vars ->> 'order_number' = o1.number));
select test.throws('pressed again, nothing is taken', format($$ select app.gift_card_pay(%L, pg_temp.h('1')) $$, token), 'nothing to pay') from o1;
-- the next order is $118.65 ($80.00 + $25.00 = $105.00, and 13% is $13.65); $26.55 from the card leaves $92.10 to pay another way
create temp table o2 as select * from pg_temp.ord(800);
select test.eq('the second order by hand', (select total_cents from o2), 11865::bigint);
select test.eq('a card pays what it has', (select (r ->> 'paid_cents') || ' ' || (r ->> 'left_cents') || ' ' || (r ->> 'due_cents') from (select app.gift_card_pay(token, pg_temp.h('1')) r from o2) x), '2655 0 9210');
select test.ok('and the order still waits for the rest', (select o.status = 'new' and o.paid_cents = 2655 from zil.orders o join o2 using (id)));
select test.throws('a used up card pays nothing', format($$ select app.gift_card_pay(%L, pg_temp.h('1')) $$, token), 'used up') from o2;
select test.throws('its e-Transfer is not recorded on an order too', format($$ select pg_temp.d(%L, 'Gc Finance', 'order_payment') $$, jsonb_build_object('id', id, 'do', 'payment', 'amount', '92.10', 'reference', 'CA1001', 'accepted', 'on')), 'already recorded on gift card GC-') from o2;
select pg_temp.d(jsonb_build_object('id', id, 'do', 'payment', 'amount', '92.10', 'reference', 'CA2001', 'accepted', 'on'), 'Gc Finance', 'order_payment') from o2;
select test.eq('the rest by e-Transfer, and the words are right again', (select o.status || (select note from zil.order_events e where e.order_id = o.id and e.kind = 'paid') from zil.orders o join o2 using (id)), 'paid$92.10 by e-Transfer');

-- a refund of $50.00 on the first order goes back to the card
select test.throws('Support gives no money back', format($$ select pg_temp.d(%L, 'Gc Support', 'gift_card_back') $$, jsonb_build_object('id', id, 'amount', '50', 'was', '7345')), 'Finance and Admin') from o1;
select test.throws('not more than it paid', format($$ select pg_temp.d(%L, 'Gc Finance', 'gift_card_back') $$, jsonb_build_object('id', id, 'amount', '73.46', 'was', '7345')), 'At most $73.45') from o1;
select pg_temp.d(jsonb_build_object('id', id, 'amount', '50', 'was', '7345'), 'Gc Finance', 'gift_card_back') from o1;
select test.throws('the same press twice gives back once', format($$ select pg_temp.d(%L, 'Gc Finance', 'gift_card_back') $$, jsonb_build_object('id', id, 'amount', '50', 'was', '7345')), 'changed since') from o1;
select test.eq('the same code has it again', app.gift_card_balance(pg_temp.h('1')), '{"end": "1111", "balance_cents": 5000}'::jsonb);
select test.eq('and the order says what went back', (select o.refunded_cents || ' ' || o.status from zil.orders o join o1 using (id)), '5000 paid');
select test.throws('no e-Transfer back for what a card paid', format($$ select pg_temp.d(%L, 'Gc Finance', 'order_payment') $$, jsonb_build_object('id', id, 'do', 'refund', 'amount', '10', 'reference', 'CA9001')), 'Nothing on this order was paid by e-Transfer') from o1;

-- a lost email: a new code, and the old one stops
select pg_temp.d(jsonb_build_object('id', a, 'do', 'resend'), 'Gc Support') from k;
select test.ok('the old code stops at once', app.gift_card_balance(pg_temp.h('1')) is null);
select test.eq('the new email holds what is left', (select x ->> 'amount' from jsonb_array_elements(app.gift_cards_due()) x, k where x ->> 'id' = a::text), '$50.00');
select app.gift_card_deliver(a, pg_temp.h('3'), '3333', 'S', 'x', 'x') from k;
select app.email_suppress('blocked@example.test', 'bounce');
select pg_temp.d(jsonb_build_object('id', b, 'do', 'email', 'email', 'blocked@example.test'), 'Gc Support') from k;
update zil.gift_cards set send_on = app.today() - 1 from k where id = b;
select test.eq('not delivered', (select app.gift_card_deliver(b, pg_temp.h('4'), '4444', 'S', 'x', 'x') from k), false);
select test.ok('an address that takes no email is told to Support', (select exists (select 1 from app.todo where source = 'gift_mail:' || b and role = 'support' and done_at is null) from k));
select test.ok('and it is not tried again by itself', app.gift_cards_due() = '[]'::jsonb);
select pg_temp.d(jsonb_build_object('id', b, 'do', 'email', 'email', 'rae2@example.test'), 'Gc Support') from k;
select test.ok('a right address sends it', jsonb_array_length(app.gift_cards_due()) = 1 and not exists (select 1 from app.todo, k where source = 'gift_mail:' || b and done_at is null));

-- the second card is taken back whole: $100.00
select test.throws('with a reason', format($$ select pg_temp.d(%L) $$, jsonb_build_object('id', b, 'do', 'void', 'sent', 'on')), 'Say why') from k;
select pg_temp.d(jsonb_build_object('id', b, 'do', 'void', 'sent', 'on', 'reason', 'Bought twice by mistake')) from k;
select test.ok('nothing is left on it', (select (pg_temp.g(b)).status = 'void' and (pg_temp.g(b)).balance_cents = 0 from k));

-- the books: sold $200.00, taken back $100.00, used $73.45 and $26.55, given back $50.00: $50.00 is owed, what the card still holds
update zil.settings set value = value || '{"enabled": true}' where key = 'ledger';
create temp table bank0 as select pg_temp.bal('1010') b;
select app.ledger_sweep(100000);
select test.eq('owed on cards in the books', pg_temp.bal('2450'), 5000::bigint);
select test.eq('is what the cards hold', (select sum(balance_cents) from zil.gift_cards)::bigint, 5000::bigint);
select test.ok('every card is the sum of its moves', not exists (select 1 from zil.gift_cards g where g.balance_cents <> (select coalesce(sum(m.cents), 0) from zil.gift_card_moves m where m.card_id = g.id)));
select test.eq('no entry of a gift card is out of balance', (select count(*) from (select j.id from zil.journal j join zil.journal_lines l on l.journal_id = j.id where j.source_key like 'gift:%' group by j.id having sum(l.debit_cents) <> sum(l.credit_cents)) x), 0::bigint);
select test.eq('the tax of a card payment is booked', (select sum(l.credit_cents) from zil.journal j join zil.journal_lines l on l.journal_id = j.id join zil.payments y on j.source_key = 'pay:' || y.id join o1 on o1.id = y.order_id where l.account_code = '2200')::bigint, 845::bigint);
select test.ok('swept twice, booked once', (app.ledger_sweep(100000) ->> 'posted')::integer = 0 and pg_temp.bal('2450') = 5000);

-- a store of a print shop, and the switch
insert into zil.tenants (slug, name, contact_email) select 'gc-store', 'Gc Store', 'store@example.test' where not exists (select 1 from zil.tenants where not is_zillions);
create temp table o3 as select * from pg_temp.ord(400);
update zil.orders set tenant_id = (select id from zil.tenants where not is_zillions limit 1) from o3 where orders.id = o3.id;
select test.throws('not in a print shop''s own store', format($$ select app.gift_card_pay(%L, pg_temp.h('3')) $$, token), 'zillions.ink only') from o3;
update zil.settings set value = value || '{"enabled": false}' where key = 'gift_cards';
create temp table o4 as select * from pg_temp.ord(400);
select test.eq('switched off again, a card that was paid still pays', (select app.gift_card_pay(token, pg_temp.h('3')) ->> 'paid_cents' from o4), '5000');
select test.throws('Sales does not read the list', $$ select app.door(test.id('staff:Gc Sales'), 'aal2', 'staff_read', 'gift_cards', '{}') $$, 'Finance, Support');
select test.ok('no role of the site reads the tables', not has_table_privilege('service_role', 'zil.gift_cards', 'select') and not has_table_privilege('service_role', 'zil.gift_card_moves', 'select') and not has_function_privilege('service_role', 'app.gift_card_do(jsonb,uuid)', 'execute') and not has_function_privilege('anon', 'app.gift_card_pay(text,text)', 'execute'));
-- asked for and never paid
update zil.gift_cards set created_at = now() - interval '31 days', said_at = null where status = 'waiting';
select app.gift_cards_due();
select test.eq('after 30 days it is closed', (select count(*) from zil.gift_cards where status = 'waiting'), 0::bigint);

-- one $100.00 e-Transfer pays one thing, also when the bank's email is read
update zil.settings set value = value || '{"enabled": true}' where key = 'gift_cards';
create function pg_temp.bank(p_ref text, p_cents bigint, p_memo text default null) returns uuid language plpgsql as $$ begin
  perform app.bank_receipt_take(jsonb_build_object('ref', 'gc-' || p_ref, 'amount_cents', p_cents, 'sender_name', 'GIL GIVER', 'memo', p_memo, 'bank_reference', p_ref, 'verified', true, 'deposited', true));
  return (select id from app.bank_receipt where ref = 'gc-' || p_ref); end $$;
create function pg_temp.r(p uuid) returns app.bank_receipt language sql as $$ select b from app.bank_receipt b where id = p $$;
create temp table bk as select (select id from pg_temp.ask()) a, (select id from pg_temp.ask()) b, (select id from pg_temp.ask()) c, (select id from pg_temp.ord(1000)) o, (select id from pg_temp.ord(1000)) o2;
alter table bk add r1 uuid, add r2 uuid;
update bk set r1 = pg_temp.bank('CAGIFT001', 10000) where true;
select test.eq('the bank email waits for a person', (select (pg_temp.r(r1)).status from bk), 'new');
select pg_temp.d(jsonb_build_object('id', a, 'do', 'paid', 'reference', 'ca-gift 001', 'accepted', 'on')) from bk;
select test.eq('the card is paid, and its bank email is settled with it', (select (pg_temp.r(r1)).status || ' ' || ((pg_temp.r(r1)).item = 'gift:' || a) from bk), 'recorded true');
update app.bank_receipt set status = 'new', item = null, payment_ref = null, how = null, settled_at = null where id = (select r1 from bk);
select test.throws('and it never pays an order too', format($$ select app.bank_receipt_settle(%L, test.id('staff:Gc Finance')) $$, jsonb_build_object('id', r1, 'do', 'record', 'item', 'order:' || o)), 'already recorded on gift card GC-') from bk;
select test.eq('nothing came on the order', (select paid_cents from zil.orders, bk where id = o), 0::bigint);
select test.throws('nor by hand with a dash in it', format($$ select pg_temp.d(%L, 'Gc Finance', 'order_payment') $$, jsonb_build_object('id', o, 'do', 'payment', 'amount', '100', 'reference', 'CAGIFT-001', 'accepted', 'on')), 'already recorded on gift card GC-') from bk;
select app.bank_receipt_tick();
select test.eq('read again, it settles by itself', (select (pg_temp.r(r1)).status from bk), 'recorded');
-- the other way round: the order has it, so no card does
update bk set r2 = pg_temp.bank('CAGIFT002', 10000) where true;
select app.bank_receipt_settle(jsonb_build_object('id', r2, 'do', 'record', 'item', 'order:' || o2), test.id('staff:Gc Finance')) from bk;
select test.throws('what paid an order makes no card', format($$ select pg_temp.d(%L) $$, jsonb_build_object('id', b, 'do', 'paid', 'reference', 'CA-GIFT-002', 'accepted', 'on')), 'already recorded on order Z-') from bk;
select pg_temp.bank('CAGIFT003', 5000);
select test.throws('a bank email of $50.00 makes no card of $100.00', format($$ select pg_temp.d(%L) $$, jsonb_build_object('id', b, 'do', 'paid', 'reference', 'CAGIFT003', 'accepted', 'on')), 'says $50.00') from bk;
-- paid before the bank's email is read
select pg_temp.d(jsonb_build_object('id', c, 'do', 'paid', 'reference', 'CAGIFT004', 'accepted', 'on')) from bk;
select test.eq('an email that is read later is settled at once', (pg_temp.r(pg_temp.bank('CAGIFT004', 10000))).status, 'recorded');
-- a charge of a print shop
insert into zil.print_shops (slug, name, email, status) values ('gcfee', 'Gc Press', 'gcfee@example.test', 'paused');
insert into zil.shop_charges (shop_id, reason, amount_cents, evidence_state, override_reason) select id, 'Gc a charge', 10000, 'override', 'Agreed in writing' from zil.print_shops where slug = 'gcfee';
select test.throws('nor a charge of a print shop', format($$ select pg_temp.d(%L, 'Gc Finance', 'shop_charge_act') $$, jsonb_build_object('id', (select id from zil.shop_charges where reason = 'Gc a charge'), 'do', 'paid', 'reference', 'CAGIFT004', 'accepted', 'on')), 'already recorded');

-- a cancelled order of $141.25, $100.00 of it by gift card: once that is back on the card, the To do says $41.25
create temp table cx as select * from pg_temp.ord(1000);
update zil.gift_cards set code_hash = pg_temp.h('9'), code_end = '9999', sent_at = now() where id = (select c from bk);
select app.gift_card_pay(token, pg_temp.h('9')) from cx;
select pg_temp.d(jsonb_build_object('id', id, 'do', 'payment', 'amount', '41.25', 'reference', 'CA3001', 'accepted', 'on'), 'Gc Finance', 'order_payment') from cx;
update zil.orders set status = 'cancelled' where id = (select id from cx);
create function pg_temp.back(k uuid) returns text language sql as $$ select title from app.todo where source = 'order_refund:' || k and done_at is null $$;
select test.ok('the refund is the whole', (select pg_temp.back(id) like 'Refund $141.25 on%' from cx), (select pg_temp.back(id) from cx));
select pg_temp.d(jsonb_build_object('id', id, 'amount', '100', 'was', '10000'), 'Gc Finance', 'gift_card_back') from cx;
select test.ok('the rest after the card has its part back', (select pg_temp.back(id) like 'Refund $41.25 on cancelled order Z-%' from cx), (select pg_temp.back(id) from cx));
select pg_temp.d(jsonb_build_object('id', id, 'do', 'refund', 'amount', '41.25', 'reference', 'CA3002'), 'Gc Finance', 'order_payment') from cx;
select test.ok('and it closes with the last part', (select pg_temp.back(id) is null from cx));
