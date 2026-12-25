-- 0138: two people of the team, one opens a waiting chat, the unread numbers of both drop and it still waits; an alert opened on one
-- device is read on the other, for that person only.
select test.suite('alert seen');
select test.mk_staff('Seen Ada', 'support') as ada \gset
select test.mk_staff('Seen Sam', 'support') as sam \gset
create function pg_temp.bell(p_who uuid) returns integer language sql as $$ select (app.alerts_desk(p_who) ->> 'unread')::integer $$;
select pg_temp.bell(:'ada') as a0, pg_temp.bell(:'sam') as s0, app.chat_unread() as c0 \gset
select app.chat_open('{"vid": "00000000-0000-4000-8000-0000000138e1", "page": "/"}') ->> 'token' as tok \gset
select app.chat_visitor_message(:'tok', 'May I speak with a person?');
select app.chat_handoff(:'tok', 'asked for a person');
select id as cid from app.chat_conversation where token = :'tok' \gset
select test.eq('it waits: an alert each', concat_ws(' ', app.chat_unread(), pg_temp.bell(:'ada'), pg_temp.bell(:'sam')), concat_ws(' ', :c0 + 1, :a0 + 1, :s0 + 1));
select app.chat_thread(:'ada', jsonb_build_object('id', :'cid'));
select test.eq('Ada opens it: Sam''s number drops too', concat_ws(' ', app.chat_unread(), pg_temp.bell(:'ada'), pg_temp.bell(:'sam')), concat_ws(' ', :c0, :a0, :s0));
select test.eq('it still waits for an answer', (select concat_ws(' ', x ->> 'unread', x ->> 'needs_reply', x ->> 'status') from jsonb_array_elements(app.chat_inbox(:'sam', '{}') -> 'chats') x where x ->> 'id' = :'cid'), '0 true waiting');
insert into app.alert (staff_id, code, tier, title, url, grp) select x, 'test_138', 'normal', 'An order', '/staff/orders/00000000-0000-4000-8000-0000000138aa', 'test' from unnest(array[:'ada', :'sam']::uuid[]) x;
select test.eq('Ada opens the page on her phone', app.alert_seen(:'ada', null, '/staff/orders/00000000-0000-4000-8000-0000000138aa'), 1);
select test.eq('it is read on her computer, and Sam still has his', concat_ws(' ', pg_temp.bell(:'ada'), pg_temp.bell(:'sam')), concat_ws(' ', :a0, :s0 + 1));
