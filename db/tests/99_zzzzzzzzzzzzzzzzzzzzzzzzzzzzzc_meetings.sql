-- Calls by appointment and the private calendar (0237).
select test.suite('99 meetings');
select test.mk_staff('adm237', 'admin') as adm, test.mk_staff('sal237', 'sales') as sal, test.mk_staff('ss237', 'sales') as sal2, test.mk_staff('pro237', 'production') as pro, test.mk_staff('fin237', 'finance') as fin \gset
create function pg_temp.door(p_staff uuid, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(p_staff, 'aal2', p_call, p_name, p) $$;
create function pg_temp.act(p_staff uuid, p jsonb) returns text language sql as $$ select pg_temp.door(p_staff, 'staff_do', 'meeting_act', p) ->> 'message' $$;
create function pg_temp.mails(p_to text, p_template text) returns bigint language sql as $$ select count(*) from zil.email_jobs where template = p_template and to_address = p_to $$;
create function pg_temp.cal(p_to text, p_template text) returns text language sql as $$ select concat_ws(' ', vars #>> '{_calendar,method}', vars #>> '{_calendar,sequence}', vars #>> '{_calendar,uid}') from zil.email_jobs where template = p_template and to_address = p_to order by (vars #>> '{_calendar,sequence}')::int desc limit 1 $$;
insert into app.lead (name, email, phone, kind, owner_id) values ('Lena Lead', 'lena237@example.test', '+14165550137', 'quote', :'sal') returning id as lead \gset
insert into app.lead (name, email, kind, owner_id) values ('Lars Lead', 'lars237@example.test', 'quote', :'sal') returning id as lead2 \gset
insert into zil.print_shops (slug, name, contact_name, email, status) values ('call237', 'Call Press', 'Cal Press', 'cal237@example.test', 'applied') returning id as shop \gset

-- ---------------------------------------------------------------- hours and the link
select test.throws('no hours, no link', format('select pg_temp.act(%L, %L)', :'sal', jsonb_build_object('do', 'invite', 'lead_id', :'lead', 'topic', 'Your hoodies')), 'Set your hours');
select test.throws('half a day', format('select pg_temp.act(%L, ''{"do":"hours","from_1":"09:00"}'')', :'sal'), 'both times');
select test.throws('a day that ends before it starts', format('select pg_temp.act(%L, ''{"do":"hours","from_1":"12:00","to_1":"09:00"}'')', :'sal'), 'end comes after');
select test.throws('no time at all', format('select pg_temp.act(%L, ''{"do":"hours","from_1":"nine","to_1":"ten"}'')', :'sal'), 'like 09:30');
select jsonb_build_object('do', 'hours') || jsonb_object_agg('from_' || d, '09:00') || jsonb_object_agg('to_' || d, '10:45') as week from generate_series(1, 7) d \gset
select pg_temp.act(:'sal', :'week') is not null; select pg_temp.act(:'pro', :'week') is not null;
select test.eq('three calls of 30 minutes fit from 09:00 to 10:45', (select string_agg(to_char(starts_at at time zone 'America/Toronto', 'HH24:MI'), ' ' order by starts_at) from app.meeting_slots(:'sal') where (starts_at at time zone 'America/Toronto')::date = app.today() + 3), '09:00 09:30 10:00');
select pg_temp.act(:'sal', jsonb_build_object('do', 'off', 'day', app.today() + 3)) is not null;
select test.eq('a day off has none', (select count(*) from app.meeting_slots(:'sal') where (starts_at at time zone 'America/Toronto')::date = app.today() + 3), 0::bigint);
select test.throws('a colleague in Sales does not use this lead', format('select pg_temp.act(%L, %L)', :'sal2', jsonb_build_object('do', 'invite', 'lead_id', :'lead', 'topic', 'Your hoodies')), 'does not exist');
select test.throws('Finance invites no lead', format('select pg_temp.act(%L, %L)', :'fin', jsonb_build_object('do', 'invite', 'lead_id', :'lead', 'topic', 'Your hoodies')), 'Sales, Support and Admin');
select pg_temp.act(:'sal', jsonb_build_object('do', 'invite', 'lead_id', :'lead', 'topic', 'Your hoodies')) is not null;
select test.throws('one link a day', format('select pg_temp.act(%L, %L)', :'sal', jsonb_build_object('do', 'invite', 'lead_id', :'lead', 'topic', 'Your hoodies')), 'got your link today');
select pg_temp.act(:'sal', jsonb_build_object('do', 'invite', 'lead_id', :'lead2', 'topic', 'Your mugs')) is not null;
select pg_temp.act(:'pro', jsonb_build_object('do', 'invite', 'shop_id', :'shop', 'topic', 'How jobs work')) is not null;
select test.eq('each got one email', pg_temp.mails('lena237@example.test', 'meeting_invite') || ' ' || pg_temp.mails('cal237@example.test', 'meeting_invite'), '1 1');
select token as tok from zil.meeting_links where lead_id = :'lead' \gset
select token as tok2 from zil.meeting_links where lead_id = :'lead2' \gset
select test.eq('the page names the person and the topic, and no address', (select concat_ws('|', x ->> 'with', x ->> 'topic', x ->> 'state', jsonb_array_length(x -> 'slots') > 10, x::text like '%@%') from app.meeting_page(:'tok') x), (select split_part(name, ' ', 1) from app.staff where id = :'sal') || '|Your hoodies|open|t|f');
select test.eq('a link nobody made', app.meeting_page(repeat('0', 48)), null::jsonb);

-- ---------------------------------------------------------------- a time is given once
select starts_at as t1 from app.meeting_slots(:'sal') order by 1 offset 6 limit 1 \gset
select starts_at as t2 from app.meeting_slots(:'sal') order by 1 offset 8 limit 1 \gset
create function pg_temp.book(p_tok text, p_at timestamptz, p_more jsonb default '{}') returns jsonb language sql as $$ select app.meeting_book(p_tok, jsonb_build_object('starts_at', p_at, 'phone', '416 555 0137', 'note', 'After lunch', 'tz', 'America/Vancouver') || p_more) $$;
select test.throws('a call needs a phone number', format('select pg_temp.book(%L, %L, ''{"phone":"12"}'')', :'tok', :'t1'), 'phone number');
select test.throws('a time outside the hours', format('select pg_temp.book(%L, %L)', :'tok', :'t1'::timestamptz + interval '7 minutes'), 'not available');
select test.throws('a time in the past', format('select pg_temp.book(%L, %L)', :'tok', now() - interval '1 day'), 'not available');
select pg_temp.book(:'tok', :'t1') is not null; select pg_temp.book(:'tok', :'t1') is not null;
select test.eq('pressed twice: one call, one email each', (select count(*) from zil.meetings where staff_id = :'sal') || ' ' || pg_temp.mails('lena237@example.test', 'meeting_confirmed') || ' ' || (select count(*) from zil.email_jobs where template = 'staff_meeting_booked' and vars ->> 'who' = 'Lena Lead'), '1 1 1');
select test.throws('another person does not get that time', format('select pg_temp.book(%L, %L)', :'tok2', :'t1'), 'not available');
select id as link2 from zil.meeting_links where token = :'tok2' \gset
select test.throws('and the table itself refuses it', format('insert into zil.meetings (link_id, staff_id, starts_at, ends_at, phone) values (%L, %L, %L, %L, ''+14165550137'')', :'link2', :'sal', :'t1'::timestamptz + interval '15 minutes', :'t1'::timestamptz + interval '45 minutes'), 'just took');
select test.ok('the email gives their time and Toronto time', (select vars ->> 'when' like '% your time (%Toronto time)' from zil.email_jobs where template = 'meeting_confirmed' and to_address = 'lena237@example.test'));
select pg_temp.cal('lena237@example.test', 'meeting_confirmed') as first_cal \gset
select pg_temp.book(:'tok', :'t2') is not null;
select test.eq('moved: the same event, one higher', pg_temp.cal('lena237@example.test', 'meeting_confirmed'), replace(:'first_cal', 'REQUEST 0', 'REQUEST 1'));
select test.ok('the first time is available again', exists (select 1 from app.meeting_slots(:'sal') where starts_at = :'t1'));
select test.eq('the staff page has the call', (select string_agg(c ->> 'who', ',') from jsonb_array_elements(pg_temp.door(:'sal', 'staff_read', 'meetings') -> 'calls') c), 'Lena Lead');
select test.eq('not the page of a colleague', pg_temp.door(:'sal2', 'staff_read', 'meetings') -> 'calls', '[]'::jsonb);
select test.throws('who cannot cancel it', format('select pg_temp.act(%L, %L)', :'sal2', jsonb_build_object('do', 'cancel', 'id', (select id from zil.meetings where staff_id = :'sal'), 'why', 'I am away')), 'colleague');
select test.eq('the lead page shows it', pg_temp.door(:'sal', 'staff_read', 'meeting_of', jsonb_build_object('lead_id', :'lead')) #>> '{link,call,state}', 'booked');

-- ---------------------------------------------------------------- the reminder, a cancellation
update zil.meetings set starts_at = now() + interval '20 hours', ends_at = now() + interval '20 hours 30 minutes', created_at = now() - interval '3 days' where staff_id = :'sal';
select app.meetings_tick(); select app.meetings_tick();
select test.eq('one reminder the day before', pg_temp.mails('lena237@example.test', 'meeting_reminder'), 1::bigint);
select app.meeting_cancel(:'tok', 'I am travelling') is not null; select app.meeting_cancel(:'tok') is not null;
select test.eq('cancelled once, with the event taken out of the calendar', pg_temp.mails('lena237@example.test', 'meeting_cancelled') || ' ' || pg_temp.cal('lena237@example.test', 'meeting_cancelled'), '1 ' || replace(:'first_cal', 'REQUEST 0', 'CANCEL 2'));
select test.eq('the staff member hears why', (select vars ->> 'why' from zil.email_jobs where template = 'staff_meeting_cancelled' and vars ->> 'who' = 'Lena Lead'), 'I am travelling');
select pg_temp.book(:'tok', :'t1') is not null;
select test.eq('the same link picks another time', app.meeting_page(:'tok') ->> 'state', 'booked');
select id as call from zil.meetings where staff_id = :'sal' and status = 'booked' \gset
select test.throws('staff say why', format('select pg_temp.act(%L, %L)', :'sal', jsonb_build_object('do', 'cancel', 'id', :'call', 'why', '')), 'Say why');

-- a person who left
update app.staff set active = false where id = :'sal';
select app.meetings_tick() is not null; select app.meetings_tick() is not null;
select test.eq('their call is one To do for Sales', (select string_agg(role || ': ' || title, ';') from app.todo where source = 'meeting:' || :'call' and done_at is null), 'sales: Take over a call: Lena Lead');
select test.eq('and nobody picks a time of theirs', app.meeting_page(:'tok2') ->> 'state', 'gone');
-- ticked while the call still has nobody: not back a few minutes later
update app.todo set done_at = now() where source = 'meeting:' || :'call' and done_at is null;
select app.meetings_tick() is not null;
select test.eq('a To do that was ticked is not back at the next look', (select count(*) from app.todo where source = 'meeting:' || :'call' and done_at is null), 0::bigint);
update app.todo set done_at = now() - interval '13 hours' where source = 'meeting:' || :'call';
select app.meetings_tick() is not null;
select test.eq('it is back half a day later, as the call is still to be taken', (select count(*) from app.todo where source = 'meeting:' || :'call' and done_at is null), 1::bigint);
select pg_temp.act(:'sal2', jsonb_build_object('do', 'take', 'id', :'call')) is not null;
select test.eq('nothing about it goes to a person who left', (select count(*) from zil.email_jobs where dedupe_key like 'staff_meeting_taken:%'), 0::bigint);
select test.eq('a colleague takes it', (select staff_id from zil.meetings where id = :'call') || ' ' || (select count(*) from app.todo where source = 'meeting:' || :'call' and done_at is null), :'sal2' || ' 0');

-- a colleague who is here loses the call from their calendar
select sequence as seq from zil.meetings where id = :'call' \gset
select pg_temp.act(:'adm', jsonb_build_object('do', 'take', 'id', :'call')) is not null;
select test.eq('the one who had it gets the event cancelled, one higher, and reads who has it', (select concat_ws('|', vars #>> '{_calendar,method}', (vars #>> '{_calendar,sequence}')::int - :seq, vars #>> '{_calendar,uid}', vars ->> 'by', vars ->> 'taker' = (select split_part(name, ' ', 1) from app.staff where id = :'adm')) from zil.email_jobs where template = 'staff_meeting_cancelled' and to_address = (select email from app.staff where id = :'sal2')), 'CANCEL|1|call-' || :'call' || '@zillions.ink|taken|t');
select test.eq('and the new one gets it', (select vars #>> '{_calendar,method}' from zil.email_jobs where template = 'staff_meeting_booked' and to_address = (select email from app.staff where id = :'adm')), 'REQUEST');
update zil.meetings set staff_id = :'sal2' where id = :'call';

-- ---------------------------------------------------------------- a call that was held, then another one
select pg_temp.act(:'pro', :'week') is not null;
select token as tok3, id as link3 from zil.meeting_links where shop_id = :'shop' \gset
insert into zil.meetings (link_id, staff_id, starts_at, ends_at, phone) values (:'link3', :'pro', now() - interval '2 days', now() - interval '2 days' + interval '30 minutes', '+14165550137');
update zil.meeting_links set sent_at = now() - interval '3 days' where id = :'link3';
select pg_temp.act(:'pro', jsonb_build_object('do', 'invite', 'shop_id', :'shop', 'topic', 'Your first jobs')) is not null;
select vars ->> 'token' as tok4 from zil.email_jobs where template = 'meeting_invite' and to_address = 'cal237@example.test' order by created_at desc, id limit 1 \gset
select test.eq('the link of a held call is not sent again: the new one is open', (select count(distinct vars ->> 'token') from zil.email_jobs where template = 'meeting_invite' and to_address = 'cal237@example.test') || ' ' || (select string_agg(app.meeting_page(token) ->> 'state', ' ' order by created_at) from zil.meeting_links where shop_id = :'shop'), '2 past open');
select starts_at as t4 from app.meeting_slots(:'pro') order by 1 offset 3 limit 1 \gset
select test.ok('and it books', (pg_temp.book((select token from zil.meeting_links where shop_id = :'shop' order by created_at desc limit 1), :'t4') ->> 'ok')::boolean);

-- ---------------------------------------------------------------- the event leaves with its email
select j.id as job from zil.email_jobs j where j.template = 'meeting_cancelled' and j.to_address = 'lena237@example.test' \gset
select app.email_job_done(:'job', 'Cancelled', '<p>x</p>', 'x') is not null;
select test.eq('the sender gets it', (select r #>> '{calendar,method}' from jsonb_array_elements(app.outbox_due(200) -> 'rows') r where r ->> 'to' = 'lena237@example.test'), 'CANCEL');

-- ---------------------------------------------------------------- the private calendar
select pg_temp.act(:'sal2', '{"do":"feed_new"}') is not null;
select pg_temp.act(:'pro', '{"do":"feed_new"}') is not null;
update app.lead set owner_id = :'sal2', next_on = app.today() + 2, next_step = 'Call +1 416 555 0137 or write to lars237@example.test' where id = :'lead2';
update zil.meeting_links set topic = 'Sizes, call 416 555 0137' where lead_id = :'lead';
select pg_temp.door(:'sal2', 'staff_read', 'meetings') ->> 'feed' as feed \gset
select test.eq('calls and follow-up days', (select string_agg(e ->> 'title', '; ' order by e ->> 'title') from jsonb_array_elements(app.calendar_feed(:'feed') -> 'events') e), 'Call Lena; Follow up: Lars');
select test.ok('no phone number and no address in it', replace(app.calendar_feed(:'feed')::text, '@zillions.ink', '') !~ '(@|555)');   -- the id of a call ends in our own domain
select test.ok('nor a last name', app.calendar_feed(:'feed')::text !~ 'Lead');
update app.lead set name = 'lars237@example.test' where id = :'lead2';
select test.ok('an address typed as a name stays here', app.calendar_feed(:'feed')::text like '%Follow up: a lead%');
select test.ok('print and ship days are for Admin and Production', exists (select 1 from jsonb_array_elements(app.calendar_feed((select token from zil.calendar_feeds where staff_id = :'pro')) -> 'events') e where e ->> 'title' like 'Print by: J-%')
  = exists (select 1 from zil.fulfilment_jobs where status not in ('shipped', 'delivered', 'cancelled') and print_due between app.today() - 14 and app.today() + 365));
select pg_temp.act(:'sal2', '{"do":"feed_new"}') is not null;
select test.eq('a new address ends the old one', app.calendar_feed(:'feed'), null::jsonb);
select token as feed2 from zil.calendar_feeds where staff_id = :'sal2' \gset
update app.staff set suspended_at = now() where id = :'sal2';
select test.eq('a suspended person has none', app.calendar_feed(:'feed2'), null::jsonb);
