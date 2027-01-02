-- 0258: what they wrote and how hot, for the hub; an old hot lead is never cut off; three messages of a chat; a hand-back opens its record.
select test.suite('staff_tools');
select test.mk_staff('St Support', 'support') as sup \gset
select test.mk_staff('St Finance', 'finance') as fin \gset
update app.lead set status = 'spam' where status in ('new', 'contacted');

-- an old lead whose follow-up is due, under more than 200 newer ones
insert into app.lead (name, email, kind, status, created_at, last_contact_at) select 'Filler ' || n, 'filler' || n || '@example.test', 'game', 'contacted', now() - interval '3 days', now() - interval '2 hours' from generate_series(1, 205) n;
insert into app.lead (name, phone, kind, message, status, created_at, last_contact_at, next_on) values ('Old and due', '+15550100171', 'contact', E'I still\n\n need   two boxes', 'contacted', now() - interval '12 days', now() - interval '3 days', (now() at time zone 'America/Toronto')::date) returning id as due \gset
insert into app.lead (name, email, kind, detail, status, created_at) values ('Asked', 'asked@example.test', 'quote', '{"quantity": 24, "product_type": "t_shirt", "method": "screen_print", "needed_by": "March 3"}', 'new', now() - interval '2 minutes') returning id as asked \gset
insert into app.lead (name, email, kind, source, detail, status, created_at) values ('Started', 'started@example.test', 'quote', 'unfinished_form', '{"form": "quote"}', 'new', now()) returning id as started \gset
select app.door(:'sup', 'aal2', 'staff_read', 'leads', '{"status": "open"}') -> 'rows' as list \gset
select test.eq('the list is cut at 100', jsonb_array_length(:'list'::jsonb), 100);
select test.eq('an old hot lead is first, and never cut off', :'list'::jsonb #>> '{0,id}', :'due');
select test.eq('with its heat', (:'list'::jsonb #>> '{0,heat,score}')::integer, (select (app.lead_heat(l) ->> 'score')::integer from app.lead l where id = :'due'));
select test.ok('the rows never go from cool to hot', not exists (select 1 from (select (r #>> '{heat,score}')::integer as s, lag((r #>> '{heat,score}')::integer) over (order by o) as before from jsonb_array_elements(:'list'::jsonb) with ordinality x(r, o)) y where y.s > y.before));
select test.eq('all leads stay newest first', app.door(:'sup', 'aal2', 'staff_read', 'leads', '{}') #>> '{rows,0,id}', :'started');

-- the hub's feeds
select jsonb_object_agg(r ->> 'id', r) as feed from jsonb_array_elements(app.internal_leads_for(5000, null, null, null)) r \gset
select test.ok('the feed has their words in one line, and the heat of the list', :'feed'::jsonb -> :'due' @> jsonb_build_object('message', 'I still need two boxes', 'heat', (:'list'::jsonb #>> '{0,heat,score}')::integer));
select test.eq('a lead with no message says what it asked for', :'feed'::jsonb -> :'asked' ->> 'message', '24 t shirt, screen print, needed by March 3');
select test.eq('an unfinished form says so', :'feed'::jsonb -> :'started' ->> 'message', 'Started a quote request and did not send it');
select test.ok('a lead that says nothing has a null message, and is still in the feed', (select count(*) >= 205 from jsonb_each(:'feed'::jsonb) e where e.value ? 'message' and e.value ->> 'message' is null));
update app.lead set message = repeat('word ', 300) where id = :'started';
select test.eq('at most 500 characters', (select length(app.lead_words(l)) from app.lead l where id = :'started'), 500);
select test.ok('the other feed of leads has both too', app.internal_leads(1) -> 0 ?& array['message', 'heat']);
select id as oid from zil.orders o where not exists (select 1 from zil.quotes where order_id = o.id) order by created_at desc, id desc limit 1 \gset
update zil.orders set notes = E'Please pack\n by size' where id = :'oid';
select test.eq('the feed of orders has the note of the customer', (select r ->> 'message' from jsonb_array_elements(app.internal_orders(500)) r where r ->> 'id' = :'oid'), 'Please pack by size');
select app.door(:'sup', 'aal2', 'staff_do', 'quote_save', jsonb_build_object('lead', :'asked', 'lines', '[{"description": "T-shirt, one colour", "print_method": "screen_print", "quantity": 24, "unit_cents": 1500}]'::jsonb, 'note', 'Thank you for asking.')) ->> 'id' as qid \gset
select app.door(:'sup', 'aal2', 'staff_do', 'quote_send', jsonb_build_object('id', :'qid'));
select app.quote_approve((select token from zil.quotes where id = :'qid'), '{"name": "Asked", "shipping_address": {"line1": "100 Example St", "city": "Toronto", "province": "ON", "postal_code": "M5V 2T6"}}') ->> 'id' as qo \gset
select jsonb_object_agg(r ->> 'id', r) as ofeed from jsonb_array_elements(app.internal_orders(500)) r \gset
select test.ok('an order made from a quote has our own words in its notes, so no message', (select notes ~ '^From quote Q-.*Thank you for asking' from zil.orders where id = :'qo') and :'ofeed'::jsonb -> :'qo' @> '{"message": null}');
select test.eq('and the note of a customer stays', :'ofeed'::jsonb -> :'oid' ->> 'message', 'Please pack by size');
select test.ok('only the server''s own functions read the words', not has_function_privilege('anon', 'app.lead_words(app.lead)', 'execute') and not has_function_privilege('authenticated', 'app.lead_words(app.lead)', 'execute') and not has_function_privilege('service_role', 'app.lead_words(app.lead)', 'execute'));

-- an agent hands back: the To do opens the record
select app._agent_handback(jsonb_populate_record(null::app.agent_item, jsonb_build_object('role', 'sales', 'number', 'AG-1', 'source', 'inbox', 'source_ref', r, 'priority', 2, 'title', 'Needs an answer', 'outcome', 'A person decides.')))
  from (values ('lead:' || :'asked' || '@1'), ('order:' || :'oid' || '@1'), ('daily@2027-01-02')) v(r);
select test.eq('about a lead: the lead', (select url from app.todo where source = 'agent_handback:sales:lead:' || :'asked' and done_at is null), '/staff/leads/' || :'asked');
select test.eq('about an order: the order', (select url from app.todo where source = 'agent_handback:sales:order:' || :'oid' and done_at is null), '/staff/orders/' || :'oid');
select test.ok('about the daily round: no page of its own', exists (select 1 from app.todo where source = 'agent_handback:sales:daily' and done_at is null and url is null));

-- a chat that waits: the last three messages of one day
insert into app.chat_conversation (id) values ('00000000-0000-4000-8000-0000000231c1');
insert into app.chat_message (conversation_id, sender, body, at) values ('00000000-0000-4000-8000-0000000231c1', 'visitor', 'Last week', now() - interval '7 days'), ('00000000-0000-4000-8000-0000000231c1', 'visitor', 'Do you print on caps?', now() - interval '4 hours'), ('00000000-0000-4000-8000-0000000231c1', 'visitor', 'hello?', now() - interval '3 hours');
update app.reply_event set received_at = now() - interval '3 hours' where ref = '00000000-0000-4000-8000-0000000231c1';
select app.reply_watch();
select test.eq('hello? does not hide the question, and last week stays out', (select detail from app.todo where source = 'reply_unanswered:chat:00000000-0000-4000-8000-0000000231c1' and done_at is null), 'They wrote: Do you print on caps? / hello?');

-- each message is cut by itself: two long older ones never push the newest out
insert into app.chat_conversation (id) values ('00000000-0000-4000-8000-0000000231c2');
insert into app.chat_message (conversation_id, sender, body, at) values ('00000000-0000-4000-8000-0000000231c2', 'visitor', repeat('a', 400), now() - interval '5 hours'), ('00000000-0000-4000-8000-0000000231c2', 'visitor', repeat('b', 400), now() - interval '4 hours'), ('00000000-0000-4000-8000-0000000231c2', 'visitor', 'Can I still come today?', now() - interval '3 hours');
update app.reply_event set received_at = now() - interval '3 hours' where ref = '00000000-0000-4000-8000-0000000231c2';
select app.reply_watch();
select test.eq('the newest of three is in the To do, whole, after two long ones', (select detail from app.todo where source = 'reply_unanswered:chat:00000000-0000-4000-8000-0000000231c2' and done_at is null), 'They wrote: ' || repeat('a', 117) || '... / ' || repeat('b', 117) || '... / Can I still come today?');
