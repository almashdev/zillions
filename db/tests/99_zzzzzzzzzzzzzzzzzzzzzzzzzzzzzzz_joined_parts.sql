-- What the parts of this release do together: one e-Transfer counts once across invoices and gift cards, and a person's invoices and calls follow
-- their account, when it is joined with another one and when it is removed (0241, 0244, 0248, 0250).
select test.suite('joined parts');
create temp table keep_jp as select key, value from zil.settings;
select test.mk_staff('Jp Finance', 'finance') as fin, test.mk_staff('Jp Admin', 'admin') as adm, test.mk_staff('Jp Sales', 'sales') as sal, test.mk_staff('Jp Seller', 'sales') as sal2 \gset
update zil.settings set value = value || '{"etransfer_email": "pay@example.test"}' where key = 'invoice';
update zil.settings set value = value || '{"enabled": true}' where key = 'gift_cards';
create function pg_temp.d(p_name text, p jsonb, p_who text default 'Jp Finance') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', 'staff_do', p_name, p) $$;
create function pg_temp.bill(k text, p_mail text) returns uuid language plpgsql as $$ begin
  perform pg_temp.d('invoice_save', jsonb_build_object('new_id', test.id(k), 'id', test.id(k), 'name', 'Joy Person', 'email', p_mail, 'address', '9 Test St', 'province', 'ON', 'what_1', 'Booth', 'qty_1', '1', 'price_1', '100', 'due_on', app.today() + 14));
  perform pg_temp.d('invoice_act', jsonb_build_object('id', test.id(k), 'do', 'send')); return test.id(k); end $$;
create function pg_temp.pay(k text, p_ref text) returns jsonb language sql as $$ select pg_temp.d('invoice_act', jsonb_build_object('id', test.id(k), 'do', 'payment', 'amount', '113', 'reference', p_ref, 'accepted', 'on', 'method', 'etransfer')) $$;
create function pg_temp.card(p_mail text) returns uuid language plpgsql as $$ declare t text := app.gift_card_request(jsonb_build_object('dollars', '100', 'name', 'Joy Person', 'email', p_mail, 'for', 'me')) ->> 'token'; begin return (select id from zil.gift_cards where token = t); end $$;
create function pg_temp.cardpaid(p_id uuid, p_ref text) returns jsonb language sql as $$ select pg_temp.d('gift_card', jsonb_build_object('id', p_id, 'do', 'paid', 'reference', p_ref, 'accepted', 'on')) $$;

-- 1. one e-Transfer
select pg_temp.bill('jp a', 'jp1@example.test') is not null, pg_temp.bill('jp b', 'jp1@example.test') is not null; select pg_temp.card('jp1@example.test') as g1, pg_temp.card('jp1@example.test') as g2 \gset
select pg_temp.pay('jp a', 'JPONE1') is not null;
select test.throws('paid an invoice, so it pays no gift card', format($$ select pg_temp.cardpaid(%L, 'jp one 1') $$, :'g1'), 'already recorded on invoice ZI-');
select pg_temp.cardpaid(:'g1', 'JPTWO2') is not null;
select test.throws('paid a gift card, so it pays no invoice', $$ select pg_temp.pay('jp b', 'JP-TWO-2') $$, 'already recorded on gift card GC-');
select test.eq('the second card and the second invoice wait', (select g.status from zil.gift_cards g where g.id = :'g2') || ' ' || (select app.invoice_state(i) from zil.invoices i where i.id = test.id('jp b')), 'waiting open');

-- 2. a call of a seller who left is seen by Sales with its number hidden; the seller's own shows it
insert into app.lead (name, email, phone, kind, owner_id) values ('Joy Person', 'jp2@example.test', '+14165550188', 'quote', :'sal') returning id as lead \gset
insert into zil.meeting_links (token, staff_id, lead_id, name, email, phone, topic, expires_at) values (repeat('7', 48), :'sal', :'lead', 'Joy Person', 'jp2@example.test', '+14165550188', 'Your hoodies', now() + interval '9 days') returning id as link \gset
insert into zil.meetings (link_id, staff_id, starts_at, ends_at, phone, note) values (:'link', :'sal', now() + interval '2 days', now() + interval '2 days 30 minutes', '+14165550188', 'After lunch');
create function pg_temp.seen(p_who text) returns text language sql as $$ select c ->> 'phone' from jsonb_array_elements(app.door(test.id('staff:' || p_who), 'aal2', 'staff_read', 'meetings', '{}') -> 'calls') c where c ->> 'who' = 'Joy Person' $$;
select test.eq('who holds the call reads the number', pg_temp.seen('Jp Sales'), '+14165550188');
update app.staff set suspended_at = now() where id = :'sal';
select test.eq('a colleague who may take it over reads that there is one', pg_temp.seen('Jp Seller'), app.phone_hidden('+14165550188'));
select test.eq('an Admin reads it', pg_temp.seen('Jp Admin'), '+14165550188');

-- 3. two accounts of one person become one
select app.customer_upsert('jp1@example.test', 'Joy Person') as k, app.customer_upsert('jp2@example.test', 'Joy Person') as g \gset
select pg_temp.bill('jp c', 'jp2@example.test') is not null; select token as t_c from zil.invoices where id = test.id('jp c') \gset
update zil.customers set email_verified = true where id in (:'k', :'g');
select test.ok('the look names the invoice', app.customer_merge_what(c)::text like '%1 invoice%') from zil.customers c where c.id = :'g';
select app.customer_merge_do(:'k', 'jp2@example.test', :'adm') is not null;
select test.eq('the invoice and the call are with the account that stays', (select (customer_id = :'k') || ' ' || email from zil.invoices where id = test.id('jp c')) || ' ' || (select email from zil.meeting_links where id = :'link'), 'true jp1@example.test jp1@example.test');
select test.ok('and it is in their list', app.account_invoices(:'k')::text like '%' || :'t_c' || '%');

-- 4. and when it is removed, nothing of the person stays, also under the second address
select pg_temp.bill('jp d', 'jp2@example.test') is not null; update zil.invoices set customer_id = null where id = test.id('jp d'); select pg_temp.card('jp2@example.test') as g3 \gset
update zil.customers set deletion_requested_at = now() where id = :'k';
select test.ok('open invoices of both addresses and the booked call come first', app.customer_remove_waits(:'k')::text like '%Invoice%Invoice%Invoice%' and app.customer_remove_waits(:'k')::text like '%A call is booked for%');
select pg_temp.d('invoice_act', jsonb_build_object('id', test.id(x), 'do', 'void', 'reason', 'Called off')) is not null from unnest(array['jp b', 'jp c', 'jp d']) x;
update zil.meetings set status = 'cancelled', cancelled_by = 'staff', why = 'Not needed' where link_id = :'link';
select test.eq('then nothing waits', app.customer_remove_waits(:'k'), '{}'::text[]);
select pg_temp.d('customer_remove', jsonb_build_object('id', :'k'), 'Jp Admin') is not null;
select test.eq('no call, no address and no open card is left', (select count(*) from zil.meeting_links where id = :'link' or email like 'jp_@example.test') || ' ' || (select count(*) from zil.invoices where email like 'jp_@example.test' or id in (test.id('jp c'), test.id('jp d')) and address is not null)
  || ' ' || (select count(*) from zil.gift_cards where buyer_email like 'jp_@example.test') || ' ' || (select status from zil.gift_cards where id = :'g3'), '0 0 0 cancelled');
select test.ok('the old link of the invoice ends', app.invoice_public(:'t_c') is null);
update zil.settings t set value = k.value from keep_jp k where k.key = t.key and t.value <> k.value;
