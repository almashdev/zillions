-- 0226 One inbox (platform REQ-150): one conversation a person over chat, email, requests and sent texts; a typed address opens nobody's
-- account; each role sees what it may; the answer comes back to the same conversation. The kit's own test covers the shared rules.
select test.suite('one inbox');
insert into app.staff (id, email, name, role) select test.id('ib:' || r), r || '.ib@example.test', initcap(r) || ' Ibis', case when r like 'sales%' then 'sales' else r end from unnest(array['admin', 'sales', 'sales2', 'support', 'production', 'finance']) r;
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('ib:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.say(p_who text, p_call text, p_name text, p jsonb) returns text language plpgsql as $$ begin return pg_temp.d(p_who, p_call, p_name, p)::text; exception when others then return sqlerrm; end $$;
create function pg_temp.find(p_who text, p_q text) returns text language sql as $$
  select coalesce(string_agg(concat_ws('|', r ->> 'name', case when (r ->> 'waits')::boolean then 'waits' end, r ->> 'guess'), ', ' order by o), '') from jsonb_array_elements(pg_temp.d(p_who, 'staff_read', 'inbox', jsonb_build_object('tab', 'all', 'q', p_q)) -> 'rows') with ordinality x(r, o) $$;
create function pg_temp.th(p_who text, p_c text) returns jsonb language sql as $$ select pg_temp.d(p_who, 'staff_read', 'inbox', jsonb_build_object('what', 'thread', 'c', p_c)) $$;
create function pg_temp.lines(p_who text, p_c text) returns text language sql as $$ select string_agg(l ->> 'body', ' / ' order by o) from jsonb_array_elements(pg_temp.th(p_who, p_c) -> 'lines') with ordinality x(l, o) where (l ->> 'note')::boolean is not true $$;
create function pg_temp.mail(p_id text, p_from text, p_words text, p_more jsonb default '{}') returns text language sql as $$
  select app.inbox_mail_in(jsonb_build_object('message_id', p_id, 'from', p_from, 'to', 'hello@site.example', 'subject', 'Question', 'body', p_words || ' (old words)', 'words', p_words, 'received_at', now()) || p_more) $$;
create function pg_temp.send(p_who text, p_id text, p_body text) returns text language sql as $$
  select pg_temp.say(p_who, 'staff_do', 'lead_email', jsonb_build_object('id', p_id, 'subject', 'Re: Question', 'body', p_body, 'html', '<p>x</p>', 'text', p_body)) $$;
create function pg_temp.of(p_id text) returns text language sql as $$ select 'lead:' || lead_id from app.inbound_mail where message_id = p_id $$;
insert into zil.customers (id, email, name, phone) values (test.id('ib:c'), 'olive@ib-client.ca', 'Olive Ibis', '+14165550141');
insert into zil.orders (id, number, token, tenant_id, customer_id, customer_name, status, total_cents, subtotal_cents, shipping_cents, tax_cents, shipping_address, province)
values (test.id('ib:o'), 'Z-880011', md5('ib:o'), (select id from zil.tenants where is_zillions limit 1), test.id('ib:c'), 'Olive Ibis', 'paid', 5000, 5000, 0, 0, '{}', 'ON');
create temp table k as select 'customer:' || test.id('ib:c') as c;

-- requests: suggested, never opened by what somebody typed
insert into app.lead (id, name, email, message, kind, customer_id, owner_id, created_at) values
  (test.id('ib:l1'), 'Somebody', 'olive@ib-client.ca', 'Ibis form one', 'quote', test.id('ib:c'), null, now() - interval '3 hours'),
  (test.id('ib:l2'), 'Pat Plain', 'pat@ib-plain.ca', 'Ibis form two', 'contact', null, test.id('ib:sales'), now() - interval '2 hours'),
  (test.id('ib:l3'), 'Gia Game', 'gia@ib-game.ca', 'Ibis game', 'game', null, null, now()), (test.id('ib:l4'), 'Una Unsent', 'una@ib-unsent.ca', 'Ibis unsent', 'quote', null, null, now());
update app.lead set source = 'unfinished_form' where id = test.id('ib:l4');
select test.eq('a request with the address of a customer: suggested', pg_temp.find('admin', 'ibis form one'), 'Somebody|waits|Olive Ibis');
select test.eq('a request of a stranger', pg_temp.find('support', 'ibis form two'), 'Pat Plain|waits');
select test.eq('the lead of a colleague stays with the colleague', pg_temp.find('sales2', 'ibis form two') || '/' || pg_temp.find('sales', 'ibis form two'), '/Pat Plain|waits');
select test.eq('a discount game and a form nobody sent are no message', pg_temp.find('admin', 'ibis game') || pg_temp.find('admin', 'ibis unsent'), '');
select test.eq('Production and Finance see nothing here', pg_temp.find('production', 'ibis') || pg_temp.find('finance', 'ibis') || pg_temp.say('finance', 'staff_read', 'inbox', jsonb_build_object('what', 'thread', 'c', (select c from k))), 'That conversation was not found.');
select pg_temp.send('sales', test.id('ib:l2')::text, 'Ibis answer by email.');
select test.eq('an email from the Leads page is in the conversation once, and nobody waits', pg_temp.lines('sales', 'lead:' || test.id('ib:l2')) || '|' || (pg_temp.th('sales', 'lead:' || test.id('ib:l2')) ->> 'waits'), 'Ibis form two / Ibis answer by email.|false');
insert into zil.quotes (number, token, tenant_id, customer_name, email, lines, subtotal_cents, lead_id, status, sent_at, order_id)
values ('Q-880022', md5('ib:q'), (select id from zil.tenants where is_zillions limit 1), 'Olive Ibis', 'olive@ib-client.ca', '[]', 4000, test.id('ib:l1'), 'sent', now(), null);
select test.eq('a quote that was sent is an answer', pg_temp.find('admin', 'ibis form one'), 'Somebody|Olive Ibis');
update zil.quotes set order_id = test.id('ib:o'), status = 'approved' where number = 'Q-880022';
select test.eq('and the order that came of it says whose request it was', pg_temp.find('admin', 'ibis form one'), 'Olive Ibis');

-- an email: one that proves who wrote is theirs, another one is suggested
select test.eq('an email to a desk is a lead', pg_temp.mail('<ib1>', 'olive@ib-client.ca', 'Ibis mail one'), 'filed');
select test.eq('not proven: suggested', pg_temp.find('admin', 'ibis mail one'), 'olive|waits|Olive Ibis');
select pg_temp.d('support', 'staff_do', 'inbox', jsonb_build_object('do', 'link', 'c', pg_temp.of('<ib1>'), 'to', (select c from k)));
select test.eq('linked by a person, with the trail', pg_temp.find('admin', 'ibis mail one') || (select count(*) from app.audit_log where action = 'inbox.link' and actor = test.id('ib:support')::text), 'Olive Ibis|waits1');
select pg_temp.mail('<ib2>', 'olive@ib-client.ca', 'Ibis mail two', '{"proven": true}');
select test.ok('the mail server vouches for it: theirs by itself', pg_temp.lines('admin', (select c from k)) like '%Ibis form one%Ibis mail one%Ibis mail two');
select test.eq('with the order beside it', pg_temp.th('admin', (select c from k)) #>> '{card,records,0,label}', 'Z-880011');
select pg_temp.mail('<ib3>', 'sam@ib-pitch.ca', 'We sell ibis links', '{"why": "pitch"}');
select test.eq('a pitch of a stranger waits for nobody', pg_temp.find('admin', 'ibis links'), 'sam@ib-pitch.ca');
insert into zil.quotes (number, token, tenant_id, customer_name, email, lines, subtotal_cents) values ('Q-880033', md5('ib:q3'), (select id from zil.tenants where is_zillions limit 1), 'Quinn Ibis', 'quinn@ib-quote.ca', '[]', 4000);
select pg_temp.mail('<ib4>', 'quinn@ib-quote.ca', 'Ibis about my quote', '{"proven": true}');
select test.ok('an address is never part of a key', not exists (select 1 from app._inbox_all() a where a.key like '%@%' or a.conv like '%@%') and (select person is null from app.inbound_mail where message_id = '<ib4>'));

-- answered from the page of the customer, and the answer to it
update zil.settings set value = value || '{"our_number": "+14165550100"}' where key = 'texts';
select test.eq('their own number may stand in it, another one not', pg_temp.send('support', 'inbox:' || (select c from k), 'Shall we call 416-555-0199?') || (pg_temp.send('support', 'inbox:' || (select c from k), 'Ibis: shall we call you at 416-555-0141?')::jsonb ->> 'ok'), 'Take out 416-555-0199: a message carries no phone number of somebody else.true');
select test.eq('the leads in it were reached', (select string_agg(distinct status, ' ') from app.lead where id in (test.id('ib:l1'), substr(pg_temp.of('<ib1>'), 6)::uuid, substr(pg_temp.of('<ib2>'), 6)::uuid)), 'contacted');
update app.notification_outbox set message_id = '0100019a-ibis-000000' where id = (select max(outbox_id::text)::uuid from app.lead_email_sent where lead_id = 'inbox:' || (select c from k));
select pg_temp.mail('<ib5>', 'olive@ib-client.ca', 'Ibis answers', '{"in_reply_to": "<0100019a-ibis-000000@us-east-2.amazonses.com>"}');
select test.ok('comes back to the same conversation', pg_temp.lines('admin', (select c from k)) like '%0141? / Ibis answers' and (pg_temp.th('admin', (select c from k)) ->> 'waits')::boolean);
select pg_temp.d('production', 'staff_do', 'record_email', jsonb_build_object('order', test.id('ib:o'), 'body', 'Ibis: your proof is ready.'));
select test.ok('a maker who writes about an order does not answer the question', (pg_temp.th('admin', (select c from k)) ->> 'waits')::boolean);
select pg_temp.d('support', 'staff_do', 'record_email', jsonb_build_object('order', test.id('ib:o'), 'body', 'Ibis from the order page.'));
select test.ok('Support who writes from the order page does, and it is in the conversation', not (pg_temp.th('admin', (select c from k)) ->> 'waits')::boolean and pg_temp.lines('admin', (select c from k)) like '%Ibis from the order page.');
insert into zil.text_outbox (to_phone, body, signer, about_kind, about_id, staff_id, status) values ('+14165550141', 'Ibis by text', 'Support', 'order', test.id('ib:o'), test.id('ib:support'), 'failed');
select test.eq('a text that was not sent says so', (select l ->> 'state' from jsonb_array_elements(pg_temp.th('admin', (select c from k)) -> 'lines') l where l ->> 'body' = 'Ibis by text'), 'Not sent');
select test.eq('the history has the messages, the work and what the maker wrote', (select string_agg(distinct r ->> 'kind', ' ' order by r ->> 'kind') || bool_or(r ->> 'detail' = 'Ibis: your proof is ready.') from jsonb_array_elements(pg_temp.d('sales', 'staff_read', 'inbox', jsonb_build_object('what', 'history', 'person', (select c from k))) -> 'rows') r where r ->> 'kind' <> 'update'), 'message worktrue');

-- a chat, answered by email because the visitor left
insert into app.chat_conversation (id, name, email, status, created_at, last_message_at) values (test.id('ib:chat'), 'Cher Chat', 'cher@ib-chat.ca', 'waiting', now() - interval '20 minutes', now() - interval '5 minutes');
insert into app.chat_message (conversation_id, sender, body, at) values (test.id('ib:chat'), 'visitor', 'Ibis in the chat?', now() - interval '6 minutes');
select test.eq('a chat waits', pg_temp.find('sales', 'ibis in the chat'), 'Cher Chat|waits');
select pg_temp.d('sales', 'staff_do', 'inbox', jsonb_build_object('do', 'reply', 'c', 'chat:' || test.id('ib:chat'), 'channel', 'chat', 'id', test.id('ib:chat'), 'body', 'Yes, ibis.'));
select test.eq('answered', pg_temp.find('sales', 'yes, ibis'), 'Cher Chat');
insert into zil.email_jobs (id, template, to_address, dedupe_key) values (test.id('ib:job'), 'customer_chat_reply', 'cher@ib-chat.ca', 'chat_reply:' || test.id('ib:chat') || ':1:aa');
select app.email_job_done(test.id('ib:job'), 'Re', '<p>x</p>', 'x');
update app.notification_outbox set message_id = '0100019a-ibis-000001' where id = (select outbox_id from zil.email_jobs where id = test.id('ib:job'));
select pg_temp.mail('<ib6>', 'cher@ib-chat.ca', 'Ibis after the chat', '{"in_reply_to": "<0100019a-ibis-000001@us-east-2.amazonses.com>"}');
select test.eq('what they answer by email comes back to the chat', pg_temp.lines('sales', 'chat:' || test.id('ib:chat')), 'Ibis in the chat? / Yes, ibis. / Ibis after the chat');

-- the number on Today is that of the list, for every role that has it
select app.inbox_wait_fill();
create function pg_temp.today(p_who text) returns text language sql as $$ select (select q ->> 'n' from jsonb_array_elements(pg_temp.d(p_who, 'staff_read', 'dashboard') -> 'queues') q where q ->> 'url' = '/staff/inbox') $$;
select test.eq('the same number as the list', (select string_agg(coalesce(pg_temp.today(w), '0'), ' ' order by w) from unnest(array['admin', 'sales', 'sales2', 'support']) w), (select string_agg(pg_temp.d(w, 'staff_read', 'inbox') #>> '{counts,waiting}', ' ' order by w) from unnest(array['admin', 'sales', 'sales2', 'support']) w));
select test.eq('one thread reads as in the whole', (select count(*) from (select distinct conv, key from app._inbox_all()) c where (select array_agg(t order by t.conv, t.last_at, t.words) from app._inbox_thread(c.conv) t) is distinct from (select array_agg(a order by a.conv, a.last_at, a.words) from app._inbox_all() a where a.key = c.key)), 0::bigint);

-- Take and Give back are the same for the chat itself; the newest thing they wrote decides where an email goes
select test.eq('a colleague has the chat', pg_temp.say('support', 'staff_do', 'inbox', jsonb_build_object('do', 'reply', 'c', 'chat:' || test.id('ib:chat'), 'channel', 'chat', 'id', test.id('ib:chat'), 'body', 'Me too.')), 'Another team member has this chat');
select pg_temp.d('support', 'staff_do', 'inbox', jsonb_build_object('do', 'take', 'c', 'chat:' || test.id('ib:chat')));
select test.eq('taken from them', (pg_temp.d('support', 'staff_do', 'inbox', jsonb_build_object('do', 'reply', 'c', 'chat:' || test.id('ib:chat'), 'channel', 'chat', 'id', test.id('ib:chat'), 'body', 'Ibis took over.')) ->> 'ok'), 'true');
select pg_temp.d('support', 'staff_do', 'inbox', jsonb_build_object('do', 'release', 'c', 'chat:' || test.id('ib:chat')));
select test.eq('given back: anybody may answer', (pg_temp.d('sales', 'staff_do', 'inbox', jsonb_build_object('do', 'reply', 'c', 'chat:' || test.id('ib:chat'), 'channel', 'chat', 'id', test.id('ib:chat'), 'body', 'Ibis again.')) ->> 'ok'), 'true');
insert into zil.customers (id, email, name) values (test.id('ib:c3'), 'nell@ib-now.ca', 'Nell Ibis');
select pg_temp.mail('<ib8>', 'nell@ib-old.ca', 'Ibis long ago', jsonb_build_object('received_at', now() - interval '90 days'));
select pg_temp.d('admin', 'staff_do', 'inbox', jsonb_build_object('do', 'link', 'c', pg_temp.of('<ib8>'), 'to', 'customer:' || test.id('ib:c3')));
insert into app.lead (id, name, email, message, kind, created_at) values (test.id('ib:l5'), 'Nell', 'nell@ib-now.ca', 'Ibis form today', 'contact', now());
select pg_temp.d('admin', 'staff_do', 'inbox', jsonb_build_object('do', 'link', 'c', 'lead:' || test.id('ib:l5'), 'to', 'customer:' || test.id('ib:c3')));
select test.eq('an email goes where they wrote from last', pg_temp.th('admin', 'customer:' || test.id('ib:c3')) -> 'ways' -> 0 ->> 'to', 'nell@ib-now.ca');
select pg_temp.mail('<ib9>', 'no-reply@ib-bank.ca', 'Ibis code 000111', '{"automated": true, "why": "code"}');
select test.eq('a sign-in code is for Admin and Support only', (select string_agg((pg_temp.d(w, 'staff_read', 'inbox', '{"tab": "aside", "q": "ibis code"}') -> 'rows' <> '[]')::text, ',' order by o) from unnest(array['admin', 'support', 'sales']) with ordinality u(w, o)), 'true,true,false');

-- 0228: a chat of a signed-in customer is theirs by itself; a typed address is not, and a chat that is somebody's stays theirs
insert into app.chat_conversation (id, name, email, status, token) values (test.id('ib:mine'), 'Typed Other', 'other@ib-typed.ca', 'waiting', 'ib-mine'), (test.id('ib:typed'), 'Olive Typed', 'olive@ib-client.ca', 'waiting', 'ib-typed');
insert into app.chat_message (conversation_id, sender, body) values (test.id('ib:mine'), 'visitor', 'Ibis signed in'), (test.id('ib:typed'), 'visitor', 'Ibis typed only');
select app.chat_mine('ib-mine', test.id('ib:c')), app.chat_mine('ib-mine', test.id('ib:c3')), app.chat_mine('ib-typed', test.id('ib:nobody')), app.chat_mine('ib-none', test.id('ib:c'));
select test.eq('the chat of a signed-in customer stands with them', pg_temp.find('sales', 'ibis signed in'), 'Olive Ibis|waits');
select test.ok('and in their conversation, with the chat as a way to answer', pg_temp.lines('support', (select c from k)) like '%Ibis signed in%' and pg_temp.th('support', (select c from k)) -> 'ways' @> '[{"channel": "chat"}]');
select test.ok('an address typed in the chat gets no email about their orders', pg_temp.th('support', (select c from k)) -> 'ways' @> '[{"channel": "email", "to": "olive@ib-client.ca"}]');
select test.eq('a typed address is still only suggested', pg_temp.find('sales', 'ibis typed only'), 'Olive Typed|waits|Olive Ibis');
select test.eq('the same thread, read alone and in the whole', (select count(*) from app._inbox_thread('chat:' || test.id('ib:mine'))), (select count(*) from app._inbox_all() a where a.key = (select c from k)));
select pg_temp.d('admin', 'staff_do', 'inbox', jsonb_build_object('do', 'unlink', 'c', (select c from k), 'conv', 'chat:' || test.id('ib:mine')));
select test.eq('Not theirs takes it out again', pg_temp.find('admin', 'ibis signed in'), 'Typed Other|waits');
update app.chat_conversation set email = null, phone = null where id = test.id('ib:mine');

-- a removed account leaves no words, also of what staff linked from another address
select pg_temp.mail('<ib7>', 'olive2@ib-client.ca', 'Ibis from my other address');
select pg_temp.d('admin', 'staff_do', 'inbox', jsonb_build_object('do', 'link', 'c', pg_temp.of('<ib7>'), 'to', (select c from k)));
set session_replication_role = replica;
update zil.orders set status = 'delivered', paid_cents = total_cents where id = test.id('ib:o');
set session_replication_role = default;
update zil.customers set deletion_requested_at = now() where id = test.id('ib:c');
select test.eq('removed', pg_temp.say('support', 'staff_do', 'customer_remove', jsonb_build_object('id', test.id('ib:c'))), '{"ok": true}');
select test.eq('no words are left', (select count(*) from app.lead where message like 'Ibis form one%' or message like '%Ibis mail%' or message like '%Ibis answers%' or message like '%other address%') + (select count(*) from app.inbound_mail where from_address like 'olive%@ib-client.ca') + (select count(*) from app.lead_email_sent where lead_id = 'inbox:' || (select c from k)) + (select count(*) from app.inbox_state where link_to = (select c from k)), 0::bigint);
select test.eq('and their chats are gone, also one without an address', (select count(*) from app.chat_conversation where id in (test.id('ib:mine'), test.id('ib:typed'))), 0::bigint);
select test.eq('and nobody waits there', (select count(*) from app._inbox_all() where key = (select c from k)), 0::bigint);
select test.throws('an agent does not read it', format($$select app.inbox_read(%L, '{}')$$, (select s.id from app.staff s join app.agent_role r on r.staff_id = s.id limit 1)), 'The inbox is for people.') where exists (select 1 from app.agent_role where staff_id is not null);
