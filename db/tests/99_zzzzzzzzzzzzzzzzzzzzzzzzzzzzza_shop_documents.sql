-- Documents of a print shop (0246): who sends, who sees, who decides, and the end day.
select test.suite('99 shop documents');
select test.mk_staff('adm235', 'admin') as adm, test.mk_staff('pro235', 'production') as pro, test.mk_staff('fin235', 'finance') as fin, test.mk_staff('sal235', 'sales') as sal, test.mk_staff('sup235', 'support') as sup \gset
create function pg_temp.door(p_staff uuid, p_call text, p_name text, p jsonb default '{}') returns jsonb language sql as $$ select app.door(p_staff, 'aal2', p_call, p_name, p) $$;
create function pg_temp.act(p_staff uuid, p jsonb) returns text language sql as $$ select pg_temp.door(p_staff, 'staff_do', 'print_shop_document_act', p) ->> 'message' $$;
insert into zil.customers (email, name) values ('own235@example.test', 'Olive Owner') returning id as owner \gset
insert into zil.customers (email, name) values ('hand235@example.test', 'Hank Hand') returning id as hand \gset
insert into zil.customers (email, name) values ('other235@example.test', 'Otto Other') returning id as other \gset
insert into zil.print_shops (slug, name, contact_name, email, status) values ('docs235', 'Docs Press', 'Olive Owner', 'own235@example.test', 'approved') returning id as shop \gset
insert into zil.print_shops (slug, name, email, status) values ('else235', 'Else Press', 'other235@example.test', 'active') returning id as els \gset
insert into zil.print_shop_members (shop_id, email, role) values (:'shop', 'own235@example.test', 'owner'), (:'shop', 'hand235@example.test', 'staff'), (:'els', 'other235@example.test', 'owner') on conflict do nothing;
create function pg_temp.file(p_kind text, p_end date, p_more jsonb default '{}') returns jsonb language sql as $$
  select jsonb_build_object('kind', p_kind, 'expires_on', coalesce(p_end::text, ''), 'key', 'shop-documents/2027/01/' || gen_random_uuid() || '.pdf', 'content_type', 'application/pdf', 'bytes', 1200, 'sha256', repeat('b', 64), 'filename', 'insurance.pdf') || p_more $$;
create function pg_temp.mails(p_template text) returns bigint language sql as $$ select count(*) from zil.email_jobs where template = p_template and to_address = 'own235@example.test' $$;
create function pg_temp.todos(p_source text) returns bigint language sql as $$ select count(*) from app.todo where source like p_source || ':%' and done_at is null and object_id in (select id::text from zil.print_shops where slug in ('docs235', 'else235')) $$;

select test.eq('staff ask for one', pg_temp.act(:'pro', jsonb_build_object('do', 'ask', 'shop_id', :'shop', 'kind', 'insurance', 'note', 'Two million, please.')), 'Docs Press is asked by email for: Proof of insurance.');
select test.throws('once', format('select pg_temp.act(%L, %L)', :'adm', jsonb_build_object('do', 'ask', 'shop_id', :'shop', 'kind', 'insurance')), 'still open');
select test.throws('Sales neither asks nor sees', format('select pg_temp.act(%L, %L)', :'sal', jsonb_build_object('do', 'ask', 'shop_id', :'shop', 'kind', 'tax_form')), 'Admin, Production and Finance');
select test.eq('the page of the shop gives Sales no documents', pg_temp.door(:'sal', 'staff_read', 'print_shop', jsonb_build_object('id', :'shop')) -> 'documents', 'null'::jsonb);
select test.eq('and its owner reads what to send', app.shop_home(:'owner') -> 'documents_due', '["Proof of insurance"]'::jsonb);
select test.throws('someone who works at the shop does not send it', format('select app.shop_document_add(%L, %L)', :'hand', pg_temp.file('insurance', app.today() + 100)), 'Only the owner');
select test.throws('insurance needs its end day', format('select app.shop_document_add(%L, %L)', :'owner', pg_temp.file('insurance', null)), 'the day your insurance ends');
select test.throws('one that ended does not count', format('select app.shop_document_add(%L, %L)', :'owner', pg_temp.file('insurance', app.today() - 1)), 'ended already');
select test.throws('a kind nobody knows', format('select app.shop_document_add(%L, %L)', :'owner', pg_temp.file('passport', null)), 'Choose what');
select test.throws('a file under another name is refused', format('select app.shop_document_add(%L, %L)', :'owner', pg_temp.file('insurance', app.today() + 100, '{"key":"designs/2027/01/x.exe"}')), 'storage_key');
select app.shop_document_add(:'owner', pg_temp.file('insurance', app.today() + 100)) as d1 \gset
select test.eq('it answers the ask, and Production has one To do', concat_ws(' ', (select count(*) from zil.shop_documents where shop_id = :'shop'), (select status from zil.shop_documents where id = :'d1'), pg_temp.todos('shop_document')), '1 review 1');
select test.ok('the To do opens the exact row', (select url from app.todo where source = 'shop_document:' || :'d1') = '/staff/print-shops/' || :'shop' || '?on=' || :'d1' || '#documents');
select test.ok('the shop opens its own file', app.shop_document_file(:'hand', :'d1') ->> 'storage_key' like 'shop-documents/%');
select test.eq('another shop does not', app.shop_document_file(:'other', :'d1'), null::jsonb);
select test.throws('Support does not', format('select pg_temp.door(%L, ''staff_read'', ''print_shop_document'', %L)', :'sup', jsonb_build_object('id', :'d1')), 'Admin, Production and Finance');
select test.eq('Finance does', pg_temp.door(:'fin', 'staff_read', 'print_shop_document', jsonb_build_object('id', :'d1')) ->> 'filename', 'insurance.pdf');
select test.ok('and it is on the record', exists (select 1 from app.audit_log where action = 'shop_document.open' and subject = :'d1' and actor = :'fin'));
select test.throws('sent back with a reason', format('select pg_temp.act(%L, %L)', :'pro', jsonb_build_object('do', 'return', 'id', :'d1', 'reason', ' ')), 'Say what is wrong');
select test.eq('sent back', pg_temp.act(:'pro', jsonb_build_object('do', 'return', 'id', :'d1', 'reason', 'The name on it is another company.')), 'Sent back. The shop reads your reason.');
select test.eq('the shop reads the reason', (select vars ->> 'reason' from zil.email_jobs where template = 'shop_document_returned' and to_address = 'own235@example.test'), 'The name on it is another company.');
select test.throws('decided once', format('select pg_temp.act(%L, %L)', :'adm', jsonb_build_object('do', 'approve', 'id', :'d1')), 'decided before');
select app.shop_document_add(:'owner', pg_temp.file('insurance', app.today() + 20)) as d2 \gset
select pg_temp.act(:'adm', jsonb_build_object('do', 'approve', 'id', :'d2')) is not null;
select test.eq('approved: the shop is told, the To do closes', pg_temp.mails('shop_document_approved') || ' ' || pg_temp.todos('shop_document'), '1 0');

-- the end day
select app.shop_documents_tick(); select app.shop_documents_tick();
select test.eq('30 days ahead, once', pg_temp.mails('shop_document_ending'), 1::bigint);
select app.shop_documents_tick(app.today() + 13); select app.shop_documents_tick(app.today() + 14);
select test.eq('7 days ahead, once', pg_temp.mails('shop_document_ending'), 2::bigint);
select app.shop_documents_tick(app.today() + 20); select app.shop_documents_tick(app.today() + 21); select app.shop_documents_tick(app.today() + 22);
select test.eq('on the day, once; the day after Production has it', pg_temp.mails('shop_document_ending') || ' ' || pg_temp.todos('shop_document_end'), '3 1');
select test.eq('its jobs go on', (select status from zil.print_shops where id = :'shop'), 'approved');
select app.shop_document_add(:'owner', pg_temp.file('insurance', app.today() + 400)) as d3 \gset
select test.eq('while the new one waits, the old one counts', (select status from zil.shop_documents where id = :'d2'), 'approved');
select pg_temp.act(:'fin', jsonb_build_object('do', 'approve', 'id', :'d3')) is not null;
select test.eq('then it takes its place and the To do closes', concat_ws(' ', (select status from zil.shop_documents where id = :'d2'), pg_temp.todos('shop_document_end'), (select count(*) from zil.shop_documents where shop_id = :'shop' and status = 'approved')), 'replaced 0 1');
select test.eq('staff see the old ones, the shop sees what counts', jsonb_array_length(pg_temp.door(:'pro', 'staff_read', 'print_shop', jsonb_build_object('id', :'shop')) -> 'documents') || ' ' || jsonb_array_length(app.shop_documents_mine(:'owner') -> 'items'), '3 1');
select test.eq('another kind by its own name', pg_temp.act(:'pro', jsonb_build_object('do', 'ask', 'shop_id', :'shop', 'kind', 'other', 'title', 'Safety  plan')), 'Docs Press is asked by email for: Safety plan.');
select test.eq('a request is taken back', pg_temp.act(:'pro', jsonb_build_object('do', 'take_back', 'id', (select id from zil.shop_documents where shop_id = :'shop' and title = 'Safety plan'))), 'They are not asked for it any more.');
