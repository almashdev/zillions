-- Documents to sign (REQ-112). The rules and the evidence are the kit's own test; here is what Zillions adds: who sees what, whom
-- each role may pick, the limits of Settings, the emails, and what happens when leads are merged or an account is removed.
select test.suite('99 documents to sign');
select test.mk_staff('sal99', 'sales') as sal, test.mk_staff('oth99', 'sales') as oth, test.mk_staff('sup99', 'support') as sup, test.mk_staff('pro99', 'production') as pro, test.mk_staff('fin99', 'finance') as fin, test.mk_staff('own99', 'support', true) as own \gset
insert into zil.customers (email, name, phone) values ('guest99@example.test', 'Gina Signer', '+15550100991') returning id as gid \gset
insert into zil.customers (email, name) values ('owes99@example.test', 'Olaf Signer') returning id as oid \gset
insert into zil.print_shops (slug, name, contact_name, email, status) values ('sign99', 'Sign Press', 'Pat Signshop', 'shop99@example.test', 'active') returning id as shid \gset
insert into app.lead (kind, name, email, owner_id, status) values ('quote', 'Bea Signlead', 'lead99@example.test', :'sal', 'contacted') returning id as bid \gset
insert into app.lead (kind, name, email, owner_id, status) values ('quote', 'Gina Signer', 'guest99@example.test', :'sal', 'contacted');
insert into zil.partners (code, name, email, commission_pct, portal_sha256) values ('sign99', 'Pia Signpartner', 'partner99@example.test', 10, repeat('9', 64)) returning id as pid \gset
create function pg_temp.door(p_staff uuid, p_call text, p_name text, p jsonb) returns jsonb language sql as $$ select app.door(p_staff, 'aal2', p_call, p_name, p) $$;
create function pg_temp.new(p_staff uuid, p_kind text, p_party text, p_email text, p_after text default null) returns uuid language plpgsql as $$
declare d uuid := (pg_temp.door(p_staff, 'staff_do', 'sign_doc_new', jsonb_build_object('title', 'Wholesale terms', 'file_key', 'sign/2026/12/' || gen_random_uuid() || '.pdf', 'file_sha256', repeat('a', 64), 'bytes', 1000, 'pages', 2,
    'signers', jsonb_build_array(jsonb_build_object('name', 'Sid Signer', 'email', p_email, 'party_kind', p_kind, 'party_id', p_party)))) ->> 'id')::uuid;
begin
  perform pg_temp.door(p_staff, 'staff_do', 'sign_doc_save', jsonb_build_object('id', d, 'after_note', p_after, 'fields', jsonb_build_array(jsonb_build_object('id', 'a', 'kind', 'signature', 'who', 'signer', 'n', 0, 'page', 1, 'x', 0.1, 'y', 0.1, 'w', 0.3, 'h', 0.05))));
  return d;
end $$;
create function pg_temp.send(p_staff uuid, p_doc uuid) returns jsonb language sql as $$
  select pg_temp.door(p_staff, 'staff_do', 'sign_doc_send', jsonb_build_object('id', p_doc, 'updated_at', pg_temp.door(p_staff, 'staff_read', 'sign_doc', jsonb_build_object('id', p_doc)) ->> 'updated_at', 'sent_key', 'sign/2026/12/' || gen_random_uuid() || '.pdf', 'sent_sha256', repeat('b', 64))) $$;
create function pg_temp.finds(p_staff uuid) returns text language sql as $$ select string_agg(x ->> 'kind', ',' order by x ->> 'kind') from jsonb_array_elements(pg_temp.door(p_staff, 'staff_read', 'sign_people', '{"q": "99@example.test"}')) x where x ->> 'name' like '%Sign%' $$;
create function pg_temp.sees(p_staff uuid, variadic p uuid[]) returns bigint language sql as $$ select count(*) from jsonb_array_elements(pg_temp.door(p_staff, 'staff_read', 'sign_docs', '{}')) x where (x ->> 'id')::uuid = any (p) $$;
create function pg_temp.page(p_token text) returns jsonb language sql as $$ select app.sign_page(p_token, false) $$;

select test.eq('every desk finds customers and shops; Sales its own leads and partners; an owner everyone; a lead who is a customer once', concat_ws('|', pg_temp.finds(:'sup'), pg_temp.finds(:'pro'), pg_temp.finds(:'fin'), pg_temp.finds(:'sal'), pg_temp.finds(:'oth'), pg_temp.finds(:'own')),
  'customer,customer,shop|customer,customer,shop|customer,customer,partner,shop|customer,customer,lead,partner,shop|customer,customer,partner,shop|customer,customer,lead,partner,shop');
select test.throws('Support cannot send to a partner by its id', format('select pg_temp.new(%L, ''partner'', %L, ''partner99@example.test'')', :'sup', :'pid'), 'Type their name');

select pg_temp.new(:'pro', 'shop', :'shid', 'shop99@example.test') as d1, pg_temp.new(:'fin', 'other', '', 'other99@example.test') as d2, pg_temp.new(:'sal', 'customer', :'oid', 'owes99@example.test', 'Open the account') as d3, pg_temp.new(:'own', 'lead', :'bid', 'lead99@example.test') as d4, pg_temp.new(:'sup', 'customer', :'gid', 'guest99@example.test') as d5 \gset
select test.eq('each desk sees its own and an owner sees all', concat_ws(',', pg_temp.sees(:'pro', :'d1', :'d2', :'d3', :'d4', :'d5'), pg_temp.sees(:'fin', :'d1', :'d2', :'d3', :'d4', :'d5'), pg_temp.sees(:'sal', :'d1', :'d2', :'d3', :'d4', :'d5'), pg_temp.sees(:'sup', :'d1', :'d2', :'d3', :'d4', :'d5'), pg_temp.sees(:'own', :'d1', :'d2', :'d3', :'d4', :'d5')), '1,1,2,1,5');
select test.throws('another desk cannot open it by its address', format('select pg_temp.door(%L, ''staff_read'', ''sign_doc'', %L)', :'fin', jsonb_build_object('id', :'d1')), 'not found');
select test.throws('nor without the second step', format('select app.door(%L, ''aal1'', ''staff_read'', ''sign_docs'', ''{}'')', :'pro'), 'second step');

select pg_temp.send(:'pro', :'d1') as sent \gset
select substr(:'sent'::jsonb -> 'mail' -> 0 -> 'vars' ->> 'path', 11) as token \gset
select test.eq('the email goes to the signer, with a link at /document', (:'sent'::jsonb -> 'mail' -> 0 ->> 'to') || ' ' || left(:'sent'::jsonb -> 'mail' -> 0 -> 'vars' ->> 'path', 10) || ' ' || length(:'token'), 'shop99@example.test /document/ 64');
select test.eq('the activity list has it, with who did it', (select count(*) from app.activity where url = '/staff/documents/' || :'d1' and summary like '%sent to be signed' and actor = :'pro'), 1::bigint);
select test.eq('the site opens the page by the link', pg_temp.page(:'token') ->> 'status', 'open');
select test.eq('a wrong link shows nothing', pg_temp.page(repeat('0', 64)), null::jsonb);
set role anon;
select test.throws('a browser reads no table of it', 'select 1 from app.sign_doc_signer', 'permission denied');
select test.throws('and calls no function of it, not even with a link', format('select app.sign_page(%L)', :'token'), 'permission denied');
reset role;
set role service_role;
select test.eq('the site opens the page with its own role', app.sign_page(:'token', false) ->> 'status', 'open');
select test.throws('and reads no table of it', 'select 1 from app.sign_doc_signature', 'permission denied');
select test.throws('nor calls the door part past the door', format('select app.sign_docs_door(''sign_doc'', %L, null, ''admin'')', jsonb_build_object('id', :'d1')), 'permission denied');
reset role;
select test.eq('proofs and agreements keep their own functions', (select count(*) from pg_proc p where p.pronamespace = 'app'::regnamespace and p.proname in ('sign_request_create', 'sign_request_facts', 'sign_complete', 'sign_request_close', 'sign_certificate') and has_function_privilege('service_role', p.oid, 'execute')), 5::bigint);

-- signed, with what we asked for afterwards as a To do of the desk
select substr(pg_temp.send(:'sal', :'d3') -> 'mail' -> 0 -> 'vars' ->> 'path', 11) as t3 \gset
select app.sign_sign(:'t3', jsonb_build_object('method', 'typed', 'signed_name', 'Sid Signer', 'consent', true, 'consent_text', 'I agree to sign electronically.', 'file_sha256', repeat('b', 64), 'values', '{}'::jsonb)) is not null;
select test.eq('it is signed, at the time of the database', (select status || ' ' || (signed_at > now() - interval '1 minute') from app.sign_doc where id = :'d3'), 'signed true');
select test.eq('the desk has its To do', (select role || '|' || url from app.todo where source like 'sign_doc:%' and title like '%Open the account' and done_at is null), 'sales|/staff/documents/' || :'d3');
select test.throws('a signed one cannot be withdrawn', format('select pg_temp.door(%L, ''staff_do'', ''sign_doc_act'', %L)', :'own', jsonb_build_object('id', :'d3', 'what', 'withdraw', 'note', 'Wrong')), 'signed');
select app.sign_doc_todo(:'d2', 'Look at this one', 'finance'); select app.sign_doc_todo(:'d2', 'Look at this one', 'finance');
select test.eq('the same To do is not made twice', (select count(*) from app.todo where title = 'Look at this one'), 1::bigint);
select app.sign_doc_todo(:'d4', 'An Admin document', 'admin');
select test.eq('the To do of an Admin''s own document stays with the Admin', (select role from app.todo where title = 'An Admin document'), 'admin');

-- the emails: written and queued in one step, no job waits with the link, and the outbox forgets it once it is sent
select test.eq('an email to sign is queued', app.sign_tell('document_to_sign', 'guest99@example.test', 'Please sign', 'https://x.example.test/document/secret', 'https://x.example.test/document/secret', 'sd99-1'), true);
select id as mail from app.notification_outbox where template = 'document_to_sign' and to_address = 'guest99@example.test' \gset
select test.eq('its job is done and holds no link', (select rendered_at is not null and vars = '{}' from zil.email_jobs where dedupe_key = 'sd99-1'), true);
select test.eq('the customer''s account shows no notice of it', (select count(*) from zil.customer_notice where dedupe_key = 'sd99-1'), 0::bigint);
select app.sign_tell('document_to_sign', 'guest99@example.test', 'Please sign', 'x', 'x', 'sd99-1');
select test.eq('the same email is queued once', (select count(*) from app.notification_outbox where template = 'document_to_sign' and to_address = 'guest99@example.test'), 1::bigint);
select app.outbox_result(:'mail', 'retry', null, null, 'busy');
select test.eq('a try that failed keeps the link', (select html like '%secret' and body_text like '%secret' from app.notification_outbox where id = :'mail'), true);
select app.outbox_result(:'mail', 'sent', 'ses', 'm1');
select test.eq('a sent one keeps no link', (select status || (concat(html, body_text) like '%secret%') from app.notification_outbox where id = :'mail'), 'sentfalse');
insert into app.email_suppression (address, reason) values ('bounce99@example.test', 'bounce');
select test.eq('an address that bounced gets nothing, and the answer says so', app.sign_tell('document_to_sign', 'bounce99@example.test', 'S', 'h', 't', 'sd99-2'), false);
select test.throws('the entry sends these five emails only', $$select app.sign_tell('customer_message', 'bounce99@example.test', 'S', 'h', 't', 'sd99-3')$$, 'Unknown email');
select app.sign_tell('staff_document_signed', (select email from app.staff where id = :'sal'), 'Signed', 'h', 't', 'sd99-4', jsonb_build_object('id', :'d3', 'number', 'DOC-3', 'title', 'Site form')) from generate_series(1, 2);
select test.eq('the person who made it, and nobody else, has one alert that opens the document', (select string_agg(title || ' ' || url || ' ' || (staff_id = :'sal'), ';') from app.alert where code = 'staff_document_signed'), 'Signed: DOC-3, Site form /staff/documents/' || :'d3' || ' true');

-- the daily limit, and people who are merged or removed
update zil.settings set value = value || '{"daily_emails": 1}' where key = 'documents';
select pg_temp.send(:'fin', :'d2') is not null;
select test.throws('the daily limit of Settings holds', format('select pg_temp.send(%L, pg_temp.new(%L, ''other'', '''', ''more99@example.test''))', :'fin', :'fin'), 'limit');
update zil.settings set value = value || '{"daily_emails": "many"}' where key = 'documents';
select test.eq('a limit that is not a number falls back', app.sign_doc_setting('daily_emails'), null::integer);
update zil.settings set value = value || '{"daily_emails": 60}' where key = 'documents';
insert into app.lead (kind, name, email, owner_id, status) values ('quote', 'Bea Signlead', 'lead99b@example.test', :'sal', 'contacted') returning id as b2 \gset
select app.lead_merge(jsonb_build_object('id', :'bid', 'into', :'b2'), :'own');
select test.eq('two leads of one person: the document follows', (select party_id::text from app.sign_doc_signer where doc_id = :'d4'), :'b2');
update zil.customers set deleted_at = now() where id in (:'gid', :'oid');
select test.eq('a removed account: the unsigned one is withdrawn, the signed one stays', (select string_agg(status, ',' order by status) from app.sign_doc where id in (:'d3', :'d5')), 'signed,withdrawn');
select test.eq('the chain of signatures is whole', app.sign_docs_chain_check(), null::bigint);
select test.eq('the activity list of every desk does not say who signed', (select count(*) filter (where summary ~ '^DOC-[0-9]+: signed$') > 0 and count(*) filter (where summary ~ 'DOC-[0-9]+: (signed|opened) by') = 0 from app.activity), true);

-- gaps closed: an email that was stopped, or failed a day ago, keeps no link either; one that just failed can still be sent again
insert into app.notification_outbox (to_address, subject, html, body_text, category, template) values ('stop-gap@example.test', 'Sign', '/sign/secret', '/sign/secret', 'transactional', 'document_to_sign'), ('fail-gap@example.test', 'Sign', '/sign/secret', '/sign/secret', 'transactional', 'document_to_sign'), ('old-gap@example.test', 'Sign', '/sign/secret', '/sign/secret', 'transactional', 'document_to_sign');
update app.notification_outbox set status = 'suppressed' where to_address = 'stop-gap@example.test';
update app.notification_outbox set status = 'failed', last_error = 'timeout' where to_address in ('fail-gap@example.test', 'old-gap@example.test');
update app.notification_outbox set created_at = now() - interval '25 hours' where to_address = 'old-gap@example.test';
select app.sign_notices_take(1) is not null;
create function pg_temp.links() returns text language sql as $$ select string_agg(split_part(to_address, '@', 1) || ' ' || (to_jsonb(o)::text like '%secret%'), ', ' order by to_address) from app.notification_outbox o where to_address like '%-gap@example.test' $$;
select test.eq('only the email that may go out again keeps its link', pg_temp.links(), 'fail-gap true, old-gap false, stop-gap false');
update app.notification_outbox set status = 'queued' where to_address = 'fail-gap@example.test'; update app.notification_outbox set status = 'sent' where to_address = 'fail-gap@example.test';
select test.eq('and loses it when it is sent', pg_temp.links(), 'fail-gap false, old-gap false, stop-gap false');

-- a deleted account: what waited for the same address under a typed name goes too, but only when the address is proved
insert into zil.customers (email, name) values ('gone1@example.test', 'Gia Gone') returning id as g_1 \gset
insert into zil.customers (email, name) values ('gone2@example.test', 'Gia Gone') returning id as g_2 \gset
update zil.customers set email_verified = now() is not null where id = :'g_1'; update zil.customers set email_verified = null is not null where id = :'g_2';
select pg_temp.new(:'fin', 'other', '', 'gone1@example.test') as w1, pg_temp.new(:'fin', 'other', '', 'gone2@example.test') as w2 \gset
update zil.customers set deleted_at = now(), email = 'gone-' || id || '@example.test' where id = :'g_1'; update zil.customers set deleted_at = now(), email = 'gone-' || id || '@example.test' where id = :'g_2';
select test.eq('the proved address: withdrawn and cleared; the one nobody proved: untouched', (select string_agg(d.status || ' ' || s.email, ', ' order by d.id = :'w2') from app.sign_doc d join app.sign_doc_signer s on s.doc_id = d.id where d.id in (:'w1', :'w2')), 'withdrawn deleted@example.test, draft gone2@example.test');
