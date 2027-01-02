-- 0257: print shops are greeted without a gift, offers leave two days between them, and a document to sign is chased.
select test.suite('greetings and chase');
update zil.settings set value = value || '{"footer_address": "1 Example Street, Toronto, Ontario M1M 1M1"}'::jsonb where key = 'email';
insert into zil.print_shops (slug, name, contact_name, email, status, is_test) values
  ('greet-a', 'Greet Press', 'Gia Greet', 'greet-a@example.test', 'active', false), ('greet-b', 'Left Press', 'Lee Left', 'greet-b@example.test', 'ended', false),
  ('greet-c', 'Test Press', 'Tess Test', 'greet-c@example.test', 'active', true), ('greet-d', 'New Press', null, 'greet-d@example.test', 'applied', false);
select test.eq('only the print shops that work with us', (select string_agg(p.email || ' ' || p.name, ', ' order by p.email) from app.greeting_partners() p where p.email like 'greet-%'), 'greet-a@example.test Gia Greet');
insert into zil.email_jobs (template, to_address, category) values ('customer_new_products', 'rest-a@example.test', 'marketing');
select test.eq('an offer that waits to be written counts', app.marketing_rested('Rest-A@example.test'), false);
update zil.email_jobs set rendered_at = now() - interval '3 days' where to_address = 'rest-a@example.test';
select test.eq('and no more once it went out long ago', app.marketing_rested('rest-a@example.test'), true);
-- new products wait for somebody who had an offer yesterday
insert into app.contact_consent (email, brand_id, channel, status, basis, at) select e, 'zillions', 'email', 'granted', 'express', now() - interval '5 days' from unnest(array['rest-b@example.test', 'rest-c@example.test']) e;
insert into app.notification_outbox (to_address, subject, html, body_text, category, template, unsubscribe_url, created_at, status, sent_at)
  values ('rest-b@example.test', 'x', 'x', 'x', 'marketing', 'holiday_greeting', 'https://example.test/u', now() - interval '1 day', 'sent', now() - interval '1 day');
do $$ declare v_run uuid; v_p uuid := (select id from zil.products where is_active limit 1); begin
  insert into zil.product_news_run (product_ids, staff_id) values (array[v_p], (select id from app.staff limit 1)) returning id into v_run;
  insert into zil.product_news_send (run_id, email, first_name) values (v_run, 'rest-b@example.test', 'Bea'), (v_run, 'rest-c@example.test', 'Cy');
end $$;
select app.product_news_job();
select test.eq('who had an offer yesterday waits, the other gets it', (select string_agg(email || ' ' || status, ', ' order by email) from zil.product_news_send where email like 'rest-%'), 'rest-b@example.test waiting, rest-c@example.test queued');
update app.notification_outbox set sent_at = now() - interval '3 days', created_at = now() - interval '3 days' where to_address = 'rest-b@example.test';
select app.product_news_job();
select test.eq('two days later it goes', (select status from zil.product_news_send where email = 'rest-b@example.test'), 'queued');
-- a document nobody signs: the To do of the desk opens once and closes by itself
create temp table gd as select gen_random_uuid() id;
insert into app.sign_doc (id, title, status, desk, file_key, file_sha256, bytes, pages, sent_key, sent_sha256, sent_at)
  select id, 'Terms', 'sent', 'sales', 'sign/2027/01/' || gen_random_uuid() || '.pdf', repeat('a', 64), 9, 1, 'sign/2027/01/' || gen_random_uuid() || '.pdf', repeat('b', 64), now() - interval '14 days' from gd;
insert into app.sign_doc_signer (doc_id, place, name, email, told_at, told_count, link_until) select id, 0, 'Wanda Waits', 'wanda@example.test', now() - interval '4 days', 4, now() + interval '9 days' from gd;
select app.sign_docs_chase(); select app.sign_docs_chase();
select test.eq('one To do to call, for the desk, that opens the document', (select count(*) || ' ' || min(role) || ' ' || bool_and(url = '/staff/documents/' || gd.id) from app.todo, gd where source = 'sign_doc:' || gd.id and title like 'Call Wanda Waits: DOC-% is not signed yet'), '1 sales true');
update app.sign_doc set status = 'withdrawn', withdrawn_at = now() where id = (select id from gd);
select test.ok('withdrawn: it closes', (select done_at is not null from app.todo, gd where source = 'sign_doc:' || gd.id));
-- a print shop that switched these emails off
insert into zil.notify_pref (who, topic, channel, enabled) values (app.nwho('customer', 'greet-a@example.test'), 'rewards', 'email', false);
select test.eq('a print shop that switched these emails off gets none', app.greeting_partner_may('greet-a@example.test'), false);
