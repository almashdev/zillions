-- 0243 (REQ-001): new products are told in one email, only after an Admin pressed Send, only to people who agreed.
select test.suite('product news');
select test.mk_staff('Pn Admin', 'admin'), test.mk_staff('Pn Sales', 'sales');
create function pg_temp.do_(p jsonb, p_who text default 'Pn Admin') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', 'admin_do', 'product_news', p) $$;
create function pg_temp.view_() returns jsonb language sql as $$ select app.door(test.id('staff:Pn Admin'), 'aal2', 'admin_read', 'product_news', '{}') $$;
create function pg_temp.prod(p_key text, p_img boolean default true, p_price numeric default 9) returns uuid language sql as $$
  insert into zil.products (slug, sanmar_style, name, product_type, brand, available_methods, variants, base_price, is_active)
  select 'pn-' || p_key, 'PN' || upper(p_key), 'News ' || p_key, 'hoodie', 'Gildan', array['dtf', 'embroidery'], jsonb_build_array(jsonb_build_object('color', 'Navy', 'color_hex', '#1B2A4A', 'sizes', '["M"]'::jsonb, 'images', case when p_img then '["/p/x.png"]'::jsonb else '[]'::jsonb end)), p_price, true returning id $$;
update zil.settings set value = value || '{"footer_address": "1 Test St, Toronto ON M5V 2T6", "daily_cap": 500}' where key = 'email';
insert into app.text_stop_sync (synced_at) select now() where not exists (select 1 from app.text_stop_sync);
update app.text_stop_sync set synced_at = now() where true;
delete from app.greeting_send where true; delete from app.notification_outbox where status = 'queued';
insert into zil.product_news (product_id) select id from app.product_news_ready();

select test.eq('what the catalogue already shows is not news', pg_temp.view_() -> 'ready', '[]'::jsonb);
select test.eq('three products wait for the reminder', app.product_news_remind(), 0);
create temp table pr as select pg_temp.prod('a') a, pg_temp.prod('b') b, pg_temp.prod('c') c, pg_temp.prod('nophoto', false) d, pg_temp.prod('noprice', true, 0) e;
select test.eq('only complete products are news', jsonb_array_length(pg_temp.view_() -> 'ready'), 3);
select test.eq('with the photo from our own address', pg_temp.view_() #>> '{ready,0,photo}', '/p/x.png');
select test.eq('one To do asks an Admin to look', app.product_news_remind(), 1);
select test.eq('and only one', app.product_news_remind(), 0);
select test.eq('it opens the page', (select role || ' ' || url from app.todo where source = 'product_news'), 'admin /admin/promos?view=new');

select app.customer_upsert('nina@example.test', 'Nina News', null), app.customer_upsert('noel@example.test', 'Noel No', null), app.customer_upsert('nora@example.test', 'Nora Person', null), app.customer_upsert('ned@example.test', 'Ned Later', null);
select app.consent_set('nina@example.test', null, true, 'express'), app.consent_set('nora@example.test', null, true, 'express'), app.consent_set('ned@example.test', null, true, 'express');
update zil.customers set person_only = true where email = 'nora@example.test';
create function pg_temp.ids(variadic p uuid[]) returns text language sql as $$ select array_to_string(p, ',') $$;

select test.throws('Sales sends no news', format($$ select pg_temp.do_(%L, 'Pn Sales') $$, jsonb_build_object('do', 'send', 'ids', a)), 'administrators') from pr;
select test.throws('nothing chosen', $$ select pg_temp.do_('{"do": "send", "ids": ""}') $$, 'at least one product');
select test.throws('a product that is not ready is not sent', format($$ select pg_temp.do_(%L) $$, jsonb_build_object('do', 'send', 'ids', d)), 'at least one product') from pr;
select test.throws('too many words', format($$ select pg_temp.do_(%L) $$, jsonb_build_object('do', 'send', 'ids', a, 'intro', repeat('x', 401))), 'under 400') from pr;
select test.eq('nothing leaves before the press', app.product_news_job(), 0);
select pg_temp.do_(jsonb_build_object('do', 'skip', 'ids', c)) from pr;
select test.eq('set aside: not news any more, and no email', jsonb_array_length(pg_temp.view_() -> 'ready'), 2);
select test.ok('the To do is done', not exists (select 1 from app.todo where source = 'product_news' and done_at is null));

create temp table sent as select pg_temp.do_(jsonb_build_object('do', 'send', 'ids', pg_temp.ids(a, b), 'intro', 'Warm ones')) ->> 'message' m from pr;
select test.ok('the answer says when', (select m like 'On its way to % a few a minute, between 8 in the morning and 9 in the evening.' from sent), (select m from sent));
select test.eq('who agreed is on the list, who did not or wants a person is not', (select string_agg(split_part(email, '@', 1), ',' order by email) from zil.product_news_send where email in ('nina@example.test', 'noel@example.test', 'nora@example.test', 'ned@example.test')), 'ned,nina');
select test.throws('told once', format($$ select pg_temp.do_(%L) $$, jsonb_build_object('do', 'send', 'ids', a)), 'not on the list any more') from pr;
select pg_temp.prod('f');
select test.throws('one email at a time', format($$ select pg_temp.do_(%L) $$, jsonb_build_object('do', 'send', 'ids', (select id from zil.products where slug = 'pn-f'))), 'still going out');
select app.consent_set('ned@example.test', null, false, 'express');
update zil.products set is_active = false where slug = 'pn-b';
update zil.settings set value = value || '{"daily_cap": 0}' where key = 'email';
select test.eq('no room today: it waits', app.product_news_job(), 0);
update zil.settings set value = value || '{"daily_cap": 500}' where key = 'email';
-- an offer of another test does not hold anybody back here (two days between two offers: greetings_and_chase)
create function pg_temp.rested() returns void language sql as $$
  update app.notification_outbox set created_at = now() - interval '3 days', sent_at = case when sent_at is null then null else now() - interval '3 days' end where category = 'marketing' and created_at > now() - interval '3 days';
  update zil.email_jobs set rendered_at = now() where category = 'marketing' and rendered_at is null $$;
select pg_temp.rested();
select app.product_news_job();
select test.ok('who said no meanwhile gets nothing', not exists (select 1 from zil.email_jobs where template = 'customer_new_products' and to_address in ('ned@example.test', 'noel@example.test', 'nora@example.test')));
select test.eq('as marketing, with a product taken down left out', (select category || ' ' || jsonb_array_length(vars -> 'products') || ' ' || (vars ->> 'intro') from zil.email_jobs where template = 'customer_new_products' and to_address = 'nina@example.test'), 'marketing 1 Warm ones');
select test.eq('run again, nobody gets it twice', app.product_news_job(), 0);
select test.eq('the page says what was sent', pg_temp.view_() #>> '{runs,0,waiting}', '0');
-- asked for, and then the only product of it is taken down
insert into zil.product_news_run (product_ids, staff_id) select array[id], (select staff_id from zil.product_news_run limit 1) from zil.products where slug = 'pn-b';
insert into zil.product_news_send (run_id, email) select id, 'nina@example.test' from zil.product_news_run order by created_at desc limit 1;
select pg_temp.rested();
select app.product_news_job();
select test.eq('no product is left: nobody gets an empty email', (select count(*) from zil.email_jobs where template = 'customer_new_products' and vars ->> 'products' is null) || ' ' || (select status from zil.product_news_send s join zil.product_news_run r on r.id = s.run_id order by r.created_at desc limit 1), '0 skipped');
select test.ok('it is a choice under rewards', (select topic = 'rewards' and not locked from app.notify_class('customer_new_products')));
select test.ok('no role of the site reads the lists', not has_table_privilege('service_role', 'zil.product_news_send', 'select') and not has_function_privilege('service_role', 'app.product_news_do(jsonb,uuid)', 'execute'));
