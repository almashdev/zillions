-- 0231 Inbox repairs (platform REQ-150): Take it, Give back and No answer needed reach the lead and the chat itself. Nobody is reminded of what is done.
select test.suite('inbox repairs');
insert into app.staff (id, email, name, role) select test.id('ir:' || r), r || '.ir@example.test', initcap(r) || ' Irwin', case when r like 'sales%' then 'sales' else r end from unnest(array['admin', 'sales', 'sales2', 'support']) r;
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('ir:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.does(p_who text, p_do text, p_c text, p_at timestamptz default clock_timestamp()) returns text language plpgsql as $$ begin
  return pg_temp.d(p_who, 'staff_do', 'inbox', jsonb_build_object('do', p_do, 'c', p_c, 'at', p_at)) ->> 'ok'; exception when others then return sqlerrm; end $$;
create function pg_temp.ld(n text) returns text language sql as $$ select concat_ws(' ', l.status, (select split_part(s.name, ' ', 1) from app.staff s where s.id = l.owner_id)) from app.lead l where l.id = test.id('ir:' || n) $$;
create function pg_temp.c(n text) returns text language sql as $$ select 'lead:' || test.id('ir:' || n) $$;
-- every place a new lead waits
create function pg_temp.waits(n text) returns text language sql as $$ select concat_ws(' ',
  case when (pg_temp.d('admin', 'staff_read', 'inbox', jsonb_build_object('what', 'thread', 'c', pg_temp.c(n))) ->> 'waits')::boolean then 'inbox' end,
  case when exists (select 1 from jsonb_array_elements(app.leads_list('{"status": "unowned", "limit": 200}') -> 'rows') r where r ->> 'id' = test.id('ir:' || n)::text) then 'list' end,
  case when exists (select 1 from app._agent_work('sales') w where w.ref like 'lead:' || test.id('ir:' || n) || '@%') then 'agent' end,
  case when exists (select 1 from app.todo t where t.source = pg_temp.c(n) and t.done_at is null) then 'todo' end,
  case when exists (select 1 from app.alert a where a.code = 'lead_unassigned' and a.url = '/staff/leads/' || test.id('ir:' || n) and a.read_at is null) then 'alert' end) $$;
insert into app.lead (id, name, email, phone, message, kind, source, owner_id, assigned_at, created_at) values
  (test.id('ir:l1'), 'Ira One', 'one@ir-client.ca', null, 'Irwin first', 'quote', 'website', null, null, now() - interval '2 hours'),
  (test.id('ir:l2'), 'Ira Two', null, '+14165550152', 'Irwin second', 'quote', 'website', null, null, now() - interval '2 hours'),
  (test.id('ir:l3'), 'Ira Three', 'three@ir-client.ca', null, 'Irwin third', 'quote', 'website', test.id('ir:sales'), now() - interval '2 days', now() - interval '2 days'),
  (test.id('ir:l4'), 'Ira Four', 'four@ir-client.ca', null, 'Irwin fourth', 'quote', 'website', null, null, now() - interval '3 days'),
  (test.id('ir:l5'), 'Ira Five', 'five@ir-client.ca', null, 'Irwin fifth', 'partner', 'website', null, null, now() - interval '2 hours');
update app.lead set status = 'won' where id = test.id('ir:l4');

-- take and give back
select test.eq('take it: the lead has an owner', pg_temp.does('sales', 'take', pg_temp.c('l1')) || ' ' || pg_temp.ld('l1'), 'true new Sales');
select test.eq('another seller does not find it', pg_temp.does('sales2', 'take', pg_temp.c('l1')) || ' ' || pg_temp.ld('l1'), 'That conversation was not found. new Sales');
select set_config('app.staff_role', 'sales', false);
select test.throws('the lead of a colleague is refused in the words of Leads', format('select app._inbox_lead_do(%L, %L, ''take'')', test.id('ir:sales2'), test.id('ir:l1')), 'Sales take an open lead for themselves; an Admin gives leads to others.');
select app._inbox_lead_do(test.id('ir:sales2'), test.id('ir:l1')::text, 'release');
select set_config('app.staff_role', '', false);
select test.eq('and nobody gives back what a colleague has', pg_temp.ld('l1'), 'new Sales');
select test.eq('give it back: nobody has it', pg_temp.does('sales', 'release', pg_temp.c('l1')) || ' ' || pg_temp.ld('l1'), 'true new');
select test.eq('Support takes a lead over from Sales, as on Leads', pg_temp.does('support', 'take', pg_temp.c('l3')) || ' ' || pg_temp.ld('l3'), 'true new Support');
select test.eq('a lead that is over keeps its owner', pg_temp.does('admin', 'take', pg_temp.c('l4')) || ' ' || pg_temp.ld('l4'), 'true won');

-- no answer needed
select app.leads_unassigned_alert();
select test.eq('a lead waits in every place', pg_temp.waits('l1'), 'inbox list agent alert');
select test.eq('a lead that came in after what they read is left alone', pg_temp.does('sales', 'done', pg_temp.c('l1'), now() - interval '3 hours') || ' ' || pg_temp.ld('l1'), 'true new');
select test.eq('no answer needed: it waits nowhere', pg_temp.does('sales', 'done', pg_temp.c('l1')) || ' ' || pg_temp.ld('l1') || '|' || pg_temp.waits('l1'), 'true contacted|');
select test.eq('the page of the lead says who said so', (select n.note || ' ' || s.name from zil.lead_notes n join app.staff s on s.id = n.staff_id where n.lead_id = test.id('ir:l1')), 'No answer needed. Sales Irwin');
select test.ok('nobody is told they were contacted', (select last_contact_at is null from app.lead where id = test.id('ir:l1')));
select test.eq('and back', pg_temp.does('sales', 'undone', pg_temp.c('l1')) || ' ' || pg_temp.ld('l1') || '|' || pg_temp.waits('l1'), 'true new|inbox list agent');
select pg_temp.does('sales', 'done', pg_temp.c('l1'));
update app.lead set last_contact_at = now() where id = test.id('ir:l1');
select test.eq('a lead somebody reached since stays contacted', pg_temp.does('sales', 'undone', pg_temp.c('l1')) || ' ' || pg_temp.ld('l1'), 'true contacted');
select test.eq('a number and no address: who could write to them', pg_temp.does('sales', 'done', pg_temp.c('l2')) || ' ' || pg_temp.ld('l2'), 'true contacted');
select pg_temp.does('sales', 'done', pg_temp.c('l5'));
select test.eq('a partner request never waited in the inbox: it stays on Leads', pg_temp.ld('l5'), 'new');
-- the reminder of the person who took it
update app.lead set assigned_at = now() - interval '2 days' where id = test.id('ir:l3');
select app.lead_owner_todo();
select test.eq('the one who took it is reminded', pg_temp.waits('l3'), 'inbox todo');
select pg_temp.does('support', 'done', pg_temp.c('l3'));
select test.eq('not any more', pg_temp.waits('l3'), '');
select pg_temp.does('support', 'undone', pg_temp.c('l3'));
select test.eq('and again, once', pg_temp.waits('l3') || (select count(*) from app.todo where source = pg_temp.c('l3') and done_at is null), 'inbox todo1');
select pg_temp.does('support', 'release', pg_temp.c('l3'));
select test.eq('given back: it is no reminder of theirs', pg_temp.waits('l3'), 'inbox list agent');

-- who may say so: who may answer
create temp table was as select pg_get_functiondef('app._inbox_can(uuid, text, text, text)'::regprocedure) as def;
do $$ begin execute format('create or replace function app._inbox_can(p_staff uuid, p_what text, p_person text, p_lead text) returns boolean language sql stable set search_path = app, pg_temp as $f$ select p_what <> ''text'' and app._inbox_sees(p_staff, p_person, p_lead) and (p_staff <> %L or p_what = ''link'') $f$', test.id('ir:sales2')); end $$;
select test.eq('who may link, and not answer, does none of it', (select string_agg(distinct pg_temp.does('sales2', x, pg_temp.c('l3')), ' ') from unnest(array['take', 'release', 'done', 'undone']) x), 'You can read this conversation, not answer it.');
select test.eq('and the screen knows', (select string_agg(concat_ws(' ', t ->> 'can_link', t ->> 'can_take', t ->> 'can_done'), ', ' order by o) from unnest(array['sales', 'sales2']) with ordinality u(w, o), lateral (select pg_temp.d(w, 'staff_read', 'inbox', jsonb_build_object('what', 'thread', 'c', pg_temp.c('l3'))) as t) x), 'true true true, true false false');
do $$ begin execute (select def from was); end $$;

-- a chat: it waits no longer anywhere, a later question does
create function pg_temp.chat() returns text language sql as $$ select concat_ws(' ', c.status, c.closed_reason, case when exists (select 1 from app.reply_event e where e.channel = 'chat' and e.ref = c.id::text and e.replied_at is null) then 'reminder' end,
  case when exists (select 1 from app.inbox_wait w where w.key = 'chat:' || c.id) then 'menu' end) from app.chat_conversation c where c.id = test.id('ir:chat') $$;
update app.reply_channel set enabled = true where channel = 'chat';
insert into app.chat_conversation (id, name, token, status, human_requested_at, last_visitor_at) values (test.id('ir:chat'), 'Ira Chat', repeat('f', 64), 'waiting', now() - interval '1 hour', now() - interval '1 hour');
insert into app.chat_message (conversation_id, sender, body, at) values (test.id('ir:chat'), 'visitor', 'Is anybody there', now() - interval '1 hour');
select app.inbox_wait_fill();
select test.eq('a chat waits, with its reminder', pg_temp.chat(), 'waiting reminder menu');
select test.eq('an older message on the screen: it still waits', pg_temp.does('sales', 'done', 'chat:' || test.id('ir:chat'), now() - interval '2 hours') || ' ' || pg_temp.chat(), 'true waiting reminder menu');
select test.eq('no answer needed: nothing waits', pg_temp.does('sales', 'done', 'chat:' || test.id('ir:chat')) || ' ' || pg_temp.chat(), 'true closed staff');
select test.eq('and back, with the reminder', pg_temp.does('sales', 'undone', 'chat:' || test.id('ir:chat')) || ' ' || pg_temp.chat(), 'true waiting reminder menu');
select pg_temp.does('sales', 'done', 'chat:' || test.id('ir:chat'));
select test.eq('thanks is for the assistant', app.chat_visitor_message(repeat('f', 64), 'ok thanks') ->> 'status', 'ai');
update app.chat_conversation set status = 'waiting' where id = test.id('ir:chat');
insert into app.chat_message (conversation_id, sender, body) values (test.id('ir:chat'), 'visitor', 'Well');
select pg_temp.does('sales', 'done', 'chat:' || test.id('ir:chat'));
select test.eq('a question waits for a person again', app.chat_visitor_message(repeat('f', 64), 'And what about Sunday') ->> 'status', 'waiting');
