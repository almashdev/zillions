-- 0183 an address that does not take our mail is told to the desk, and the mail watch is right at night (REQ-051)
select test.suite('99 mail comes back');
do $$
declare adm uuid := test.mk_staff('Mia Mailback', 'admin'); sal uuid := test.mk_staff('Milo Mailback', 'sales'); prod uuid := test.mk_staff('Mo Mailback', 'production');
  pid uuid := (select id from zil.products where sanmar_style = 'DT6000'); oid uuid; cid uuid; v jsonb; t record; n integer := 0; tok text; chat uuid;
begin
  oid := (app.order_create(jsonb_build_object('name', 'Bo Back', 'email', 'bo-back@example.test', 'speed_tier', 'standard', 'shipping_address', '{"line1":"5 Test Ave","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Black', 'sizes', '{"M":12}'::jsonb, 'quantity', 12, 'print_method', 'dtg', 'locations', '["front"]'::jsonb, 'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 18000)))) ->> 'id')::uuid;
  select customer_id into cid from zil.orders where id = oid;
  perform test.ok('mail that arrives says nothing', not (app.customer_page(cid) ->> 'mail_back')::boolean);
  perform app.email_suppress('bo-back@example.test', 'unsubscribe');
  v := app.outbox_due(1);
  perform test.ok('who only stopped the news still gets order emails', not v -> 'suppressed' ? 'bo-back@example.test' and v -> 'unsubscribed' ? 'bo-back@example.test');
  perform test.eq('and nobody is alerted', (select count(*) from app.alert where code = 'mail_back' and url = '/staff/orders/' || oid), 0::bigint);
  perform app.email_suppress('Bo-Back@example.test', 'bounce'); perform app.email_suppress('bo-back@example.test', 'bounce');
  perform test.eq('a bounce on an open order alerts Sales once', (select count(*) from app.alert where code = 'mail_back' and url = '/staff/orders/' || oid and staff_id = sal), 1::bigint);
  perform test.eq('not Production', (select count(*) from app.alert where code = 'mail_back' and staff_id = prod), 0::bigint);
  perform test.ok('the alert carries no address', not exists (select 1 from app.alert where code = 'mail_back' and (title || body) like '%@%'));
  perform test.ok('the customer page says it', (app.customer_page(cid) ->> 'mail_back')::boolean);
  perform test.ok('and no email goes there', app.outbox_due(1) -> 'suppressed' ? 'bo-back@example.test');
  perform app.email_suppress('nobody-back@example.test', 'bounce');
  perform test.eq('an address with nothing open is quiet', (select count(distinct url) from app.alert where code = 'mail_back'), 1::bigint);

  -- the mail watch
  update zil.site_state set problem = null, since = null where id; delete from app.notification_outbox where status in ('queued', 'failed'); delete from zil.email_jobs where error is not null;
  insert into app.notification_outbox (to_address, subject, html, body_text, category, send_after, unsubscribe_url) values ('news-back@example.test', 's', 'h', 't', 'marketing', now() - interval '3 hours', 'https://example.test/u');
  perform test.eq('news that waits for the morning is no fault at night, and is one by day', app.site_watch() ->> 'problem' is not null, (now() at time zone 'America/Toronto')::time between '08:30' and '21:00');
  update zil.site_state set problem = null, since = null where id; delete from app.notification_outbox where to_address = 'news-back@example.test';
  delete from app.alert where code = 'site_problem';
  insert into app.notification_outbox (to_address, subject, html, body_text, category, send_after) values ('order-back@example.test', 's', 'h', 't', 'transactional', now() - interval '40 minutes');
  perform app.site_watch(); perform app.site_watch();
  perform test.eq('stuck mail alerts an Admin once, not only by email', (select count(*) from app.alert where code = 'site_problem' and staff_id = adm), 1::bigint);
  perform test.eq('no other role', (select count(*) from app.alert where code = 'site_problem' and staff_id = sal), 0::bigint);
  delete from app.notification_outbox where to_address = 'order-back@example.test'; perform app.site_watch();
  -- one outage is one alert (0190): tried again and again, given up, an hour later, until an email goes out
  delete from app.alert where code = 'site_problem'; delete from app.notification_outbox where sent_at is not null;
  insert into app.notification_outbox (to_address, subject, html, body_text, category, attempts, send_after, created_at) values ('out-back@example.test', 's', 'h', 't', 'transactional', 2, now() + interval '5 minutes', now() - interval '40 minutes') returning id into oid;
  perform test.ok('two tries are no problem yet', app.site_watch() ->> 'problem' is null);
  update app.notification_outbox set attempts = 3, send_after = now() + interval '6 hours' where id = oid;
  perform test.ok('mail that keeps failing is waiting, whatever its next try', app.site_watch() ->> 'problem' like 'Emails have been waiting%');
  update app.notification_outbox set status = 'failed', attempts = 6, created_at = now() - interval '13 hours' where id = oid;
  perform test.ok('time alone does not end it', app.site_watch() ->> 'problem' is not null);
  update zil.site_state set since = now() - interval '2 hours' where id;
  insert into app.notification_outbox (to_address, subject, html, body_text, category, status, sent_at) values ('sent-back@example.test', 's', 'h', 't', 'transactional', 'sent', now());
  perform test.ok('an email that went out ends it', app.site_watch() ->> 'problem' is null);
  perform test.eq('and the Admin heard of it once', (select count(*) from app.alert where code = 'site_problem' and staff_id = adm), 1::bigint);
  delete from app.notification_outbox where to_address in ('out-back@example.test', 'sent-back@example.test');

  -- posts open with the words people search for
  for i in 0..60 loop
    v := app.social_compose(i, 'instagram', '2026-12-01');
    if v ->> 'caption' !~ '^Custom (hats|t-shirts|hoodies|crewneck sweatshirts|long sleeve shirts|tote bags|merch)' or v ->> 'caption' ~* '\mwe print\M' then n := n + 1; end if;
  end loop;
  perform test.eq('every post opens with a search phrase and claims no press of our own', n, 0);

  -- an answer in the chat to somebody who left
  tok := app.chat_open('{"page": "/", "greeting": "Hi"}') ->> 'token'; perform app.chat_visitor_message(tok, 'Do you print on caps?');
  update app.chat_conversation set visitor_seen_at = now() where token = tok returning id into chat;
  perform app.chat_staff_do(sal, 'reply', jsonb_build_object('id', chat, 'body', 'Yes.'));
  perform test.eq('nothing extra while they are here', (select count(*) from app.chat_message where conversation_id = chat and meta ->> 'away' = 'true'), 0::bigint);
  update app.chat_conversation set visitor_seen_at = now() - interval '5 minutes' where id = chat;
  perform app.chat_staff_do(sal, 'reply', jsonb_build_object('id', chat, 'body', 'From 12 pieces.')); perform app.chat_staff_do(sal, 'reply', jsonb_build_object('id', chat, 'body', 'In ten days.'));
  perform test.eq('without an address staff read that the answer waits, once', (select string_agg(body, '|') from app.chat_message where conversation_id = chat and meta ->> 'away' = 'true'), 'They have left the site and gave no email. They read this when they open the chat again.');
  perform test.ok('the visitor never reads that note', app.chat_poll(tok, 0) ->> 'messages' not like '%left the site%');
  perform app.chat_visitor_message(tok, 'And hoodies?'); perform app.chat_contact(tok, '{"email": "Gone-chat@example.test"}');
  update app.chat_conversation set visitor_seen_at = now() - interval '5 minutes' where id = chat;
  perform app.chat_staff_do(sal, 'reply', jsonb_build_object('id', chat, 'body', 'Hoodies too.'));
  perform test.eq('with an address staff read that it goes by email', (select body from app.chat_message where conversation_id = chat and meta ->> 'away' = 'true' order by id desc limit 1), 'They have left the site. Your answers go to their email.');
  perform app.email_suppress('gone-chat@example.test', 'bounce'); perform app.chat_visitor_message(tok, 'Hello?'); perform app.chat_contact(tok, '{"phone": "+15550100123"}');
  update app.chat_conversation set visitor_seen_at = now() - interval '5 minutes' where id = chat;
  perform app.chat_staff_do(sal, 'reply', jsonb_build_object('id', chat, 'body', 'Yes, here.'));
  perform test.eq('an address that bounced: call or text', (select body from app.chat_message where conversation_id = chat and meta ->> 'away' = 'true' order by id desc limit 1), 'They have left the site and their email does not take our mail. Call or text them.');

  -- a request with an owner, a prize game, and an order placed after the address bounced
  insert into app.lead (kind, name, email, status, owner_id) values ('quote', 'Lee Lead', 'lead-back@example.test', 'new', sal), ('game', 'Gil Game', 'game-back@example.test', 'new', null);
  perform app.email_suppress('game-back@example.test', 'bounce');
  perform test.eq('a prize game is no open request', (select count(*) from app.alert a join app.lead l on a.url = '/staff/leads/' || l.id where a.code = 'mail_back' and l.email = 'game-back@example.test'), 0::bigint);
  perform app.email_suppress('lead-back@example.test', 'complaint');
  perform test.eq('a request with an owner: that seller and nobody else in Sales', (select string_agg(s.id::text, ',') from app.alert a join app.staff s on s.id = a.staff_id join app.lead l on a.url = '/staff/leads/' || l.id where a.code = 'mail_back' and s.role = 'sales' and l.email = 'lead-back@example.test'), sal::text);
  insert into app.lead (kind, name, email, status) values ('contact', 'Gone Again', 'gone-chat@example.test', 'new');
  insert into app.notification_outbox (to_address, subject, html, body_text, category) values ('gone-chat@example.test', 's', 'h', 't', 'transactional') returning id into cid;
  perform app.outbox_result(cid, 'suppressed', null, null, 'address is suppressed', null); perform app.outbox_result(cid, 'suppressed', null, null, 'address is suppressed', null);
  perform test.eq('the address bounced before the request came: told at the first email held back, once', (select count(*) from app.alert a join app.lead l on a.url = '/staff/leads/' || l.id where a.code = 'mail_back' and a.staff_id = adm and l.email = 'gone-chat@example.test'), 1::bigint);
end $$;
