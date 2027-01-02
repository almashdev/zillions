-- Print shops we would like to work with (0247): a person writes, one follow-up at most, and a stop is a stop.
select test.suite('99 prospects');
select test.mk_staff('adm236', 'admin') as adm, test.mk_staff('sal236', 'sales') as sal, test.mk_staff('pro236', 'production') as pro \gset
create function pg_temp.door(p_staff uuid, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(p_staff, 'aal2', p_call, p_name, p) $$;
create function pg_temp.act(p_staff uuid, p jsonb) returns jsonb language sql as $$ select pg_temp.door(p_staff, 'staff_do', 'prospect_act', p) $$;
create function pg_temp.page(p_staff uuid, p_id uuid) returns jsonb language sql as $$ select pg_temp.door(p_staff, 'staff_read', 'prospect', jsonb_build_object('id', p_id)) $$;
create function pg_temp.new(p_mail text, p_more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('do', 'save', 'name', 'Maple Example Press', 'city', 'Ottawa', 'province', 'ON', 'email', p_mail, 'email_source', 'https://press.example.test/contact', 'published_ok', 'on', 'relevance', 'They print T-shirts for teams.', 'm_dtg', 'on') || p_more $$;
create function pg_temp.mails(p_to text) returns bigint language sql as $$ select count(*) from zil.email_jobs where template = 'shop_recruit' and to_address = p_to $$;
create function pg_temp.write(p_staff uuid, p_id uuid) returns text language plpgsql as $$
declare t jsonb := pg_temp.page(p_staff, p_id) -> 'template';
begin
  perform pg_temp.act(p_staff, jsonb_build_object('do', 'draft', 'id', p_id, 'subject', t ->> 'subject', 'body', t ->> 'body'));
  return pg_temp.act(p_staff, jsonb_build_object('do', 'send', 'id', p_id, 'seal', pg_temp.page(p_staff, p_id) ->> 'seal')) ->> 'message';
end $$;
select value as email_was from zil.settings where key = 'email' \gset
update zil.settings set value = value || '{"footer_address": "Zillions, Toronto, Ontario, Canada"}' where key = 'email';

select test.throws('Production does not see the list', format('select pg_temp.door(%L, ''staff_read'', ''prospects'')', :'pro'), 'Sales and Admin');
select test.throws('nor writes', format('select pg_temp.act(%L, %L)', :'pro', pg_temp.new('a236@example.test')), 'Sales and Admin');
select test.throws('no page where the address is published', format('select pg_temp.act(%L, %L)', :'sal', pg_temp.new('a236@example.test', '{"email_source":"a friend"}')), 'web page');
select test.throws('no tick', format('select pg_temp.act(%L, %L)', :'sal', pg_temp.new('a236@example.test', '{"published_ok":""}')), 'we may not write');
select test.throws('no reason why it is about their work', format('select pg_temp.act(%L, %L)', :'sal', pg_temp.new('a236@example.test', '{"relevance":"shop"}')), 'why our email');
select (pg_temp.act(:'sal', pg_temp.new('A236@example.test')) ->> 'id')::uuid as p1 \gset
select test.throws('the same address twice', format('select pg_temp.act(%L, %L)', :'adm', pg_temp.new('a236@example.test')), 'on the list already');
select test.ok('without our full address nothing goes', pg_temp.page(:'sal', :'p1') #>> '{next,why}' like '%postal code%');
update zil.settings set value = value || '{"footer_address": "Zillions, 1 Test Street, Toronto, Ontario, K1A 0B1"}' where key = 'email';
select test.eq('the template fills in the shop, the city and who writes', (select (t ->> 'subject') || '|' || (t ->> 'body' like '%looking for print shops in Ottawa.%') || '|' || (t ->> 'body' ~ '\{') from (select pg_temp.page(:'sal', :'p1') -> 'template' t) x), 'Print jobs for Maple Example Press|true|false');
select test.throws('nothing goes without a preview', format('select pg_temp.act(%L, %L)', :'sal', jsonb_build_object('do', 'send', 'id', :'p1')), 'preview first');
select test.throws('a name left in brackets', format('select pg_temp.act(%L, %L)', :'sal', jsonb_build_object('do', 'draft', 'id', :'p1', 'subject', 'Print jobs for you', 'body', 'Hello {first_name}, we would like to send you print jobs from time to time.')), 'curly brackets');
select pg_temp.act(:'sal', jsonb_build_object('do', 'draft', 'id', :'p1', 'subject', 'Print jobs for you', 'body', 'Hello, we would like to send you print jobs from time to time. May I tell you more?')) is not null;
select pg_temp.page(:'sal', :'p1') ->> 'seal' as seal \gset
select pg_temp.act(:'adm', jsonb_build_object('do', 'draft', 'id', :'p1', 'subject', 'Print jobs for you all', 'body', 'Hello, we would like to send you print jobs from time to time. May I tell you more?')) is not null;
select test.throws('what was read is what goes', format('select pg_temp.act(%L, %L)', :'sal', jsonb_build_object('do', 'send', 'id', :'p1', 'seal', :'seal')), 'changed after');
select test.eq('so nothing went yet', pg_temp.mails('a236@example.test'), 0::bigint);
select pg_temp.page(:'sal', :'p1') ->> 'seal' as seal \gset
select test.ok('sent', pg_temp.act(:'sal', jsonb_build_object('do', 'send', 'id', :'p1', 'seal', :'seal')) ->> 'message' like 'On its way to Maple Example Press.%');
select test.throws('pressed twice it goes once', format('select pg_temp.act(%L, %L)', :'sal', jsonb_build_object('do', 'send', 'id', :'p1', 'seal', :'seal')), 'One follow-up is possible from');
select test.eq('one email, as marketing', pg_temp.mails('a236@example.test') || ' ' || (select category from zil.email_jobs where template = 'shop_recruit' and to_address = 'a236@example.test'), '1 marketing');
select test.eq('it may go, and it is no consent for anything else', app.prospect_may('a236@example.test') || ' ' || app.may_market_email('a236@example.test'), 'true false');
select test.throws('the address stays what it was', format('select pg_temp.act(%L, %L)', :'sal', pg_temp.new('b236@example.test', jsonb_build_object('id', :'p1'))), 'We wrote to this address');
update zil.prospect_messages set created_at = now() - interval '8 days' where prospect_id = :'p1';
select test.ok('a week later one follow-up', pg_temp.write(:'sal', :'p1') like 'On its way%');
select test.throws('and never a third', format('select pg_temp.write(%L, %L)', :'sal', :'p1'), 'Nothing more goes out');
select test.eq('two in all', pg_temp.mails('a236@example.test'), 2::bigint);

-- an answer, a stop, an application
select (pg_temp.act(:'sal', pg_temp.new('c236@example.test')) ->> 'id')::uuid as p2 \gset
select pg_temp.write(:'sal', :'p2') is not null;
select app.inbox_mail_in(jsonb_build_object('message_id', '<auto-236>', 'from', 'c236@example.test', 'to', 'hello@example.test', 'subject', 'Out of office', 'body', 'I am away', 'automated', true, 'received_at', now())) is not null;
select test.eq('an out of office note is no answer', (select status from zil.shop_prospects where id = :'p2'), 'written');
select app.inbox_mail_in(jsonb_build_object('message_id', '<yes-236>', 'from', 'c236@example.test', 'to', 'hello@example.test', 'subject', 'Re: jobs', 'body', 'Tell me more', 'words', 'Tell me more', 'received_at', now())) is not null;
select test.eq('an answer is, and what had not left stays here', (select status from zil.shop_prospects where id = :'p2') || ' ' || app.prospect_may('c236@example.test') || ' ' || (select error is not null from zil.email_jobs where template = 'shop_recruit' and to_address = 'c236@example.test'), 'answered false true');
update zil.prospect_messages set created_at = now() - interval '9 days' where prospect_id = :'p2';
select test.throws('no follow-up after an answer', format('select pg_temp.write(%L, %L)', :'sal', :'p2'), 'They answered');
select (pg_temp.act(:'sal', pg_temp.new('d236@example.test')) ->> 'id')::uuid as p3 \gset
select pg_temp.write(:'sal', :'p3') is not null;
select app.unsubscribe(app.unsubscribe_token('d236@example.test')) is not null;
select test.eq('one press on the link in the email stops it', (select status from zil.shop_prospects where id = :'p3') || ' ' || app.prospect_may('d236@example.test'), 'stopped false');
select test.throws('for good', format('select pg_temp.write(%L, %L)', :'adm', :'p3'), 'asked us to stop');
select (pg_temp.act(:'adm', pg_temp.new('e236@example.test')) ->> 'id')::uuid as p4 \gset
insert into zil.print_shops (slug, name, email, status) values ('press236', 'Maple Example Press', 'e236@example.test', 'applied');
select test.eq('it applied', (select status from zil.shop_prospects where id = :'p4'), 'applied');
update zil.print_shops set status = 'approved' where slug = 'press236';
select test.eq('and joined', (select status || ' ' || (shop_id is not null) from zil.shop_prospects where id = :'p4'), 'joined true');
select test.throws('a shop that is with us is not added', format('select pg_temp.act(%L, %L)', :'sal', pg_temp.new('e236@example.test')), 'on the list already');
select (pg_temp.act(:'sal', pg_temp.new('f236@example.test')) ->> 'id')::uuid as p5 \gset
select pg_temp.act(:'sal', jsonb_build_object('do', 'close', 'id', :'p5', 'why', 'Too far')) is not null;
select pg_temp.act(:'sal', jsonb_build_object('do', 'open', 'id', :'p5')) is not null;
select test.eq('not a fit, then opened again', (select status from zil.shop_prospects where id = :'p5'), 'new');
update zil.settings set value = value || '{"per_day": 2}' where key = 'recruit';
select test.throws('a person writes to a few a day', format('select pg_temp.write(%L, %L)', :'sal', :'p5'), 'Write to the next one tomorrow');
select test.ok('another person may', pg_temp.write(:'adm', :'p5') like 'On its way%');
select test.eq('the list, newest first', (select string_agg(r ->> 'email', ' ') from jsonb_array_elements(pg_temp.door(:'sal', 'staff_read', 'prospects', '{"q":"236@"}') -> 'rows') r), 'f236@example.test e236@example.test d236@example.test c236@example.test a236@example.test');
update zil.settings set value = value || '{"per_day": 20}' where key = 'recruit';

-- an email that waits for the morning was taken by a run already: a stop or an answer in the night still holds it back
create function pg_temp.night(p_staff uuid, p_mail text) returns uuid language plpgsql as $$
declare v uuid := (pg_temp.act(p_staff, pg_temp.new(p_mail)) ->> 'id')::uuid;
begin
  perform pg_temp.write(p_staff, v);
  perform app.email_job_done((select id from zil.email_jobs where template = 'shop_recruit' and to_address = p_mail), 'Print jobs', '<p>x</p>', 'x', 'https://zillions.example.test/u/x');
  return v;
end $$;
create function pg_temp.out(p_mail text) returns text language sql as $$ select status || ' ' || (claimed_at is not null) from app.notification_outbox where template = 'shop_recruit' and to_address = p_mail $$;
select pg_temp.night(:'adm', 'g236@example.test') is not null; select pg_temp.night(:'adm', 'h236@example.test') is not null; select pg_temp.night(:'adm', 'i236@example.test') is not null;
select app.outbox_due(200) is not null;
select test.eq('taken by the evening run, still here', pg_temp.out('g236@example.test') || ' ' || pg_temp.out('h236@example.test'), 'queued true queued true');
select app.unsubscribe(app.unsubscribe_token('g236@example.test')) is not null;
select test.eq('a stop in the night: it does not leave in the morning', pg_temp.out('g236@example.test'), 'suppressed true');
select app.inbox_mail_in(jsonb_build_object('message_id', '<night-236>', 'from', 'h236@example.test', 'to', 'hello@example.test', 'subject', 'Re: jobs', 'body', 'Call me', 'words', 'Call me', 'received_at', now())) is not null;
select test.eq('an answer in the night too', pg_temp.out('h236@example.test'), 'suppressed true');
insert into app.email_suppression (address, reason) values ('i236@example.test', 'complaint') on conflict do nothing;
update zil.shop_prospects set status = 'not_a_fit' where email = 'i236@example.test';
select app.outbox_drop_late() is not null;
select test.eq('looked at again before each run', pg_temp.out('i236@example.test'), 'suppressed true');

-- somebody who answered is never written to again, also after closing and opening
select id as p8 from zil.shop_prospects where email = 'h236@example.test' \gset
update zil.prospect_messages set created_at = now() - interval '9 days' where prospect_id = :'p8';
select pg_temp.act(:'adm', jsonb_build_object('do', 'close', 'id', :'p8', 'why', 'Too far')) is not null;
select pg_temp.act(:'adm', jsonb_build_object('do', 'open', 'id', :'p8')) is not null;
select test.eq('closed and opened again: still answered', (select status from zil.shop_prospects where id = :'p8') || ' ' || coalesce(pg_temp.page(:'adm', :'p8') #>> '{next,n}', 'none'), 'answered none');
select pg_temp.night(:'adm', 'j236@example.test') as p9 \gset
update zil.prospect_messages set created_at = now() - interval '9 days' where prospect_id = :'p9';
select pg_temp.act(:'adm', jsonb_build_object('do', 'close', 'id', :'p9', 'why', 'Too far')) is not null;
select app.inbox_mail_in(jsonb_build_object('message_id', '<closed-236>', 'from', 'j236@example.test', 'to', 'hello@example.test', 'subject', 'Re: jobs', 'body', 'Yes', 'words', 'Yes', 'received_at', now())) is not null;
select pg_temp.act(:'adm', jsonb_build_object('do', 'open', 'id', :'p9')) is not null;
select test.eq('an answer that came while it was closed counts', (select status from zil.shop_prospects where id = :'p9'), 'answered');
update zil.settings set value = :'email_was' where key = 'email';
