-- 0234 A new lead goes to one seller first, and only one person answers it (REQ-157).
select test.suite('lead waves');
create temp table was as select id from app.staff where role = 'sales' and active;
update app.staff set active = false where id in (select id from was);
insert into app.staff (id, email, name, role) select test.id('lw:' || lower(n)), lower(n) || '.lw@example.test', n || ' Wave', r from (values ('Ana', 'sales'), ('Bea', 'sales'), ('Cam', 'sales'), ('Sup', 'support'), ('Adm', 'admin'), ('Pro', 'production')) v(n, r);
create function pg_temp.d(p_who text, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(test.id('lw:' || p_who), 'aal2', p_call, p_name, p) $$;
create function pg_temp.say(p_who text, p_call text, p_name text, p jsonb) returns text language plpgsql as $$ begin perform pg_temp.d(p_who, p_call, p_name, p); return 'ok'; exception when others then return sqlerrm; end $$;
create function pg_temp.l(p text) returns app.lead language sql as $$ select x from app.lead x where id = test.id('lw:' || p) $$;
create function pg_temp.to_who(p text) returns text language sql as $$ select coalesce((select split_part(name, ' ', 1) from app.staff where id = (pg_temp.l(p)).offered_to), 'all') $$;
create function pg_temp.mk(p text, p_kind text default 'quote') returns void language sql as $$ insert into app.lead (id, name, email, phone, message, kind) values (test.id('lw:' || p), 'Lead ' || p, p || '@lw-client.ca', '+155555501' || (20 + (select count(*) from app.lead where email like '%@lw-client.ca')), 'Forty shirts', p_kind) $$;
create function pg_temp.j(p_who text, p text) returns jsonb language sql as $$ select pg_temp.d(p_who, 'staff_read', 'lead', jsonb_build_object('id', test.id('lw:' || p))) $$;
create function pg_temp.mail(p_who text, p text) returns text language sql as $$
  select pg_temp.say(p_who, 'staff_do', 'lead_email', jsonb_build_object('id', test.id('lw:' || p), 'subject', 'Your shirts', 'body', 'Here is what we can do.', 'html', '<p>x</p>', 'text', 'Here is what we can do.')) $$;
-- noon of today in Toronto, so that the test is the same at any hour
create temp table t as select (app.today() + time '12:00') at time zone 'America/Toronto' as noon;
update app.lead set wave = 100 where owner_id is null and status = 'new';

-- one seller: nothing waits
update app.staff set active = false where id in (test.id('lw:bea'), test.id('lw:cam'));
select pg_temp.mk('one');
update app.lead set created_at = (select noon from t) where id = test.id('lw:one');
select app.lead_waves(noon) from t;
select test.eq('with one seller a lead is open at once', pg_temp.to_who('one') || (pg_temp.l('one')).wave || (select count(*) from app.alert where code = 'lead_offered' and url like '%' || test.id('lw:one')), 'all00');
select pg_temp.say('ana', 'staff_do', 'lead_assign', jsonb_build_object('id', test.id('lw:one'), 'owner', test.id('lw:ana')));
select test.ok('and nobody takes it from the only seller', (pg_temp.l('one')).claim_until is null and (pg_temp.l('one')).owner_id = test.id('lw:ana'));

-- two sellers and more: one after another, then all
update app.staff set active = true where id in (test.id('lw:bea'), test.id('lw:cam'));
select pg_temp.mk('a'), pg_temp.mk('b'), pg_temp.mk('form', 'quote'), pg_temp.mk('shop', 'supplier');
update app.lead set source = 'unfinished_form' where id = test.id('lw:form');
update app.lead set created_at = (select noon from t) where id in (select test.id('lw:' || x) from unnest(array['a', 'b', 'form', 'shop']) x);
select test.eq('by night nothing is held', (select app.lead_waves(noon + interval '9 hours') from t), 0);
select app.lead_waves(noon) from t;
select test.eq('each is held for another seller, in turn', pg_temp.to_who('a') || pg_temp.to_who('b'), 'AnaBea');
select test.eq('an unfinished form and a shop are not', pg_temp.to_who('form') || pg_temp.to_who('shop'), 'allall');
select test.eq('the seller has one alert that opens the lead', (select string_agg(tier || ' ' || body, ',') from app.alert where code = 'lead_offered' and staff_id = test.id('lw:ana') and url = '/staff/leads/' || test.id('lw:a')), 'urgent It is held for you until 12:10 p.m. Open it and press Take this lead.');
select test.eq('the tick again in the same minute does nothing', (select app.lead_waves(noon) from t), 0);
-- the hold is read against the clock of the database
update app.lead set offered_until = now() + interval '10 minutes' where offered_to is not null;
select test.ok('the page says for whom', pg_temp.j('ana', 'a') -> 'held' ->> 'mine' = 'true' and pg_temp.j('bea', 'a') -> 'held' ->> 'name' = 'Ana' and pg_temp.j('bea', 'a') -> 'held' ->> 'mine' = 'false');
select test.ok('a colleague cannot take it', pg_temp.say('bea', 'staff_do', 'lead_assign', jsonb_build_object('id', test.id('lw:a'), 'owner', test.id('lw:bea'))) like 'This lead is held for Ana until % After that it is open.');
select test.ok('nor write to them', pg_temp.mail('bea', 'a') like 'This lead is held for Ana until %');
select test.eq('only who has it passes it on', pg_temp.say('bea', 'staff_do', 'lead_pass', jsonb_build_object('id', test.id('lw:a'))), 'This lead is not held for you.');
select test.eq('passed on', pg_temp.say('ana', 'staff_do', 'lead_pass', jsonb_build_object('id', test.id('lw:a'))), 'ok');
select test.eq('the next seller has it', pg_temp.to_who('a') || (select count(*) from app.alert where code = 'lead_offered' and staff_id = test.id('lw:ana') and url = '/staff/leads/' || test.id('lw:a') and read_at is null), 'Cam0');
update app.lead set offered_until = (select noon from t) where id = test.id('lw:a');
update app.lead set offered_until = greatest(now(), noon) + interval '10 minutes' from t where id = test.id('lw:b');
select app.lead_waves(noon + interval '1 minute') from t;
select test.eq('after two it is open to all', pg_temp.to_who('a') || (pg_temp.l('a')).wave, 'all100');
select test.eq('and the first and the second were not asked again', (select string_agg(ended, ',' order by id) from app.lead_offer where lead_id = test.id('lw:a')), 'passed,over');
select test.eq('taken in time', pg_temp.say('bea', 'staff_do', 'lead_assign', jsonb_build_object('id', test.id('lw:b'), 'owner', test.id('lw:bea'))), 'ok');
select test.eq('the hold is over', (select pg_temp.to_who('b') || ended from app.lead_offer where lead_id = test.id('lw:b')), 'alltaken');

-- one person answers
select test.eq('Ana starts to write', pg_temp.say('ana', 'staff_do', 'lead_answering', jsonb_build_object('id', test.id('lw:a'))), 'ok');
select test.ok('everybody sees it', pg_temp.j('sup', 'a') -> 'answering' ->> 'name' = 'Ana' and pg_temp.j('ana', 'a') -> 'answering' ->> 'mine' = 'true');
select test.ok('Support cannot write too', pg_temp.mail('sup', 'a') like 'Ana is answering this lead since % One person answers, so nothing was sent.');
select test.eq('and nothing was sent', (select count(*) from app.lead_email_sent where lead_id = test.id('lw:a')::text), 0::bigint);
select test.ok('a colleague cannot take over', pg_temp.say('cam', 'staff_do', 'lead_answering', jsonb_build_object('id', test.id('lw:a'), 'take', 'yes')) like 'Ana is answering%');
select test.eq('Production does not answer leads', pg_temp.say('pro', 'staff_do', 'lead_answering', jsonb_build_object('id', test.id('lw:a'))), 'Leads are answered by Sales, Support and Admins.');
select test.eq('Support takes over, and sends', pg_temp.say('sup', 'staff_do', 'lead_answering', jsonb_build_object('id', test.id('lw:a'), 'take', 'yes')) || pg_temp.mail('sup', 'a'), 'okok');
select test.ok('now an Admin waits', pg_temp.mail('adm', 'a') like 'Sup is answering%');
update app.lead set answering_at = now() - interval '11 minutes' where id = test.id('lw:a');
select test.eq('after ten minutes it is open again', pg_temp.mail('adm', 'a'), 'ok');

-- who took it and stays silent loses it
select test.ok('two hours to make contact, never in the night', (pg_temp.l('b')).claim_until between now() + interval '119 minutes' and now() + interval '15 hours');
select test.ok('the page says so', pg_temp.j('bea', 'b') ->> 'claim_until' is not null);
update app.lead set claim_until = now() - interval '1 minute' where id = test.id('lw:b');
select app.lead_follow(now());
select test.eq('not while they write', (pg_temp.l('b')).owner_id, test.id('lw:bea'));
update app.lead set answering_at = now() - interval '30 minutes' where id = test.id('lw:b');
select app.lead_follow(now());
select test.ok('then it is open again', (pg_temp.l('b')).owner_id is null and (pg_temp.l('b')).claim_until is null);
select test.eq('they are told once', (select count(*) from app.alert where code = 'lead_freed' and staff_id = test.id('lw:bea') and url = '/staff/leads/' || test.id('lw:b')), 1::bigint);
select test.eq('contact keeps a lead', pg_temp.say('cam', 'staff_do', 'lead_assign', jsonb_build_object('id', test.id('lw:b'), 'owner', test.id('lw:cam'))) || pg_temp.mail('cam', 'b'), 'okok');
select test.ok('no end any more', (pg_temp.l('b')).claim_until is null and (pg_temp.l('b')).owner_id = test.id('lw:cam'));

-- a call is an answer too: it is not logged over the head of who has the lead
select pg_temp.mk('c'), pg_temp.mk('d'), pg_temp.mk('e');
update app.lead set offered_to = test.id('lw:ana'), offered_until = now() + interval '5 minutes', wave = 1 where id = test.id('lw:c');
select test.ok('a colleague logs no call on a lead held for Ana', pg_temp.say('bea', 'staff_do', 'lead_call_log', jsonb_build_object('id', test.id('lw:c'), 'outcome', 'no_answer')) like 'This lead is held for Ana until %');
select test.ok('and does not get it that way', (pg_temp.l('c')).owner_id is null);
select test.eq('Ana does', pg_temp.say('ana', 'staff_do', 'lead_call_log', jsonb_build_object('id', test.id('lw:c'), 'outcome', 'no_answer')), 'ok');

-- who pressed Call and did not save how it went keeps the lead
select pg_temp.say('bea', 'staff_do', 'lead_assign', jsonb_build_object('id', test.id('lw:' || x), 'owner', test.id('lw:bea'))) from unnest(array['d', 'e']) x;
select test.eq('Bea calls', pg_temp.say('bea', 'staff_read', 'lead_call', jsonb_build_object('id', test.id('lw:d'))), 'ok');
update app.lead set answering_at = now() - interval '30 minutes', claim_until = now() - interval '1 minute' where id in (test.id('lw:d'), test.id('lw:e'));
select app.lead_follow(now());
select test.ok('the one she called stays hers, the other is open', (pg_temp.l('d')).owner_id = test.id('lw:bea') and (pg_temp.l('e')).owner_id is null);

-- a hold that nobody ended does not keep the alert back
select pg_temp.mk('f'), pg_temp.mk('g');
update app.lead set offered_to = test.id('lw:ana'), offered_until = now() + case when id = test.id('lw:f') then interval '5 minutes' else interval '-1 minute' end, wave = 1, created_at = now() - interval '3 hours' where id in (test.id('lw:f'), test.id('lw:g'));
select app.leads_unassigned_alert();
select test.ok('held: no alert yet. Hold over: an alert', (pg_temp.l('f')).alerted_at is null and (pg_temp.l('g')).alerted_at is not null);

update app.staff set active = false where id in (select test.id('lw:' || x) from unnest(array['ana', 'bea', 'cam', 'sup', 'adm', 'pro']) x);
update app.staff set active = true where id in (select id from was);
