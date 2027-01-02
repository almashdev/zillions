-- 0236 A phone number is shown only to who needs it, and each look is written down (REQ-157).
select test.suite('phone hidden');
insert into app.staff (id, email, name, role) select test.id('ph:' || r), r || '.ph@example.test', initcap(r) || ' Hide', case r when 'sales2' then 'sales' else r end from unnest(array['admin', 'sales', 'sales2', 'support', 'production', 'finance']) r;
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('ph:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.say(p_who text, p_call text, p_name text, p jsonb) returns text language plpgsql as $$ declare v jsonb; begin v := pg_temp.d(p_who, p_call, p_name, p); return coalesce(v ->> 'message', v ->> 'phone', 'ok'); exception when others then return sqlerrm; end $$;
insert into zil.customers (id, email, name, phone) values (test.id('ph:c'), 'hal@ph-client.ca', 'Hal Hide', '+15555550142');
insert into zil.orders (id, number, token, tenant_id, customer_id, customer_name, status, total_cents, subtotal_cents, shipping_cents, tax_cents, shipping_address, province)
values (test.id('ph:o'), 'Z-880077', md5('ph:o'), (select id from zil.tenants where is_zillions limit 1), test.id('ph:c'), 'Hal Hide', 'paid', 5000, 5000, 0, 0, '{"phone": "+15555550142"}', 'ON');
insert into app.lead (id, name, email, phone, message, kind, owner_id) values (test.id('ph:l'), 'Lia Hide', 'lia@ph-client.ca', '+15555550143', 'Please call', 'quote', test.id('ph:sales'));
insert into app.chat_conversation (id, name, phone, status) values (test.id('ph:chat'), 'Chad Hide', '+15555550144', 'human');
create function pg_temp.has(p_who text, p_name text, p jsonb) returns text language sql as $$ select case when v ~ '555-?555-?01(42|43|44)' or v ~ '5555550' then 'number' when v like '%•••%' then 'hidden' else 'none' end from (select pg_temp.d(p_who, 'staff_read', p_name, p)::text as v) x $$;
create function pg_temp.all_of(p_name text, p jsonb) returns text language sql as $$ select string_agg(pg_temp.has(r, p_name, p), ' ' order by o) from unnest(array['admin', 'support', 'sales', 'production', 'finance']) with ordinality x(r, o) $$;
select test.eq('an order', pg_temp.all_of('order', jsonb_build_object('id', test.id('ph:o'))), 'number number hidden hidden hidden');
select test.eq('a customer', pg_temp.all_of('customer', jsonb_build_object('id', test.id('ph:c'))), 'number number hidden hidden hidden');
select test.eq('the lead of Sales', pg_temp.has('sales', 'lead', jsonb_build_object('id', test.id('ph:l'))) || ' ' || pg_temp.has('admin', 'lead', jsonb_build_object('id', test.id('ph:l'))), 'hidden number');
select test.eq('the list of leads', pg_temp.has('sales', 'leads', '{"status": "new"}'), 'hidden');
select test.eq('what stands there', pg_temp.d('sales', 'staff_read', 'lead', jsonb_build_object('id', test.id('ph:l'))) ->> 'phone', '(555) ••• ••43');
select test.eq('the chat desk', concat_ws(' ', app.chat_thread(test.id('ph:sales'), jsonb_build_object('id', test.id('ph:chat')))::text like '%••44%', app.chat_thread(test.id('ph:support'), jsonb_build_object('id', test.id('ph:chat')))::text like '%+15555550144%'), 't t') where exists (select 1 from pg_proc where proname = 'chat_thread');

select test.eq('Sales sees the number of their own lead by pressing', pg_temp.say('sales', 'staff_do', 'phone_show', jsonb_build_object('id', test.id('ph:l'))), '(555) 555-0143');
select test.eq('it is written down, without the number', (select string_agg(subject || ' ' || detail::text, ',') from app.audit_log where action = 'phone.shown' and actor = test.id('ph:sales')::text), 'lead:' || test.id('ph:l') || ' {"ends": "43"}');
select test.eq('not that of a colleague', pg_temp.say('sales2', 'staff_do', 'phone_show', jsonb_build_object('id', test.id('ph:l'))), 'That lead does not exist.');
select test.eq('Production: on an order, not on a customer', pg_temp.say('production', 'staff_do', 'phone_show', jsonb_build_object('order', test.id('ph:o'))) || '|' || pg_temp.say('production', 'staff_do', 'phone_show', jsonb_build_object('customer', test.id('ph:c'))), '(555) 555-0142|Production and Finance call about an order. Open the order.');
select test.ok('thirty in an hour', (select bool_and(pg_temp.say('sales', 'staff_do', 'phone_show', jsonb_build_object('order', test.id('ph:o'))) = '(555) 555-0142') from generate_series(1, 29)));
select test.ok('then no more', pg_temp.say('sales', 'staff_do', 'phone_show', jsonb_build_object('order', test.id('ph:o'))) like 'You opened a lot of numbers this hour.%');
select test.eq('a call from the page still works: the server has the number', pg_temp.say('sales', 'staff_read', 'lead_call', jsonb_build_object('order', test.id('ph:o'))), '+15555550142');

-- a hidden number never becomes the number
select pg_temp.d('sales', 'staff_do', 'quote_save', jsonb_build_object('name', 'Hal Hide', 'email', 'hal@ph-client.ca', 'phone', '(555) ••• ••42', 'speed_tier', 'standard', 'valid_days', 14, 'lines', '[{"description": "Shirts", "quantity": 20, "unit_cents": 1500, "setup_cents": 0, "print_method": "dtg", "unit_price": "15", "setup_price": "0"}]'::jsonb));
select test.eq('a quote keeps the real one', (select l.phone from app.lead l where l.email = 'hal@ph-client.ca' order by l.created_at desc limit 1), '+15555550142');
-- a name that is missing is not filled with the number in full
insert into app.lead (id, phone, message, kind) values (test.id('ph:bare'), '+15555550145', 'Ring me about hats', 'quote');
insert into app.chat_conversation (id, phone, status) values (test.id('ph:bare2'), '+15555550146', 'human');
insert into app.chat_message (conversation_id, sender, body) values (test.id('ph:bare2'), 'visitor', 'Ring me about socks');
create function pg_temp.names(p_who text, p jsonb) returns text language sql as $$ select string_agg(distinct x[1], ' ' order by x[1]) from regexp_matches(pg_temp.d(p_who, 'staff_read', 'inbox', p)::text, '(\+155555501(?:45|46)|\(555\) ••• ••4[56])', 'g') x $$;
select test.eq('the inbox: list, search and conversation', concat_ws(' | ', pg_temp.names('sales', '{"what": "list"}'), pg_temp.names('sales', '{"what": "list", "q": "5555550145"}'), pg_temp.names('sales', jsonb_build_object('what', 'thread', 'c', 'lead:' || test.id('ph:bare'))), pg_temp.names('sales', jsonb_build_object('what', 'thread', 'c', 'chat:' || test.id('ph:bare2')))),
  '(555) ••• ••45 (555) ••• ••46 | (555) ••• ••45 | (555) ••• ••45 | (555) ••• ••46');
select test.eq('Support reads them', pg_temp.names('support', '{"what": "list"}'), '+15555550145 +15555550146');
update app.lead set follow_up_at = now() where id = test.id('ph:bare');
select app.lead_follow(now());
select test.eq('the To do of the team', (select title from app.todo where source = 'lead:' || test.id('ph:bare')), 'Contact a new lead: (555) ••• ••45');
update app.todo set done_at = now(), created_at = now() - interval '3 days' where source = 'lead:' || test.id('ph:bare');
update app.lead set owner_id = test.id('ph:sales'), assigned_at = now() - interval '2 days' where id = test.id('ph:bare');
select app.lead_owner_todo();
select test.eq('the To do of who took it', (select title from app.todo where source = 'lead:' || test.id('ph:bare') and done_at is null), 'Answer the lead you took: (555) ••• ••45');

-- the pack for the card provider
update zil.orders set stripe_payment_intent = 'pi_ph_1' where id = test.id('ph:o');
insert into app.payment_dispute (dispute_id, status, amount_cents, reason, evidence_due_at, intent_id) values ('dp_ph_1', 'needs_response', 5000, 'general', now() + interval '5 days', 'pi_ph_1');
select test.eq('the dispute kit hides it from Finance', concat_ws(' ', pg_temp.has('admin', 'dispute_kit', '{"id": "dp_ph_1"}'), pg_temp.has('finance', 'dispute_kit', '{"id": "dp_ph_1"}')), 'number hidden');
select test.eq('who sends the pack gets it for that order', pg_temp.say('finance', 'staff_do', 'phone_show', jsonb_build_object('order', pg_temp.d('finance', 'staff_read', 'dispute_kit', '{"id": "dp_ph_1"}') #>> '{order,id}')), '(555) 555-0142');
select test.eq('and it is written down', (select count(*) from app.audit_log where action = 'phone.shown' and actor = test.id('ph:finance')::text and subject = 'order:' || test.id('ph:o')), 1::bigint);
update app.staff set active = false where email like '%.ph@example.test';
