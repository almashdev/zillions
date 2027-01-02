-- 0250 (invoices-to-anyone): an invoice without an order. The money below was worked out by hand first.
select test.suite('invoices');
create temp table keep_iv as select key, value from zil.settings;
select test.mk_staff('Ina Money', 'finance'), test.mk_staff('Ada Admin', 'admin'), test.mk_staff('Sid Sales', 'sales'), test.mk_staff('Pia Prod', 'production'), test.mk_staff('Sue Support', 'support');
update zil.settings set value = value || '{"etransfer_email": "pay@example.test"}' where key = 'invoice';
create function pg_temp.fin(p_do text, p jsonb, p_who text default 'Ina Money', p_tier text default 'staff_do') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_tier, p_do, p) $$;
create function pg_temp.save(k text, p jsonb) returns jsonb language sql as $$ select pg_temp.fin('invoice_save', '{"name": "Ivy Event", "email": "iv1@example.test", "province": "ON", "what_1": "Booth set up", "qty_1": "3", "price_1": "100", "what_2": "Design, by the hour", "qty_2": "1.5", "price_2": "$80.00", "what_3": "Thank you", "price_3": "-20"}'::jsonb || jsonb_build_object('id', test.id(k)) || p) $$;
create function pg_temp.act(k text, p_do text, p jsonb default '{}', p_who text default 'Ina Money') returns jsonb language sql as $$ select pg_temp.fin('invoice_act', jsonb_build_object('id', test.id(k), 'do', p_do) || p, p_who) $$;
create function pg_temp.pay(k text, p_amount text, p_ref text, p jsonb default '{}') returns jsonb language sql as $$ select pg_temp.act(k, 'payment', jsonb_build_object('amount', p_amount, 'reference', p_ref, 'accepted', 'on') || p) $$;
create function pg_temp.i(k text) returns zil.invoices language sql as $$ select x from zil.invoices x where id = test.id(k) $$;
create function pg_temp.st(k text) returns text language sql as $$ select app.invoice_state(x) || ' ' || app.invoice_balance(x) from zil.invoices x where id = test.id(k) $$;
create function pg_temp.mails(k text) returns text language sql as $$ select coalesce(string_agg(j.template || coalesce(':' || (vars ->> 'what'), ''), ', ' order by j.created_at), '') from zil.email_jobs j where vars ->> 'token' = (pg_temp.i(k)).token $$;
-- what stands in the books for this invoice, by account: above zero is a credit
create function pg_temp.books(k text) returns text language sql as $$ select coalesce(string_agg(a || '=' || c, ' ' order by a), '') from (select l.account_code a, sum(l.credit_cents - l.debit_cents) c from zil.journal_lines l join zil.journal j on j.id = l.journal_id join zil.invoice_events e on j.source_key = 'inv:' || e.id where e.invoice_id = test.id(k) group by 1 having sum(l.credit_cents - l.debit_cents) <> 0) x $$;
create function pg_temp.todo(k text, p text) returns text language sql as $$ select string_agg(title || ' | ' || role || ' | ' || case when done_at is null then 'open' else 'done' end, ' & ') from app.todo where source = p || ':' || test.id(k) $$;

-- 1. who may, and what is refused
select test.throws('Sales reads invoices and writes none', $$ select app.door(test.id('staff:Sid Sales'), 'aal2', 'staff_do', 'invoice_save', '{}') $$, 'This is for Finance and Admin.');
select test.throws('Production does not read them', $$ select pg_temp.fin('invoice', jsonb_build_object('id', test.id('iv a')), 'Pia Prod', 'staff_read') $$, 'This is for Admin, Finance, Sales and Support.');
select test.throws('no name', $$ select pg_temp.save('iv a', '{"name": " "}') $$, 'Write who the invoice is for.');
select test.throws('no email', $$ select pg_temp.save('iv a', '{"email": "nobody"}') $$, 'Write the email the invoice goes to.');
select test.throws('no province', $$ select pg_temp.save('iv a', '{"province": "ZZ"}') $$, 'Choose the province. It sets the tax.');
select test.throws('a due day in the past', $$ select pg_temp.save('iv a', '{"due_on": "2020-01-01"}') $$, 'Choose a due day from today on');
select test.throws('a line without a price', $$ select pg_temp.save('iv a', '{"price_1": ""}') $$, 'Give the price of "Booth set up" in dollars');
select test.throws('no tax needs its reason', $$ select pg_temp.save('iv a', '{"no_tax": "on"}') $$, 'Say why there is no tax');
select test.eq('and nothing was written', (select count(*) from zil.invoices where id = test.id('iv a')), 0::bigint);

-- 2. the draft: 3 x 100.00 + 1.5 x 80.00 - 20.00 = 400.00, HST 13% = 52.00, together 452.00
select pg_temp.save('iv a', '{}'); select pg_temp.save('iv a', '{}');
select test.eq('the sums of Ontario', (select subtotal_cents || ' ' || tax_cents || ' ' || pst_cents || ' ' || total_cents || ' ' || tax_label from zil.invoices where id = test.id('iv a')), '40000 5200 0 45200 HST 13% (Ontario)');
select test.eq('a second press made no second draft, and a draft has no number and no email', (select count(*) || ' ' || coalesce((pg_temp.i('iv a')).number, 'none') || ' ' || pg_temp.mails('iv a') from zil.invoices where email = 'iv1@example.test'), '1 none ');
select test.ok('a draft has no page', app.invoice_public((pg_temp.i('iv a')).token) is null);
select pg_temp.save('iv bc', '{"province": "BC", "email": "iv2@example.test", "what_1": "Sign", "qty_1": "", "price_1": "99.99", "what_2": "", "price_2": "", "what_3": "", "price_3": ""}');
select test.eq('British Columbia: GST 5.00 and PST 7.00 on 99.99', (select subtotal_cents || ' ' || tax_cents || ' ' || pst_cents || ' ' || total_cents || ' ' || tax_label from zil.invoices where id = test.id('iv bc')), '9999 500 700 11199 GST 5% and PST 7% (British Columbia)');
select pg_temp.save('iv us', '{"email": "iv3@example.test", "no_tax": "on", "no_tax_why": "Outside Canada"}');
select test.eq('no tax, with the reason on it', (select tax_cents || ' ' || total_cents || ' ' || no_tax_why from zil.invoices where id = test.id('iv us')), '0 40000 Outside Canada');
select pg_temp.act('iv us', 'line_add', '{"what": "Delivery", "price": "15"}'); select pg_temp.act('iv us', 'line_remove', '{"line": "3"}');
select test.eq('a line is added and one is taken off a draft', (pg_temp.i('iv us')).total_cents, 43500::bigint);
select pg_temp.save('iv none', '{"price_1": "10", "qty_1": "1", "price_2": "0", "price_3": "-10"}');
select test.throws('an invoice of nothing is not sent', $$ select pg_temp.act('iv none', 'send') $$, 'Add a line with a price first.');
select pg_temp.act('iv none', 'discard');
select test.ok('a draft can be thrown away', (pg_temp.i('iv none')).id is null);

-- 3. sent
select pg_temp.act('iv a', 'send'); select pg_temp.act('iv a', 'send');
select test.ok('it has its number', (pg_temp.i('iv a')).number ~ '^ZI-[0-9]{4,}$');
select test.eq('one email, however often the button was pressed', pg_temp.mails('iv a'), 'customer_invoice');
select test.eq('it is a money email, which cannot be turned off', (select topic || ' ' || locked from app.notify_class('customer_invoice_reminder')), 'money true');
select test.throws('a sent invoice does not change', $$ select pg_temp.save('iv a', '{"price_1": "1"}') $$, 'was sent, so it does not change any more');
select test.throws('nor does it lose a line', $$ select pg_temp.act('iv a', 'line_remove', '{"line": "1"}') $$, 'was sent, so it does not change any more');
select test.eq('the page of the customer', (select concat_ws(' ', v ->> 'state', v ->> 'balance_cents', v ->> 'etransfer_email', v ? 'events', v ? 'customer_id') from (select app.invoice_public((pg_temp.i('iv a')).token) v) x), 'open 45200 pay@example.test f f');
select test.ok('another token opens nothing', app.invoice_public(repeat('0', 48)) is null);

-- 4. money: 200.00 comes in. Of it 176.99 + 0.01 (the cent goes to the larger part) is the sale and 23.00 is HST
select test.throws('a payment is never recorded without a person who looked', $$ select pg_temp.pay('iv a', '200', 'IVREF01', '{"accepted": ""}') $$, 'Look at the bank account first.');
select test.throws('nor without a reference', $$ select pg_temp.pay('iv a', '200', '') $$, 'Write the reference the bank shows');
select pg_temp.pay('iv a', '200', 'IV ref01'); select pg_temp.pay('iv a', '200', 'ivref01');
select test.eq('a part is paid, once', pg_temp.st('iv a'), 'part_paid 25200');
select app.ledger_sweep(); select app.ledger_sweep();
select test.eq('in the books once: bank, sale and HST', pg_temp.books('iv a'), '1010=-20000 2200=2300 4030=17700');
select test.throws('the same reference on another invoice', $$ select pg_temp.act('iv bc', 'send'), pg_temp.pay('iv bc', '50', 'IVREF01') $$, 'That reference is already recorded on invoice ZI-');
select test.throws('void waits while money is on it', $$ select pg_temp.act('iv a', 'void', '{"reason": "Wrong person"}') $$, 'Money is on this invoice.');
-- a credit of 45.20 leaves 206.80 open; no money moved, so the books do not change
select test.throws('a credit says what for', $$ select pg_temp.act('iv a', 'credit', '{"amount": "45.20"}') $$, 'Say what the credit is for.');
select pg_temp.act('iv a', 'credit', '{"amount": "45.20", "reason": "One table was missing"}'); select pg_temp.act('iv a', 'credit', '{"amount": "45.20", "reason": "One table was missing"}');
select app.ledger_sweep();
select test.eq('a credit lowers what is open, once', pg_temp.st('iv a') || ' ' || pg_temp.books('iv a'), 'part_paid 20680 1010=-20000 2200=2300 4030=17700');
-- 252.00 comes in, 45.20 more than asked. Earned is 406.80: 360.00 sale and 46.80 HST. 45.20 goes back
select test.throws('more than is open needs its tick', $$ select pg_temp.pay('iv a', '252', 'IVREF02') $$, '$206.80 is open on');
select pg_temp.pay('iv a', '252', 'IVREF02', '{"over": "on"}');
select app.ledger_sweep();
select test.eq('what is above it waits to go back', pg_temp.st('iv a') || ' ' || pg_temp.books('iv a'), 'give_back -4520 1010=-45200 2200=4680 2400=4520 4030=36000');
select test.eq('Finance hears it', pg_temp.todo('iv a', 'invoice_back'), 'Give back $45.20 on invoice ' || (pg_temp.i('iv a')).number || ' | finance | open');
select test.ok('the To do opens the invoice', (select url = '/staff/invoices/' || test.id('iv a') from app.todo where source = 'invoice_back:' || test.id('iv a')));
select test.throws('not more than that', $$ select pg_temp.act('iv a', 'refund', '{"amount": "45.21", "reference": "IVOUT1", "sent": "on"}') $$, 'At most $45.20 goes back');
select test.throws('recorded after it left the bank', $$ select pg_temp.act('iv a', 'refund', '{"reference": "IVOUT1"}') $$, 'Send it from the bank first.');
select pg_temp.act('iv a', 'refund', '{"reference": "IVOUT1", "sent": "on"}'); select app.ledger_sweep();
select test.eq('all square', pg_temp.st('iv a') || ' ' || pg_temp.books('iv a') || ' ' || pg_temp.todo('iv a', 'invoice_back'), 'paid 0 1010=-40680 2200=4680 4030=36000 Give back $45.20 on invoice ' || (pg_temp.i('iv a')).number || ' | finance | done');
select test.eq('the emails, one for each thing that happened', pg_temp.mails('iv a'), 'customer_invoice, customer_invoice_payment, customer_invoice_changed:credit, customer_invoice_payment, customer_invoice_changed:refund');
select test.throws('nothing waits to go back now', $$ select pg_temp.act('iv a', 'refund', '{"amount": "1", "reference": "IVOUT2", "sent": "on"}') $$, 'No money waits to go back');
select test.ok('every entry balances', (select bool_and(d = c) from (select sum(debit_cents) d, sum(credit_cents) c from zil.journal_lines l join zil.journal j on j.id = l.journal_id where j.source_key like 'inv:%' group by j.id) x));
select test.eq('the statement of the month: in, tax and back', (select string_agg(concat_ws('=', l ->> 'label', l ->> 'cents'), ', ' order by l ->> 'label') from jsonb_array_elements(app.statement_lines(date_trunc('month', app.today())::date) -> 'lines') l where l ->> 'label' ~* 'invoice'),
  'Invoice money given back=4520, Paid on invoices without an order=45200, Sales tax inside the invoice payments=4680');

-- 5. a payment typed on the wrong invoice: it comes off, its books are turned back, and the reference is open for the right place
select pg_temp.act('iv bc', 'send');
select pg_temp.pay('iv bc', '111.99', 'IVREF03'); select app.ledger_sweep();
select test.eq('BC in the books', pg_temp.st('iv bc') || ' ' || pg_temp.books('iv bc'), 'paid 0 1010=-11199 2200=500 2210=700 4030=9999');
select test.throws('say what happened', $$ select pg_temp.act('iv bc', 'mistake', jsonb_build_object('event', (select id from zil.invoice_events where invoice_id = test.id('iv bc')))) $$, 'Say what happened.');
select pg_temp.act('iv bc', 'mistake', jsonb_build_object('event', (select id from zil.invoice_events where invoice_id = test.id('iv bc')), 'reason', 'It was for the other one')); select app.ledger_sweep();
select test.eq('it is off, in the books too', pg_temp.st('iv bc') || ' ' || pg_temp.books('iv bc'), 'open 11199 ');
select pg_temp.act('iv us', 'send'); select pg_temp.pay('iv us', '35', 'IVREF03');
select test.eq('and counts where it belongs', pg_temp.st('iv us'), 'part_paid 40000');
-- a reference of an invoice is taken everywhere
create temp table o as select (app.order_create(jsonb_build_object('name', 'Oda Order', 'email', 'iv9@example.test', 'speed_tier', 'standard', 'shipping_address', '{"line1":"9 Pay St","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', (select id from zil.products where sanmar_style = 'PC61'), 'color', 'White', 'sizes', '{"M": 10}'::jsonb, 'quantity', 10, 'print_method', 'dtg', 'locations', '["front"]'::jsonb, 'specs', '{"print_size":"medium"}'::jsonb, 'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 15000)))) ->> 'id')::uuid id;
select test.throws('an order does not take the e-Transfer of an invoice', format($$ select pg_temp.fin('order_payment', '{"id": "%s", "do": "payment", "accepted": "on", "amount": "10", "reference": "IVREF02"}') $$, id), 'already recorded on invoice ZI-') from o;
select pg_temp.fin('order_payment', jsonb_build_object('id', id, 'do', 'payment', 'accepted', 'on', 'amount', '10', 'reference', 'IVORD1')) from o;
select test.throws('nor an invoice the one of an order', $$ select pg_temp.pay('iv bc', '10', 'IVORD1') $$, 'That reference is already recorded on order Z');

-- 6. the bank's own email finds the invoice by its number, and a person records it from there
select app.bank_receipt_take(jsonb_build_object('ref', 'iv-1', 'amount_cents', 11199, 'sender_name', 'Somebody Else', 'memo', 'for ' || lower((pg_temp.i('iv bc')).number), 'bank_reference', 'IVBANK1', 'sent_at', now(), 'verified', true, 'deposited', true));
select test.eq('it is found', (select concat_ws(' ', x ->> 'item', x ->> 'number') from jsonb_array_elements(app.bank_receipt_list(test.id('staff:Ina Money')) -> 'waiting') x where x ->> 'bank_reference' = 'IVBANK1'), 'invoice:' || test.id('iv bc') || ' ' || (pg_temp.i('iv bc')).number);
select test.throws('the same money typed by hand is asked about first', $$ select pg_temp.pay('iv bc', '111.99', 'IVHAND') $$, 'waits on Money. Record it there.');
select app.bank_receipt_settle(jsonb_build_object('id', (select id from app.bank_receipt where ref = 'iv-1'), 'do', 'record', 'item', 'invoice:' || test.id('iv bc')), test.id('staff:Ina Money'));
select test.eq('paid', pg_temp.st('iv bc'), 'paid 0');
select test.throws('what the bank proved stays', $$ select pg_temp.act('iv bc', 'mistake', jsonb_build_object('reason', 'Typed wrong', 'event', (select id from zil.invoice_events where invoice_id = test.id('iv bc') and kind = 'payment' and undone_at is null))) $$, 'The bank''s own email says this money came in');

-- 7. reminders: 3 days before, then 3, 10 and 21 days late; then a person
create function pg_temp.at_day(k text, n integer) returns text language plpgsql as $$ declare r jsonb; begin
  update zil.invoices set due_on = app.today() - n, sent_at = now() - interval '60 days', reminded_at = reminded_at - interval '2 days' where id = test.id(k); r := app.invoices_remind();
  return (select count(*) from zil.email_jobs j where j.template = 'customer_invoice_reminder' and vars ->> 'token' = (pg_temp.i(k)).token)::text; end $$;
select pg_temp.save('iv r', '{"email": "iv4@example.test"}'); select pg_temp.act('iv r', 'send');
update zil.invoices set due_on = app.today() + 2 where id = test.id('iv r'); select app.invoices_remind();
select test.eq('nobody is reminded of what was sent today', pg_temp.mails('iv r'), 'customer_invoice');
create function pg_temp.again(k text) returns void language sql as $$ update zil.email_jobs set dedupe_key = dedupe_key || ':' || id where template = 'customer_invoice_reminder' and dedupe_key ~ ':\d{4}-\d\d-\d\d$' $$;   -- the key holds the day, and every day here is today
select test.eq('five days before: not yet', pg_temp.at_day('iv r', -5), '0');
select test.eq('three days before', pg_temp.at_day('iv r', -3), '1'); select pg_temp.again('iv r');
select test.eq('not again the day after', pg_temp.at_day('iv r', -2), '1');
select test.eq('not on the first day after it was due', pg_temp.at_day('iv r', 1), '1');
select test.eq('three days late', pg_temp.at_day('iv r', 3), '2'); select pg_temp.again('iv r');
select test.eq('ten days late', pg_temp.at_day('iv r', 11), '3'); select pg_temp.again('iv r');
select test.ok('no To do yet', pg_temp.todo('iv r', 'invoice_late') is null);
select test.eq('the last one', pg_temp.at_day('iv r', 21), '4'); select pg_temp.again('iv r');
select test.eq('a person takes over', pg_temp.todo('iv r', 'invoice_late'), 'Call about invoice ' || (pg_temp.i('iv r')).number || ': $452.00 is 21 days late | finance | open');
select test.eq('and nothing more goes by itself', pg_temp.at_day('iv r', 30), '4');
select pg_temp.act('iv r', 'due', jsonb_build_object('due_on', app.today() + 20));
select test.ok('a later due day closes the To do', pg_temp.todo('iv r', 'invoice_late') like '%| done');
select test.eq('after a payment the next step waits two days', (select pg_temp.pay('iv r', '52', 'IVREF08') is not null)::text || ' ' || pg_temp.at_day('iv r', 3), 'true 4');
select test.throws('a reminder by hand not twice a day', $$ select pg_temp.act('iv us', 'remind'), pg_temp.act('iv us', 'remind') $$, 'A reminder went out in the last 24 hours.');

-- 8. who owes, and the list
create temp table w as select x from jsonb_array_elements(app.invoices_owing(test.id('staff:Sue Support')) -> 'people') x;
select test.eq('one person, by how late it is', (select concat_ws(' ', x ->> 'owed_cents', x ->> 'd30_cents', x ->> 'not_due_cents', x -> 'items' -> 0 ->> 'number') from w where x ->> 'email' = 'iv4@example.test'), '40000 40000 0 ' || (pg_temp.i('iv r')).number);
select test.ok('who paid is not on it', not exists (select 1 from w where x ->> 'email' in ('iv1@example.test', 'iv2@example.test')));
select test.ok('orders are on it too', (select count(*) from w cross join lateral jsonb_array_elements(x -> 'items') y where y ->> 'kind' = 'order') = (select count(*) from zil.orders o where status <> 'new' and app.order_owed(o) > 0));
select test.eq('the list and the sheet say the same total', (pg_temp.fin('invoices', '{}', 'Sid Sales', 'staff_read') ->> 'owing_cents'), app.invoices_owing(test.id('staff:Ina Money')) ->> 'total_cents');
select test.eq('found by its number', (select string_agg(r ->> 'kind' || ' ' || (r ->> 'status'), ',') from jsonb_array_elements(pg_temp.fin('invoices', jsonb_build_object('q', (pg_temp.i('iv a')).number), 'Ina Money', 'staff_read') -> 'rows') r), 'invoice paid');
select test.eq('a percent sign finds nothing', (select jsonb_array_length(pg_temp.fin('invoices', '{"q": "%"}', 'Ina Money', 'staff_read') -> 'rows')), 0);

-- 9. void, copy, and the customer's own list
select pg_temp.save('iv v', '{"email": "iv9@example.test"}'); select pg_temp.act('iv v', 'send');
select test.eq('it is in the customer''s account', (select string_agg(x ->> 'number', ',') from jsonb_array_elements(app.account_invoices((select customer_id from zil.orders join o using (id)))) x), (pg_temp.i('iv v')).number);
select test.ok('and holds back the removal of their data', (select app.customer_remove_waits(customer_id)::text like '%Invoice ' || (pg_temp.i('iv v')).number || ' is not paid%' from zil.orders join o using (id)));
select test.throws('void says why', $$ select pg_temp.act('iv v', 'void') $$, 'Say why it is void.');
select pg_temp.act('iv v', 'void', '{"reason": "The event was called off"}');
select test.eq('void owes nothing and its page says why', (select concat_ws(' ', v ->> 'state', v ->> 'balance_cents', v ->> 'void_reason') from (select app.invoice_public((pg_temp.i('iv v')).token) v) x), 'void 0 The event was called off');
select test.throws('nothing is paid on it', $$ select pg_temp.pay('iv v', '10', 'IVREF09') $$, 'is void.');
create temp table cp as select (pg_temp.act('iv v', 'copy') ->> 'id')::uuid id;
select test.eq('a copy is a new draft with the same lines', (select i.status || ' ' || i.total_cents || ' ' || coalesce(i.number, 'none') from zil.invoices i join cp using (id)), 'draft 45200 none');
select test.eq('the hub''s totals have the invoices: in less what never came, and what went back', (select (v ->> 'refunds_cents')::bigint >= 4520 and (v ->> 'gross_cents')::bigint >= 45200 + 11199 + 3500 + 5200 from (select app.internal_money_summary(app.today(), app.today()) v) x), true);
-- 10. one reference counts once: letters and digits only, however it is written and whatever way it came
create function pg_temp.keep(k text, p_cents text default '100') returns void language plpgsql as $$ begin perform pg_temp.save(k, jsonb_build_object('email', replace(k, ' ', '') || '@example.test', 'price_1', p_cents, 'qty_1', '1', 'what_2', '', 'price_2', '', 'what_3', '', 'price_3', '')); perform pg_temp.act(k, 'send'); end $$;
select pg_temp.keep('iv k1'), pg_temp.keep('iv k2'), pg_temp.keep('iv k3');
select pg_temp.pay('iv k1', '20', 'RV-20 2');
select test.throws('the same transfer as a bank transfer', $$ select pg_temp.pay('iv k2', '20', 'rv202', '{"how": "bank"}') $$, 'already recorded on invoice ZI-');
select test.throws('on an order without the sign', format($$ select pg_temp.fin('order_payment', '{"id": "%s", "do": "payment", "accepted": "on", "amount": "10", "reference": "RV202"}') $$, id), 'already recorded on invoice ZI-') from o;
select pg_temp.fin('order_payment', jsonb_build_object('id', id, 'do', 'payment', 'accepted', 'on', 'amount', '5', 'reference', 'CA-77')) from o;
select test.throws('two orders do not share it either', format($$ select pg_temp.fin('order_payment', '{"id": "%s", "do": "payment", "accepted": "on", "amount": "5", "reference": "CA77"}') $$, id), 'already recorded on order Z') from o;
select pg_temp.pay('iv k1', '30', '101', '{"how": "cheque"}');
select test.throws('a cheque number is asked about', $$ select pg_temp.pay('iv k2', '30', '101', '{"how": "cheque"}') $$, 'another cheque with this number');
select pg_temp.pay('iv k2', '30', '101', '{"how": "cheque", "another": "on"}'); select pg_temp.pay('iv k2', '30', '101', '{"how": "cheque", "another": "on"}');
select test.eq('another person''s cheque 101 counts, once', pg_temp.st('iv k2'), 'part_paid 8300');
select test.throws('the tick is for cheques only', $$ select pg_temp.pay('iv k3', '20', 'RV202', '{"another": "on"}') $$, 'already recorded on invoice ZI-');
-- 11. nobody is reminded while a bank email that may be their payment waits
select pg_temp.keep('iv w1'); update zil.invoices set sent_at = now() - interval '60 days', due_on = app.today() - 30 where id = test.id('iv w1');
select app.bank_receipt_take(jsonb_build_object('ref', 'iv-w', 'amount_cents', 11300, 'sender_name', 'Somebody Else', 'memo', 'for ' || (pg_temp.i('iv w1')).number || ' and ZI-999999', 'bank_reference', 'IVWAIT1', 'sent_at', now(), 'verified', true, 'deposited', true));
select test.eq('it waits for a person', (select status from app.bank_receipt where ref = 'iv-w'), 'new');
select app.invoices_remind();
select test.eq('no reminder and no To do to call them', pg_temp.mails('iv w1') || coalesce(pg_temp.todo('iv w1', 'invoice_late'), ''), 'customer_invoice');
select test.throws('nor by the button', $$ select pg_temp.act('iv w1', 'remind') $$, 'A bank email that may be this payment waits on Money');
select app.bank_receipt_settle(jsonb_build_object('id', (select id from app.bank_receipt where ref = 'iv-w'), 'do', 'ignore', 'note', 'Not for us', 'reason', 'Not for us'), test.id('staff:Ina Money'));
select app.invoices_remind();
select test.eq('when it was not theirs the reminder goes', pg_temp.mails('iv w1'), 'customer_invoice, customer_invoice_reminder');
-- 12. the hub's days are the hub's sum, and orders keep their average
select test.eq('the days add up to the sum', (select (app.internal_money_days(app.today(), app.today()) -> 0) - array['day']), app.internal_money_summary(app.today(), app.today()) - array['from', 'to']);
-- 13. the company model counts what was earned: 113.00 in is 100.00 of sales, and money above an invoice is none
create function pg_temp.sales() returns bigint language sql as $$ select coalesce((g ->> '4000')::bigint, 0) + coalesce((g ->> '4010')::bigint, 0) + coalesce((g ->> '4030')::bigint, 0) - coalesce((g ->> '2200')::bigint, 0) from (select app.finance_model_actuals() -> -1 -> 'gl' g) x $$;
create temp table s0 as select pg_temp.sales() v;
select pg_temp.pay('iv k3', '113', 'IVSALE1');
select test.eq('a paid invoice of 113.00 adds 100.00', pg_temp.sales() - v, 10000::bigint) from s0;
select pg_temp.pay('iv k3', '50', 'IVSALE2', '{"over": "on"}');
select test.eq('50.00 above it adds nothing', pg_temp.sales() - v, 10000::bigint) from s0;
select pg_temp.act('iv k3', 'refund', '{"amount": "50", "reference": "IV-OUT 77", "sent": "on"}');
select test.eq('and its way back takes nothing off', pg_temp.sales() - v, 10000::bigint) from s0;
-- 14. a person whose data is removed: their pages end, what the books need stays
select pg_temp.save('iv g1', '{"email": "iv.gone@example.test"}'), pg_temp.save('iv g2', '{"email": "iv.gone@example.test", "address": "1 Test St"}'), pg_temp.save('iv g3', '{"email": "iv.gone@example.test"}');
select pg_temp.act('iv g1', 'send'), pg_temp.act('iv g2', 'send');
select pg_temp.pay('iv g1', '452', 'IVGONE1');
create temp table gone as select app.customer_upsert('iv.gone@example.test', 'Ivy Event') id; create temp table tok as select id, token from zil.invoices where email = 'iv.gone@example.test';
update zil.customers set deletion_requested_at = now() where id = (select id from gone);
select test.ok('an open invoice sent before the account holds it back', (select app.customer_remove_waits(id)::text like '%is not paid%' from gone));
select pg_temp.act('iv g2', 'void', '{"reason": "Called off by them"}');
select app.door(test.id('staff:Ada Admin'), 'aal2', 'staff_do', 'customer_remove', jsonb_build_object('id', id)) from gone;
select test.ok('the links in old emails end', not exists (select 1 from tok where app.invoice_public(token) is not null));
select test.eq('the paid one stays for the books, the other is blank, the draft is gone', (select string_agg(name || ' ' || (email = 'iv.gone@example.test') || ' ' || coalesce(address, '-') || ' ' || (lines -> 0 ->> 'what'), ', ' order by paid_cents desc) from zil.invoices where id in (select id from tok)), 'Ivy Event false - Booth set up, Account removed false - Removed');
-- 15. one transfer out of the bank counts once: paid back to staff, or given back to a customer
select pg_temp.pay('iv k3', '9', 'IVSALE3', '{"over": "on"}');
select pg_temp.fin('expense_add', jsonb_build_object('spent_on', app.today(), 'category', 'samples', 'amount', '7', 'vendor', 'Glue place', 'paid_by', test.id('staff:Ina Money')));
select pg_temp.fin('expense_repay', jsonb_build_object('staff', test.id('staff:Ina Money'), 'reference', 'IV-OUT 5', 'sent', 'on', 'amount', '7'));
select test.throws('paid back to staff, so not to a customer', $$ select pg_temp.act('iv k3', 'refund', '{"amount": "7", "reference": "ivout5", "sent": "on"}') $$, 'already recorded on the pay back to Ina Money');
select pg_temp.act('iv k3', 'refund', '{"amount": "9", "reference": "ivout6", "sent": "on"}');
select pg_temp.fin('expense_add', jsonb_build_object('spent_on', app.today(), 'category', 'samples', 'amount', '9', 'vendor', 'Glue place', 'paid_by', test.id('staff:Ina Money')));
select test.throws('and the other way round', format($$ select pg_temp.fin('expense_repay', '{"staff": "%s", "reference": "IV OUT-6", "sent": "on", "amount": "9"}') $$, test.id('staff:Ina Money')), 'already recorded on invoice ZI-');
select test.ok('the web role calls three of them only', (select string_agg(p.proname, ',' order by p.proname) = 'account_invoices,invoice_public,invoices_remind' from pg_proc p where p.pronamespace = 'app'::regnamespace and (p.proname like 'invoice\_%' or p.proname in ('invoices_of', 'account_invoices', 'invoices_remind', 'invoices_owing')) and has_function_privilege('service_role', p.oid, 'execute')));
update zil.settings t set value = k.value from keep_iv k where k.key = t.key and t.value <> k.value;
