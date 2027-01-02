-- 0236 Nobody who waits is left alone, and no customer stays in a mail filter (REQ-157).
select test.suite('nobody waits');
insert into app.staff (id, email, name, role) select test.id('nw:' || r), r || '.nw@example.test', initcap(r) || ' Near', case r when 'sales2' then 'sales' else r end from unnest(array['admin', 'sales', 'sales2', 'support', 'production']) r;
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('nw:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.say(p_who text, p_call text, p_name text, p jsonb) returns text language plpgsql as $$ begin return pg_temp.d(p_who, p_call, p_name, p)::text; exception when others then return sqlerrm; end $$;
create temp table t as select (app.today() + time '12:00') at time zone 'America/Toronto' as noon;

-- emails that were set aside
create function pg_temp.mail(p_id text, p_from text, p_words text, p_more jsonb default '{}') returns text language sql as $$
  select app.inbox_mail_in(jsonb_build_object('message_id', p_id, 'from', p_from, 'to', 'hello@site.example', 'subject', 'Question', 'body', p_words, 'words', p_words, 'received_at', now()) || p_more) $$;
create function pg_temp.mid(p_id text) returns uuid language sql as $$ select id from app.inbound_mail where message_id = p_id $$;
select test.eq('set aside as somebody who sells', pg_temp.mail('<nw1>', 'nora@nw-client.ca', 'Nora wants shirts', '{"why": "pitch"}'), 'set aside');
select pg_temp.mail('<nw2>', 'robot@nw-machine.ca', 'Out of office', '{"why": "automatic"}');
select test.eq('Support sees both with the reason', (select string_agg(r ->> 'why', ',' order by r ->> 'why') from jsonb_array_elements(pg_temp.d('support', 'staff_read', 'mail_aside')) r where r ->> 'from' like '%nw-%' or r::text like '%@nw-%'), 'automatic,pitch');
select test.eq('Sales do not', pg_temp.say('sales', 'staff_read', 'mail_aside', '{}'), 'Support and Admins look after the emails that were set aside.');
select test.eq('nor bring one back', pg_temp.say('sales', 'staff_do', 'mail_customer', jsonb_build_object('id', pg_temp.mid('<nw1>'))), 'Support and Admins look after the emails that were set aside.');
select test.ok('one press', (pg_temp.d('support', 'staff_do', 'mail_customer', jsonb_build_object('id', pg_temp.mid('<nw1>'))) ->> 'ok')::boolean);
select test.ok('it is a lead and waits for an answer', exists (select 1 from app.lead l join app.inbound_mail m on m.lead_id = l.id where m.message_id = '<nw1>' and l.status = 'new' and l.message like '%Nora wants shirts%'));
select test.eq('a second press says so', pg_temp.say('admin', 'staff_do', 'mail_customer', jsonb_build_object('id', pg_temp.mid('<nw1>'))), 'That email is with the team already.');
select test.eq('it is written down', (select count(*) from app.audit_log where action = 'mail.customer' and subject = pg_temp.mid('<nw1>')::text), 1::bigint);
select test.eq('the next email of that person is not set aside again', pg_temp.mail('<nw3>', 'nora@nw-client.ca', 'Nora asks again', '{"why": "pitch"}'), 'filed');

-- only a phone number
insert into app.lead (id, name, email, phone, message, kind, owner_id, created_at) select test.id('nw:' || n), n, e, '+15555550151', 'Call me', k, o, (select noon from t) - interval '1 hour' from (values
  ('Phil', null, 'quote', test.id('nw:sales')), ('Mia', 'mia@nw-client.ca', 'quote', null), ('Gus', null, 'game', null)) v(n, e, k, o);
create function pg_temp.todo(p text) returns text language sql as $$ select string_agg(split_part(title, ': ', 2) || case when done_at is null then '' else ' done' end, ' | ' order by created_at, title) from app.todo where source = 'lead:' || test.id('nw:' || p) and title like 'Call them: %' $$;
create function pg_temp.called(p text, p_how text, p_at timestamptz) returns void language sql as $$
  insert into zil.lead_notes (lead_id, note, at) values (test.id('nw:' || p), 'Call: ' || p_how, p_at);
  update app.lead set status = 'contacted', last_contact_at = p_at where id = test.id('nw:' || p); $$;
select test.eq('not by night', (select app.lead_call_steps(noon + interval '10 hours') from t), 0);
select app.lead_call_steps(noon) from t;
select test.eq('one To do to call', pg_temp.todo('Phil'), 'Phil');
select test.ok('with what to say, for the owner, today', (select detail like 'Nobody can email them: they left only a phone number. What to say: %' and assignee_staff_id = test.id('nw:sales') and due = app.today() and url = '/staff/leads/' || test.id('nw:Phil') from app.todo where source = 'lead:' || test.id('nw:Phil')));
select test.ok('not for who has an email or played a game', pg_temp.todo('Mia') is null and pg_temp.todo('Gus') is null);
select app.lead_call_steps(noon + interval '5 minutes') from t;
select test.eq('once', pg_temp.todo('Phil'), 'Phil');
select pg_temp.called('Phil', 'no answer', noon) from t;
select test.eq('the call closes it', pg_temp.todo('Phil'), 'Phil done');
select app.lead_call_steps(noon + interval '6 hours') from t;
select test.eq('not again on the same day', pg_temp.todo('Phil'), 'Phil done');
select app.lead_call_steps(noon + interval '1 day') from t;
select test.eq('the next day', pg_temp.todo('Phil'), 'Phil done | Phil, try 2 of 4');
select pg_temp.called('Phil', 'left a voicemail', noon + interval '1 day') from t;
select app.lead_call_steps(noon + interval '2 days') from t;
select app.lead_call_steps(noon + interval '3 days') from t;
select test.ok('two days later', pg_temp.todo('Phil') like '%, try 3 of 4');
select pg_temp.called('Phil', 'no answer', noon + interval '3 days') from t;
select app.lead_call_steps(noon + interval '7 days') from t;
select pg_temp.called('Phil', 'no answer', noon + interval '7 days') from t;
select app.lead_call_steps(noon + interval '20 days') from t;
select test.eq('four tries in all', (select count(*) from app.todo where source = 'lead:' || test.id('nw:Phil')), 4::bigint);
insert into app.lead (id, name, phone, message, kind, created_at) values (test.id('nw:Ria'), 'Ria', '+15555550152', 'Call me', 'contact', (select noon from t) - interval '1 day');
select pg_temp.called('Ria', 'spoke with them', noon - interval '20 hours') from t;
select app.lead_call_steps(noon + interval '5 days') from t;
select test.ok('who was reached is not called again', pg_temp.todo('Ria') is null);

-- a number left in the chat
insert into app.chat_conversation (id, name, phone, status, last_message_at, visitor_seen_at, created_at) select test.id('nw:' || n), n, p, 'ai', now() - interval '2 hours', now() - interval '1 hour', now() - interval '2 hours' from (values ('chat', '(416) 555-0153'), ('chat2', 'no number')) v(n, p);
insert into app.chat_message (conversation_id, sender, body) select test.id('nw:' || n), 'visitor', 'Please ring me about caps' from unnest(array['chat', 'chat2']) n;
select app.lead_call_steps(noon) from t;
select app.lead_call_steps(noon) from t;
select test.eq('is a lead, once', (select count(*) || ' ' || max(source) || ' ' || max(message) from app.lead where phone = '+14165550153'), '1 chat Please ring me about caps');
select test.ok('and the chat knows it', (select lead_ref = (select id::text from app.lead where phone = '+14165550153') from app.chat_conversation where id = test.id('nw:chat')) and (select lead_ref is null from app.chat_conversation where id = test.id('nw:chat2')));

-- everybody who waits
insert into app.lead (id, name, email, phone, message, kind, owner_id, created_at, status, last_contact_at) values
  (test.id('nw:w1'), 'Wes Wait', 'wes@nw-wait.ca', null, 'Do you print caps', 'quote', null, now() - interval '5 hours', 'new', null),
  (test.id('nw:w2'), 'Owl Other', 'owl@nw-wait.ca', null, 'And hoodies', 'quote', test.id('nw:sales2'), now() - interval '5 hours', 'new', null),
  (test.id('nw:w3'), 'Pia Phone', null, '+15555550154', 'Ring me', 'quote', null, now() - interval '5 hours', 'new', null),
  (test.id('nw:n1'), 'Ned None', 'ned@nw-wait.ca', '+15555550155', 'Banners', 'quote', null, now() - interval '4 days', 'contacted', now() - interval '2 days'),
  (test.id('nw:s1'), 'Stan Stop', 'stan@nw-wait.ca', '+15555550156', 'Flags', 'quote', null, now() - interval '5 hours', 'new', null);
insert into zil.lead_notes (lead_id, note, at) values (test.id('nw:n1'), 'Call: no answer', now() - interval '2 days');
insert into zil.quotes (id, number, token, tenant_id, customer_name, email, lines, subtotal_cents, status, sent_at, decided_at, expires_at) select test.id('nw:' || n), n, md5(n), (select id from zil.tenants where is_zillions limit 1), 'Quinn ' || n, e, '[{"description": "Mugs", "quantity": 40}]', 4000, s, now() - interval '20 days', d, x from (values
  ('Q-990001', 'over@nw-wait.ca', 'expired', now() - interval '5 days', now() - interval '5 days'), ('Q-990002', 'open@nw-wait.ca', 'sent', null, now() + interval '5 days'), ('Q-990003', 'wes@nw-wait.ca', 'expired', now() - interval '5 days', now() - interval '5 days')) v(n, e, s, d, x);
insert into app.agent_person_only (conv) select 'lead:' || test.id('nw:s1') on conflict do nothing;
create function pg_temp.rows(p_who text) returns text language sql as $$ select string_agg(split_part(r ->> 'name', ' ', 1) || ':' || (r ->> 'kind') || case when r ->> 'skip' is null then '' else ' (' || (r ->> 'skip') || ')' end, ', ' order by r ->> 'name', r ->> 'ref') from jsonb_array_elements(pg_temp.d(p_who, 'staff_read', 'follow_ups') -> 'rows') r
  where r ->> 'email' like '%@nw-wait.ca' or r ->> 'name' = 'Pia Phone' $$;
select test.eq('each person once, in the group that fits best, with the reason when no email goes', pg_temp.rows('admin'),
  'Ned:not_reached, Owl:waiting, Pia:waiting (They left no email address. Call them.), Quinn:quote_over, Quinn:quote_open, Stan:waiting, Wes:waiting');
select test.ok('a seller does not see the lead of a colleague', pg_temp.rows('sales') not like '%Owl%' and pg_temp.rows('sales') like '%Wes%');
select test.eq('Production has no follow-ups', pg_temp.say('production', 'staff_read', 'follow_ups', '{}'), 'Follow-ups are for Sales, Support and Admins.');
create temp table k as select (select r ->> 'ref' from jsonb_array_elements(pg_temp.d('admin', 'staff_read', 'follow_ups') -> 'rows') r where r ->> 'email' = 'wes@nw-wait.ca') as wes, (select r ->> 'ref' from jsonb_array_elements(pg_temp.d('admin', 'staff_read', 'follow_ups') -> 'rows') r where r ->> 'name' = 'Pia Phone') as pia;
create function pg_temp.go(p_who text, p_kind text, p_refs text, p_h interval default '0') returns text language plpgsql as $$ begin
  perform set_config('app.staff_id', test.id('nw:' || p_who)::text, true), set_config('app.staff_role', (select role from app.staff where id = test.id('nw:' || p_who)), true);
  return app.follow_ups_send(jsonb_build_object('kind', p_kind, 'refs', p_refs), test.id('nw:' || p_who), (select noon from t) + p_h) ->> 'message'; exception when others then return sqlerrm; end $$;
select test.eq('nobody chosen', pg_temp.go('sales', 'waiting', ' '), 'Choose who gets the email first.');
select test.eq('not by night', pg_temp.go('sales', 'waiting', wes, '9 hours'), 'These emails go out between 8 in the morning and 8 in the evening, Toronto time.') from k;
select test.eq('Production sends nothing', pg_temp.go('production', 'waiting', wes), 'Follow-ups are for Sales, Support and Admins.') from k;
select test.eq('one press: only who can get it', pg_temp.go('sales', 'waiting', wes || ' ' || pia), 'Sent to 1 person. 1 left out: answered or written to since.') from k;
select test.eq('the email, the name and who signs', (select template || ' ' || category || ' ' || (vars ->> 'kind') || ' ' || (vars ->> 'first_name') || ' ' || (vars ->> 'signer') from zil.email_jobs where to_address = 'wes@nw-wait.ca'), 'customer_follow_up transactional waiting Wes Sales');
select test.eq('a note is on the lead', (select count(*) from zil.lead_notes where lead_id = test.id('nw:w1') and note like 'Follow-up by email:%'), 1::bigint);
select test.ok('they still wait for a real answer', pg_temp.rows('admin') like '%Wes:waiting (Got a follow-up on %');
select test.eq('a second press sends nothing', pg_temp.go('admin', 'waiting', wes), 'Nobody of them waits any more, or they had a follow-up already. Nothing was sent.') from k;
select test.eq('nor their old quote', pg_temp.go('admin', 'quote_over', test.id('nw:Q-990003')::text), 'Nobody of them waits any more, or they had a follow-up already. Nothing was sent.');
select test.eq('a quote that is over', pg_temp.go('support', 'quote_over', test.id('nw:Q-990001')::text), 'Sent to 1 person.');
select test.eq('with its number and its link', (select (vars ->> 'quote_number') || ' ' || (vars ->> 'quote_token' = md5('Q-990001')) || ' ' || (vars ->> 'about') from zil.email_jobs where to_address = 'over@nw-wait.ca'), 'Q-990001 true 40 x Mugs');
select test.eq('each press is written down', (select count(*) from app.audit_log where action = 'follow_ups.sent' and actor in (test.id('nw:sales')::text, test.id('nw:support')::text)), 2::bigint);
update app.staff set active = false where email like '%.nw@example.test';
