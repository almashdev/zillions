select test.suite('99 unfinished forms');
do $$
declare
  b1 constant uuid := gen_random_uuid(); b2 constant uuid := gen_random_uuid(); b3 constant uuid := gen_random_uuid(); b4 constant uuid := gen_random_uuid(); b5 constant uuid := gen_random_uuid();
  s uuid := test.mk_staff('Una', 'sales'); r jsonb; l uuid; l2 uuid; c uuid; n bigint;
begin
  -- a half typed form becomes nothing before its time, then one lead
  perform test.eq('no way to reach them: nothing is kept', (app.lead_typed(jsonb_build_object('browser', b1, 'form', 'quote', 'name', 'Una Half')) ->> 'ok')::boolean, false);
  perform app.lead_typed(jsonb_build_object('browser', b1, 'form', 'quote', 'name', 'Una Half', 'email', 'Una.Half@example.test', 'about', '/quote', 'visitor', 'v-half'));
  perform app.lead_typed(jsonb_build_object('browser', b1, 'form', 'quote', 'name', 'Una Half', 'email', 'una.half@example.test', 'phone', '+14165550171'));
  perform test.eq('one row for a browser and a form', (select count(*) from app.lead_capture where browser = b1), 1::bigint);
  perform app.lead_follow();
  perform test.eq('no lead while they may still be typing', (select count(*) from app.lead where email = 'una.half@example.test'), 0::bigint);
  r := app.lead_follow(now() + interval '11 minutes');
  select id into l from app.lead where email = 'una.half@example.test';
  perform test.ok('after ten minutes it is a lead', l is not null and r -> 'new' @> jsonb_build_array(jsonb_build_object('id', l)));
  perform test.eq('of the kind of its form', (select kind || ' ' || source || ' ' || brand_id || ' ' || phone from app.lead where id = l), 'quote unfinished_form zillions +14165550171');
  perform test.eq('no email goes to them', (select count(*) from zil.email_jobs where to_address = 'una.half@example.test'), 0::bigint);
  update app.lead set created_at = now() - interval '2 days' where id = l;
  perform app.leads_unassigned_alert();
  perform test.eq('no urgent alert for it', (select count(*) from app.alert where code = 'lead_unassigned' and url = '/staff/leads/' || l), 0::bigint);
  r := app.lead_detail(l);
  perform test.eq('the page says which form', r ->> 'unfinished', 'quote request');
  perform test.eq('and what they typed', jsonb_array_length(r -> 'typed'), 1);
  r := app.lead_follow(now() + interval '45 minutes');
  perform test.eq('a To do for Sales opens once', (select count(*) from app.todo where source = 'lead:' || l and done_at is null and role = 'sales' and url = '/staff/leads/' || l), 1::bigint);
  perform app.lead_follow(now() + interval '50 minutes');
  perform test.eq('and only once', (select count(*) from app.todo where source = 'lead:' || l), 1::bigint);
  perform app.lead_status(l, 'contacted', s);
  perform test.eq('contact closes it', (select count(*) from app.todo where source = 'lead:' || l and done_at is null), 0::bigint);

  -- the same person sends the form after all, days later
  perform app.lead_typed(jsonb_build_object('browser', b2, 'form', 'contact', 'name', 'Late Sender', 'email', 'late.sender@example.test'));
  perform app.lead_follow(now() + interval '45 minutes'); perform app.lead_follow(now() + interval '90 minutes');
  select id into l from app.lead where email = 'late.sender@example.test';
  update app.lead set created_at = now() - interval '3 days' where id = l;
  r := app.lead_create('{"kind":"contact","name":"Late Sender","email":"late.sender@example.test","message":"Hello, 40 shirts please"}');
  perform app.lead_form_done(jsonb_build_object('browser', b2, 'form', 'contact'));
  perform test.eq('the lead becomes the request', (r ->> 'id')::uuid, l);
  perform test.eq('as new, with its own clock and alert', (select source || ' ' || status || ' ' || (alerted_at is null) || ' ' || (created_at > now() - interval '1 minute') || ' ' || detail::text from app.lead where id = l), 'website new true true {}');
  perform test.eq('they hear that it arrived', (select count(*) from zil.email_jobs where template = 'customer_request_received' and to_address = 'late.sender@example.test'), 1::bigint);
  perform test.eq('the team too', (select count(*) from zil.email_jobs where template = 'staff_quote_request_new' and vars ->> 'lead_id' = l::text), 1::bigint);
  perform test.eq('the To do is over', (select count(*) from app.todo where source = 'lead:' || l and done_at is null), 0::bigint);

  -- sent within the ten minutes: never a lead of its own
  perform app.lead_typed(jsonb_build_object('browser', b3, 'form', 'print_shop', 'name', 'Quick Press', 'email', 'quick.press@example.test'));
  r := app.lead_create('{"kind":"supplier","name":"Quick Press","email":"quick.press@example.test","detail":{"business_name":"Quick Press","location":"Barrie, ON"}}');
  perform app.lead_follow(now() + interval '20 minutes');
  perform test.eq('sent in time: one lead, the application', (select string_agg(kind, ',') from app.lead where email = 'quick.press@example.test'), 'supplier');
  -- an application not sent makes no print shop, and sending it later folds the old lead into it
  perform app.lead_typed(jsonb_build_object('browser', b4, 'form', 'print_shop', 'name', 'Slow Press', 'email', 'slow.press@example.test'));
  select count(*) into n from zil.print_shops;
  perform app.lead_follow(now() + interval '20 minutes');
  perform test.eq('no print shop from an unfinished application', (select count(*) from zil.print_shops), n);
  select id into l from app.lead where email = 'slow.press@example.test';
  r := app.lead_create('{"kind":"supplier","name":"Slow Press","email":"slow.press@example.test","detail":{"business_name":"Slow Press","location":"Barrie, ON"}}'); l2 := (r ->> 'id')::uuid;
  perform app.lead_form_done(jsonb_build_object('browser', b4, 'form', 'print_shop'));
  perform test.eq('the old lead points at the application', (select status || ' ' || repeat_of from app.lead where id = l), 'merged ' || l2);
  perform test.eq('and the application is no repeat of it', (select repeat_of from app.lead where id = l2), null::uuid);
  -- unfinished in one form, sent in another: one open lead
  perform app.lead_typed(jsonb_build_object('browser', b4, 'form', 'quote', 'name', 'Other Way', 'email', 'other.way@example.test'));
  perform app.lead_follow(now() + interval '20 minutes');
  update app.lead set created_at = now() - interval '1 hour' where email = 'other.way@example.test';
  perform app.lead_create('{"kind":"contact","name":"Other Way","email":"other.way@example.test","message":"I would rather write to you"}');
  perform app.lead_follow(now() + interval '60 minutes');
  perform test.eq('one open lead', (select string_agg(kind || ' ' || source || ' ' || (repeat_of is null), ',') from app.lead where email = 'other.way@example.test' and status = 'new'), 'contact website true');
  perform test.eq('and no To do for the other', (select count(*) from app.todo t join app.lead x on t.source = 'lead:' || x.id where x.email = 'other.way@example.test' and t.done_at is null), 0::bigint);
  -- a stranger who types the same address and sends does not hide the lead, and their phone is not kept on the request
  perform app.lead_typed(jsonb_build_object('browser', b4, 'form', 'contact', 'name', 'Vic Tim', 'email', 'vic.tim@example.test', 'phone', '+14165550172'));
  perform app.lead_typed(jsonb_build_object('browser', b3, 'form', 'contact', 'name', 'Stranger', 'email', 'vic.tim@example.test'));
  perform app.lead_follow(now() + interval '20 minutes');
  perform app.lead_form_done(jsonb_build_object('browser', b3, 'form', 'contact'));
  perform test.eq('the lead stands', (select string_agg(status, ',') from app.lead where email = 'vic.tim@example.test'), 'new');
  perform test.eq('no agent answers it', (select count(*) from app._agent_work('support') w join app.lead x on w.ref like 'lead:' || x.id || '%' where x.email = 'vic.tim@example.test'), 0::bigint);
  perform app.lead_create(jsonb_build_object('kind', 'contact', 'name', 'Vic Tim', 'email', 'vic.tim@example.test', 'message', 'From a store', 'tenant_id', (select id from zil.tenants where not is_zillions limit 1)));
  perform test.eq('a request in a print shop store leaves it alone', (select count(*) from app.lead where email = 'vic.tim@example.test' and source = 'unfinished_form'), 1::bigint);
  delete from app.lead where email = 'vic.tim@example.test' and source <> 'unfinished_form';
  perform app.lead_create('{"kind":"contact","name":"Vic Tim","email":"vic.tim@example.test","message":"Hello from me"}');
  perform test.eq('the request has only the phone it was sent with', (select phone from app.lead where email = 'vic.tim@example.test'), null::text);

  -- a checkout left alone is a lead, and a paid order wins it
  perform app.lead_typed(jsonb_build_object('browser', b5, 'form', 'checkout', 'name', 'Cart Carla', 'email', 'cart.carla@example.test'));
  perform app.lead_follow(now() + interval '20 minutes');
  select id into l from app.lead where email = 'cart.carla@example.test';
  perform test.eq('a checkout lead', (select kind from app.lead where id = l), 'checkout');
  perform test.eq('an open lead of the person is used again', (app.lead_open('{"email":"cart.carla@example.test","form":"quote"}') ->> 'id')::uuid, l);
  c := app.customer_upsert('cart.carla@example.test', 'Cart Carla', null);
  update app.lead set status = 'contacted' where id = l;
  update app.lead set detail = '{"form":"print_shop"}' where id = l;
  insert into zil.orders (number, token, tenant_id, customer_id, customer_name, shipping_address, province, subtotal_cents, shipping_cents, tax_cents, total_cents, status, paid_at)
  values ('ZUF-01', encode(sha256('zuf-01'), 'hex'), (select id from zil.tenants where is_zillions limit 1), c, 'Cart Carla', '{"line1":"1 Test St","city":"Toronto","province":"ON","postal_code":"M5V 2T6"}', 'ON', 10000, 0, 1300, 11300, 'paid', now());
  perform app.lead_follow();
  perform test.eq('an order never closes an application', (select status from app.lead where id = l), 'contacted');
  update app.lead set source = 'website', detail = '{}' where id = l;
  perform app.lead_follow();
  perform test.eq('nor a request that was sent', (select status from app.lead where id = l), 'contacted');
  update app.lead set source = 'unfinished_form', detail = '{"form":"checkout"}' where id = l;
  perform app.lead_follow();
  perform test.eq('a paid order wins a checkout lead', (select status from app.lead where id = l), 'won');

  -- only what is needed: what was typed goes, with its lead and its To do
  perform app.lead_typed(jsonb_build_object('browser', b1, 'form', 'contact', 'name', 'Gone Soon', 'email', 'gone.soon@example.test'));
  perform app.lead_follow(now() + interval '20 minutes'); perform app.lead_follow(now() + interval '90 minutes');
  select id into l from app.lead where email = 'gone.soon@example.test';
  perform app.lead_forget(jsonb_build_object('browser', b1));
  perform test.eq('forgotten: the row, the lead and the To do', (select count(*) from app.lead_capture where email = 'gone.soon@example.test') + (select count(*) from app.lead where id = l) + (select count(*) from app.todo where source = 'lead:' || l), 0::bigint);
  -- and after the days in Settings
  perform app.lead_typed(jsonb_build_object('browser', b1, 'form', 'contact', 'name', 'Old Row', 'email', 'old.row@example.test'));
  perform app.lead_follow(now() + interval '20 minutes');
  update app.lead_capture set typed_at = now() - interval '91 days' where email = 'old.row@example.test'; update app.lead set created_at = now() - interval '91 days' where email = 'old.row@example.test';
  perform app.lead_follow();
  perform test.eq('nothing unsent is kept past its days', (select count(*) from app.lead_capture where email = 'old.row@example.test') + (select count(*) from app.lead where email = 'old.row@example.test'), 0::bigint);
  -- the switch
  update zil.settings set value = value || '{"capture_on": 0}' where key = 'lead';
  perform test.eq('switched off, nothing is kept', (app.lead_typed(jsonb_build_object('browser', b2, 'form', 'quote', 'email', 'off@example.test')) ->> 'ok')::boolean, false);
  update zil.settings set value = value || '{"capture_on": 1}' where key = 'lead';
end $$;
do $$
declare i integer; n bigint;
begin
  for i in 1..12 loop perform app.glance_phone_put(jsonb_build_object('token', 'glance-many-phones-' || lpad(i::text, 4, '0'), 'who', 'customer:many', 'platform', 'ios')); end loop;
  select count(*) into n from app.glance_phone where who = 'customer:many';
  perform test.eq('a person keeps ten phones', n, 10::bigint);
end $$;

-- only the browser that made a lead may change it (REQ-112)
do $$
declare b1 constant uuid := gen_random_uuid(); b2 constant uuid := gen_random_uuid(); b3 constant uuid := gen_random_uuid(); l uuid; n integer;
begin
  perform app.lead_typed(jsonb_build_object('browser', b1, 'form', 'contact', 'email', 'own.lead@halfway.example.test', 'name', 'Own')); perform app.lead_follow(now() + interval '11 minutes');
  select id into l from app.lead where email = 'own.lead@halfway.example.test';
  perform test.ok('the browser made it', (select made from app.lead_capture where browser = b1));
  perform app.lead_typed(jsonb_build_object('browser', b1, 'form', 'contact', 'email', 'own.lead@halfway.example.test', 'name', 'Owen', 'phone', '+14165550939'));
  perform test.eq('typed again: the lead follows', (select name || phone from app.lead where id = l), 'Owen+14165550939');
  perform app.lead_typed(jsonb_build_object('browser', b2, 'form', 'contact', 'email', 'own.lead@halfway.example.test', 'name', 'Stranger')); perform app.lead_follow(now() + interval '11 minutes');
  perform test.eq('another browser only joins the lead', (select (lead_id = l) || ' ' || made from app.lead_capture where browser = b2), 'true false');
  perform app.lead_typed(jsonb_build_object('browser', b2, 'form', 'contact', 'email', 'own.lead@halfway.example.test', 'phone', '+14165550940'));
  perform test.ok('what it adds is a note', (select string_agg(note, ' ') from zil.lead_notes where lead_id = l) like '%not checked%+14165550940%');
  perform app.lead_form_done(jsonb_build_object('browser', b2, 'form', 'contact'));
  perform app.lead_typed(jsonb_build_object('browser', b2, 'form', 'contact', 'email', 'own.lead@halfway.example.test')); perform app.lead_follow(now() + interval '11 minutes'); perform app.lead_forget(jsonb_build_object('browser', b2));
  perform test.eq('it never changes, closes or deletes the lead', (select name || ' ' || phone || ' ' || status from app.lead where id = l), 'Owen +14165550939 new');
  perform app.lead_typed(jsonb_build_object('browser', b1, 'form', 'contact', 'email', 'second.person@halfway.example.test'));
  perform test.eq('two people at one browser are two rows', (select count(*) from app.lead_capture where browser = b1), 2::bigint);
  perform app.lead_forget(jsonb_build_object('browser', b1));
  perform test.eq('forgotten: every row and the lead this browser made', (select count(*) from app.lead_capture where browser = b1) + (select count(*) from app.lead where id = l), 0::bigint);
  for n in 1..12 loop perform app.lead_typed(jsonb_build_object('browser', gen_random_uuid(), 'form', 'contact', 'email', 'flood' || n || '@halfway.example.test', 'visitor', 'uf-flood')); end loop;
  perform test.eq('ten new rows a day from one address', (select count(*) from app.lead_capture where visitor = 'uf-flood'), 10::bigint);
  perform app.lead_typed(jsonb_build_object('browser', b3, 'form', 'contact', 'email', 'gone.by.hand@halfway.example.test')); perform app.lead_follow(now() + interval '11 minutes');
  delete from app.lead where email = 'gone.by.hand@halfway.example.test'; perform app.lead_follow(now() + interval '30 minutes');
  perform test.eq('a deleted lead does not come back', (select count(*) from app.lead where email = 'gone.by.hand@halfway.example.test'), 0::bigint);
  perform app.lead_typed(jsonb_build_object('browser', gen_random_uuid(), 'form', 'contact', 'email', 'after.forget@halfway.example.test', 'visitor', 'uf-flood'));
  perform test.eq('and typing with forgetting is no way around it', (select count(*) from app.lead_capture where email = 'after.forget@halfway.example.test'), 0::bigint);
  perform app.lead_typed(jsonb_build_object('browser', b3, 'form', 'contact', 'email', 'sent.it@halfway.example.test')); perform app.lead_follow(now() + interval '11 minutes');
  update app.lead_capture set sent_at = now() where browser = b3; perform app.lead_forget(jsonb_build_object('browser', b3));
  perform test.eq('a sent form is not forgotten', (select count(*) from app.lead where email = 'sent.it@halfway.example.test'), 1::bigint);
  perform app.lead_typed(jsonb_build_object('browser', b2, 'form', 'contact', 'email', 'taken.over@halfway.example.test', 'name', 'Tess', 'phone', '+14165550937')); perform app.lead_follow(now() + interval '11 minutes');
  perform app.lead_create('{"kind": "contact", "name": "Somebody", "email": "taken.over@halfway.example.test", "message": "Hello there"}');
  perform test.ok('a sent form keeps what the lead said before', (select string_agg(n.note, ' ') like '%Tess, +14165550937%' from zil.lead_notes n join app.lead x on x.id = n.lead_id where x.email = 'taken.over@halfway.example.test'));
  delete from app.lead_capture where email like '%@halfway.example.test'; delete from app.lead where email like '%@halfway.example.test';
end $$;
