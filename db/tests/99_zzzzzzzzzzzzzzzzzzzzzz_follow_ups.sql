-- REQ-150 (0203): the emails that follow up. Each is raised once by its moment, never twice, never for the wrong person or state, and
-- a commercial one only with consent, our full address and the switch.
select test.suite('99 follow ups');
create function pg_temp.mails(p_to text, p_template text) returns bigint language sql as $$ select count(*) from zil.email_jobs where to_address = p_to and template = p_template $$;
create function pg_temp.mail(p_id text, p_from text, p_subject text, p_more jsonb default '{}') returns text language sql as $$
  select app.inbound_mail_take(jsonb_build_object('message_id', p_id, 'from', p_from, 'name', 'Fay Mail', 'to', 'hello@site.example', 'subject', p_subject, 'body', 'Do you print on caps?', 'words', 'Do you print on caps?', 'received_at', now(), 'proven', true) || p_more) $$;
create function pg_temp.refused(p_staff uuid, p_name text, p jsonb) returns text language plpgsql as $$ begin return app.door(p_staff, 'aal2', 'staff_do', p_name, p) ->> 'ok'; exception when others then return sqlerrm; end $$;
create function pg_temp.customer(p_email text) returns uuid language sql as $$ insert into zil.customers (email, name) values (p_email, 'Fay Buyer') returning id $$;
create function pg_temp.ord(p_email text, p_status text, p_age interval, p_paid bigint default 0) returns uuid language plpgsql as $$
declare v uuid := gen_random_uuid(); c uuid := (select id from zil.customers where email = p_email);
begin
  if c is null then c := pg_temp.customer(p_email); end if;
  insert into zil.orders (id, number, token, tenant_id, customer_id, customer_name, shipping_address, province, subtotal_cents, shipping_cents, tax_cents, total_cents, status, paid_cents, created_at, paid_at)
  values (v, 'Z-FU' || left(v::text, 8), replace(v::text, '-', '') || 'followups', (select id from zil.tenants where is_zillions), c, 'Fay Buyer', '{"city": "Toronto", "province": "ON"}', 'ON', 10000, 0, 1300, 11300, p_status, p_paid, now() - p_age, case when p_paid > 0 then now() - p_age end);
  insert into zil.order_items (order_id, product_id, product_name, color, quantity, print_method, locations, garment_unit_cents, decoration_unit_cents, unit_cents, line_total_cents)
  values (v, (select id from zil.products where is_active order by id limit 1), 'Test shirt', 'Black', 10, 'screen_print', '{front}', 500, 500, 1000, 10000);
  return v;
end $$;

do $$
declare
  sal uuid := test.mk_staff('Fola', 'sales'); sup uuid := test.mk_staff('Fern', 'support'); fin uuid := test.mk_staff('Fitz', 'finance'); pro uuid := test.mk_staff('Flo', 'production');
  r jsonb; l uuid; o uuid; o2 uuid; tok text; n bigint; b uuid := gen_random_uuid(); b2 uuid := gen_random_uuid(); d text; v_address text := app.setting('email') ->> 'footer_address'; s uuid; v_mon timestamptz; v_day boolean := extract(hour from now() at time zone 'America/Toronto') between 8 and 20;
begin
  update app.greeting_settings set enabled = true where id;
  delete from app.text_stop_sync; insert into app.text_stop_sync (synced_at) values (now());

  -- ---- 1. it arrived ----
  perform pg_temp.mail('<fu-1@x>', 'fay.mail@example.test', 'Caps');
  perform test.eq('a new email is acknowledged', pg_temp.mails('fay.mail@example.test', 'customer_message_received'), 1::bigint);
  perform pg_temp.mail('<fu-2@x>', 'fay.mail@example.test', 'Caps again');
  perform test.eq('once a day', pg_temp.mails('fay.mail@example.test', 'customer_message_received'), 1::bigint);
  perform pg_temp.mail('<fu-3@x>', 'fay.reply@example.test', 'Re: your order');
  perform pg_temp.mail('<fu-4@x>', 'fay.forged@example.test', 'Caps', '{"proven": false}');
  perform pg_temp.mail('<fu-5@x>', 'fay.robot@example.test', 'Out of office', '{"why": "automatic"}');
  perform test.eq('not a reply, not an address nobody proved, not a machine', (select count(*) from zil.email_jobs where to_address in ('fay.reply@example.test', 'fay.forged@example.test', 'fay.robot@example.test')), 0::bigint);
  insert into app.chat_conversation (name) values ('Chat Fay') returning token into tok;
  perform app.chat_contact(tok, '{"email": "fay.chat@example.test"}'); perform app.chat_contact(tok, '{"email": "fay.chat@example.test"}');
  perform test.eq('an address left in the chat is acknowledged once', pg_temp.mails('fay.chat@example.test', 'customer_message_received'), 1::bigint);
  perform app.chat_contact(tok, '{"email": "fay.chat2@example.test"}'); perform app.chat_contact(tok, '{"email": "fay.chat3@example.test"}');
  perform test.eq('one chat cannot write to a list of addresses', pg_temp.mails('fay.chat2@example.test', 'customer_message_received') + pg_temp.mails('fay.chat3@example.test', 'customer_message_received'), 1::bigint);
  insert into app.email_suppression (address, reason) values ('fay.gone@example.test', 'bounce');
  perform test.eq('not to an address that bounces', app.message_received_mail('fay.gone@example.test', 'email'), false);

  -- ---- 2. a form left unfinished ----
  perform app.lead_typed(jsonb_build_object('browser', b, 'form', 'quote', 'name', 'Fay Half', 'email', 'fay.half@example.test', 'about', '/quote', 'finish', true));
  perform app.lead_typed(jsonb_build_object('browser', b2, 'form', 'quote', 'name', 'Fay Quiet', 'email', 'fay.quiet@example.test', 'about', '/quote', 'finish', true));
  perform app.consent_set('fay.half@example.test', null, true, 'express');
  update app.lead_capture set typed_at = now() - interval '30 minutes' where browser in (b, b2);
  perform app.lead_follow_job();
  perform test.eq('not before its hour', pg_temp.mails('fay.half@example.test', 'customer_finish_request'), 0::bigint);
  update app.lead_capture set typed_at = now() - interval '70 minutes' where browser in (b, b2);
  perform app.lead_follow_job();
  perform test.eq('not while our mailing address has no postal code', pg_temp.mails('fay.half@example.test', 'customer_finish_request'), 0::bigint);
  update zil.settings set value = value || '{"footer_address": "Zillions, 1 Example Street, Toronto, Ontario M5V 2T6, Canada"}' where key = 'email';
  update app.greeting_settings set enabled = false where id;
  perform app.lead_follow_job();
  perform test.eq('not with the switch off', pg_temp.mails('fay.half@example.test', 'customer_finish_request'), 0::bigint);
  update app.greeting_settings set enabled = true where id;
  perform app.lead_follow_job(); perform app.lead_follow_job();
  perform test.eq('one email with the link, as marketing', (select string_agg(category || ' ' || (vars ->> 'about') || ' ' || (vars ->> 'form_name'), ',') from zil.email_jobs where to_address = 'fay.half@example.test' and template = 'customer_finish_request'), 'marketing /quote quote request');
  perform test.eq('never to a person who agreed to nothing', pg_temp.mails('fay.quiet@example.test', 'customer_finish_request'), 0::bigint);

  -- ---- 3. staff answer a request ----
  l := (app.lead_create('{"kind": "contact", "name": "Fay Ask", "email": "fay.ask@example.test", "message": "Can you print my jackets?"}') ->> 'id')::uuid;
  perform test.ok('words are needed', pg_temp.refused(sal, 'lead_answer', jsonb_build_object('id', l, 'do', 'needs_info', 'words', 'No')) like 'Say what you need%');
  perform test.ok('not by Finance', pg_temp.refused(fin, 'lead_answer', jsonb_build_object('id', l, 'do', 'decline', 'words', 'We do not print on leather.')) like 'Requests are answered%');
  perform test.ok('nobody else''s phone number', pg_temp.refused(sal, 'lead_answer', jsonb_build_object('id', l, 'do', 'decline', 'words', 'Call this shop: 416-555-0188 they do it.')) like 'Take out 416-555-0188%');
  update zil.settings set value = value || '{"our_number": "416 555 0177"}' where key = 'texts';
  perform test.eq('our own number and theirs may stand in it', app.contact_out_error('Call 416-555-0177 or I call you at (416) 555-0166. Order Z-10001, tracking 1Z999AA10123456784.', null, '+14165550166'), null::text);
  update zil.settings set value = value || '{"our_number": ""}' where key = 'texts';
  perform test.eq('ask for details', pg_temp.refused(sal, 'lead_answer', jsonb_build_object('id', l, 'do', 'needs_info', 'words', 'How many jackets is it?', 'reply_by', (now() at time zone 'America/Toronto')::date + 7)), 'true');
  perform test.eq('the person gets the question once, the lead is contacted', pg_temp.mails('fay.ask@example.test', 'customer_request_needs_info') || (select ' ' || status || ' ' || (next_on is not null) || ' ' || (owner_id = sal) from app.lead where id = l), '1 contacted true true');
  perform pg_temp.refused(sal, 'lead_answer', jsonb_build_object('id', l, 'do', 'needs_info', 'words', 'How many jackets is it?'));
  perform test.eq('a second tap sends nothing', pg_temp.mails('fay.ask@example.test', 'customer_request_needs_info'), 1::bigint);
  perform test.eq('decline', pg_temp.refused(sal, 'lead_answer', jsonb_build_object('id', l, 'do', 'decline', 'words', 'We do not print on leather jackets.')), 'true');
  perform test.eq('the reason goes out and the lead is lost', pg_temp.mails('fay.ask@example.test', 'customer_request_declined') || ' ' || (select status from app.lead where id = l), '1 lost');
  perform test.ok('a closed lead is not answered', pg_temp.refused(sal, 'lead_answer', jsonb_build_object('id', l, 'do', 'decline', 'words', 'We do not print on leather jackets.')) like 'This lead is closed%');
  perform test.ok('nor a form nobody sent', pg_temp.refused(sal, 'lead_answer', jsonb_build_object('id', (select id from app.lead where email = 'fay.quiet@example.test'), 'do', 'decline', 'words', 'We do not print on leather jackets.')) like 'They did not send%');

  -- ---- 4. money still owed ----
  o := pg_temp.ord('fay.owes@example.test', 'new', '5 days 1 hour'); insert into zil.order_events (order_id, kind) values (o, 'etransfer_told');
  perform app.orders_owed_chase(); perform app.orders_owed_chase();
  perform test.eq('day 5: one reminder with the amount', (select string_agg(vars ->> 'amount', ',') from zil.email_jobs where to_address = 'fay.owes@example.test' and template = 'customer_payment_due'), '$113.00');
  update zil.orders set created_at = now() - interval '10 days 1 hour' where id = o;
  perform app.orders_owed_chase();
  perform test.eq('it starts over only for a new amount, so this counts as the next day set', pg_temp.mails('fay.owes@example.test', 'customer_payment_due'), 2::bigint);
  insert into zil.order_events (order_id, kind) values (o, 'etransfer_sent');
  update zil.orders set created_at = now() - interval '20 days 1 hour', owed_base = now() - interval '20 days 1 hour', owed_reminds = 2 where id = o;
  perform app.orders_owed_chase();
  perform test.eq('not while they say it was sent', pg_temp.mails('fay.owes@example.test', 'customer_payment_due'), 2::bigint);
  o2 := pg_temp.ord('fay.old@example.test', 'new', '16 days'); insert into zil.order_events (order_id, kind) values (o2, 'etransfer_told');
  perform pg_temp.ord('fay.paid@example.test', 'paid', '5 days 1 hour', 11300); perform pg_temp.ord('fay.cart@example.test', 'new', '5 days 1 hour');
  perform app.orders_owed_chase();
  perform test.eq('nothing for a day that passed, a paid order or a checkout nobody meant to pay later', (select count(*) from zil.email_jobs where template = 'customer_payment_due' and to_address in ('fay.old@example.test', 'fay.paid@example.test', 'fay.cart@example.test')), 0::bigint);
  perform app.orders_owed_digest(); perform app.orders_owed_digest();
  perform test.eq('Finance reads it once a day', (select count(*) from zil.email_jobs where template = 'staff_owed_digest'), 1::bigint);
  perform test.eq('with who says it was sent', (select x ->> 'said' from zil.email_jobs j, jsonb_array_elements(j.vars -> 'orders') x where j.template = 'staff_owed_digest' and x ->> 'number' = (select number from zil.orders where id = o)), 'true');
  perform test.eq('the alert is for Finance, not for Sales', (select count(*) filter (where staff_id = fin) || ' ' || count(*) filter (where staff_id = sal) from app.alert where code = 'orders_owed'), '1 0');

  -- ---- 5. order again ----
  o := pg_temp.ord('fay.again@example.test', 'delivered', '75 days', 11300); insert into zil.order_events (order_id, kind, to_status, at) values (o, 'status', 'delivered', now() - interval '61 days');
  perform app.order_again_ask();
  perform test.eq('not without consent', pg_temp.mails('fay.again@example.test', 'customer_order_again'), 0::bigint);
  perform app.consent_set('fay.again@example.test', null, true, 'express');
  o2 := pg_temp.ord('fay.again@example.test', 'new', '2 days');
  perform app.order_again_ask();
  perform test.eq('not with a newer order', pg_temp.mails('fay.again@example.test', 'customer_order_again'), 0::bigint);
  update zil.orders set status = 'cancelled' where id = o2;
  perform app.order_again_ask(); perform app.order_again_ask();
  perform test.eq('once, as marketing', (select string_agg(category, ',') from zil.email_jobs where to_address = 'fay.again@example.test' and template = 'customer_order_again'), 'marketing');
  o := pg_temp.ord('fay.long@example.test', 'delivered', '200 days', 11300); insert into zil.order_events (order_id, kind, to_status, at) values (o, 'status', 'delivered', now() - interval '180 days');
  perform app.consent_set('fay.long@example.test', null, true, 'express'); perform app.order_again_ask();
  perform test.eq('not months late', pg_temp.mails('fay.long@example.test', 'customer_order_again'), 0::bigint);

  -- ---- 6. alerts that do not let go ----
  insert into app.lead (kind, name, email, created_at, source) values ('contact', 'Fay Waits', 'fay.waits@example.test', now() - interval '2 hours', 'website') returning id into l;
  perform app.leads_unassigned_alert();
  select count(*) into n from app.alert where code = 'lead_unassigned' and url = '/staff/leads/' || l and staff_id = sal;
  perform app.leads_unassigned_alert();
  perform test.eq('one alert, and no second one at once', (select count(*) from app.alert where code = 'lead_unassigned' and url = '/staff/leads/' || l and staff_id = sal) || ' ' || n, '1 1');
  for i in 1..8 loop update app.lead set alerted_at = now() - interval '61 minutes' where id = l; perform app.leads_unassigned_alert(); end loop;
  perform test.eq('again by day, five times, then it stops', (select count(*) from app.alert where code = 'lead_unassigned' and url = '/staff/leads/' || l and staff_id = sal), case when v_day then 6 else 1 end::bigint);
  perform test.eq('the repeat is not for Production', (select count(*) from app.alert where code = 'lead_unassigned' and url = '/staff/leads/' || l and staff_id = pro), 1::bigint);
  update app.lead set owner_id = sal, assigned_at = now() - interval '25 hours' where id = l;
  perform app.lead_follow_job(); perform app.lead_follow_job();
  perform test.eq('taken and left alone: one To do for its owner', (select count(*) from app.todo where source = 'lead:' || l and assignee_staff_id = sal and done_at is null), 1::bigint);
  perform app.door(sal, 'aal2', 'staff_do', 'lead_status', jsonb_build_object('id', l, 'status', 'contacted'));
  perform app.lead_follow_job();
  perform test.eq('contact ends it', (select count(*) from app.todo where source = 'lead:' || l and done_at is null), 0::bigint);
  insert into app.lead (kind, name, email, phone, visitor, created_at, source, owner_id, assigned_at, value_cents) values ('quote', 'Fay Hot', 'fay.hot@example.test', '+14165550199', 'v-fay-hot', now() - interval '3 hours', 'website', sal, now(), 200000) returning id into l;
  perform app.leads_hot_alert();
  perform test.eq('no alert while the lead is away', (select count(*) from app.alert where code = 'lead_hot' and url = '/staff/leads/' || l), 0::bigint);
  insert into app.visitor_signal (visitor, kind, path) values ('v-fay-hot', 'page', '/quote');
  perform app.leads_hot_alert(); perform app.leads_hot_alert();
  perform test.eq('a hot lead on the site alerts its owner once', (select string_agg(staff_id::text, ',') from app.alert where code = 'lead_hot' and url = '/staff/leads/' || l), sal::text);

  -- ---- 7. the week of a print shop ----
  v_mon := (date_trunc('week', now() at time zone 'America/Toronto') + interval '9 hours 20 minutes') at time zone 'America/Toronto';
  insert into zil.print_shops (slug, name, status, email) values ('fay-press', 'Fay Press', 'active', 'fay.press@example.test') returning id into s;
  insert into zil.print_shops (slug, name, status, email) values ('fay-idle', 'Fay Idle', 'active', 'fay.idle@example.test');
  insert into zil.fulfilment_jobs (number, order_id, order_item_id, shop_id, quantity, status, ship_due, payout_cents) select 'J-FU1', i.order_id, i.id, s, 10, 'printing', v_mon::date - 2, 5000 from zil.order_items i where i.order_id = o;
  perform app.shop_week_mail(v_mon + interval '1 day');
  perform test.eq('only on a Monday', pg_temp.mails('fay.press@example.test', 'shop_job_week'), 0::bigint);
  perform app.shop_week_mail(v_mon); perform app.shop_week_mail(v_mon);
  perform test.eq('one email with what is open and late', (select string_agg((vars ->> 'open') || ' ' || (vars ->> 'late') || ' ' || (vars #>> '{jobs_open,0,number}'), ',') from zil.email_jobs where to_address = 'fay.press@example.test' and template = 'shop_job_week'), '1 1 J-FU1');
  perform test.eq('no word to a shop with no job', pg_temp.mails('fay.idle@example.test', 'shop_job_week'), 0::bigint);

  -- ---- 8. an email from a record, how it was paid, the day terms start ----
  perform test.eq('Production writes to the customer of an order', pg_temp.refused(pro, 'record_email', jsonb_build_object('order', o, 'body', 'Your shirts are on the press.')), 'true');
  perform pg_temp.refused(pro, 'record_email', jsonb_build_object('order', o, 'body', 'Your shirts are on the press.'));
  perform test.eq('once, signed, and kept on the order', (select count(*) || ' ' || bool_and(vars ->> 'message' like '%Flo') || ' ' || (select count(*) from zil.order_events where order_id = o and note like 'Emailed: Your shirts%') from zil.email_jobs where to_address = 'fay.long@example.test' and template = 'customer_message'), '1 true 1');
  perform test.ok('Production has no box on a customer', pg_temp.refused(pro, 'record_email', jsonb_build_object('customer', (select customer_id from zil.orders where id = o), 'body', 'Hello there')) like 'Your role%');
  perform test.ok('an address of somebody else stays out', pg_temp.refused(sup, 'record_email', jsonb_build_object('order', o, 'body', 'Write to bob@other.example.test about it.')) like 'Take out bob@%');
  o := pg_temp.ord('fay.card@example.test', 'new', '1 hour');
  perform app.order_settled(o, 11300, 'card', 'fu-ref');
  perform test.eq('the receipt says how it was paid', (select vars ->> 'method' from zil.email_jobs where to_address = 'fay.card@example.test' and template = 'customer_payment_receipt'), 'Card');
  perform app.terms_publish(jsonb_build_object('audience', 'shop', 'summary', 'Payouts go out on Fridays.', 'effective_on', (now() at time zone 'America/Toronto')::date + 30), sal);
  perform test.ok('new terms keep the day they start', (select effective_on is not null from zil.terms_version where audience = 'shop' order by version desc limit 1));

  update zil.settings set value = value || jsonb_build_object('footer_address', v_address) where key = 'email';
end $$;
