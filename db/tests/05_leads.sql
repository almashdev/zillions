select test.suite('05 leads and games');
do $$
declare r jsonb; r2 jsonb; lid uuid; s uuid := test.mk_staff('Sal', 'sales'); g jsonb; c jsonb; tok text;
begin
  r := app.lead_create('{"kind":"quote","name":"","email":"nope","detail":{}}');
  perform test.eq('a quote with missing fields is refused', (r ->> 'ok')::boolean, false);
  perform test.eq('it lists every missing field', jsonb_array_length(r -> 'missing'), 4);
  r := app.lead_create('{"kind":"quote","name":"Quinn Test","email":"quinn@example.test","phone":"4165550103","marketing":true,"detail":{"product_type":"hoodie","quantity":50,"method":"embroidery","estimate_low_cents":100000,"estimate_high_cents":135000}}');
  lid := (r ->> 'id')::uuid;
  perform test.eq('a valid quote makes a lead', (r ->> 'new')::boolean, true);
  perform test.eq('the lead is tagged to this business', (select brand_id from app.lead where id = lid), 'zillions');
  perform test.eq('the phone is stored in E.164', (select phone from app.lead where id = lid), '+14165550103');
  perform test.eq('the estimate becomes the lead value', (select value_cents from app.lead where id = lid), 135000::bigint);
  perform test.eq('the customer gets a received email', (select count(*) from zil.email_jobs where template = 'customer_request_received' and to_address = 'quinn@example.test'), 1::bigint);
  perform test.eq('staff get a new request email', (select count(*) from zil.email_jobs where template = 'staff_quote_request_new' and vars ->> 'lead_id' = lid::text), 1::bigint);
  r2 := app.lead_create('{"kind":"quote","name":"Quinn Test","email":"quinn@example.test","detail":{"product_type":"hoodie","quantity":75}}');
  perform test.eq('sending again within a day updates the same lead', r2 ->> 'id', lid::text);
  perform test.eq('the update is kept', (select detail ->> 'quantity' from app.lead where id = lid), '75');

  -- consent is per business and per channel
  perform test.eq('ticking the box grants email marketing for Zillions', app.may_market_email('quinn@example.test'), true);
  perform test.eq('no consent without the box', app.may_market_email('lee@example.test'), false);
  tok := app.unsubscribe_token('quinn@example.test');
  perform test.eq('one token per address', app.unsubscribe_token('quinn@example.test'), tok);
  perform test.eq('one click unsubscribes', (app.unsubscribe(tok) ->> 'ok')::boolean, true);
  perform test.eq('marketing stops after unsubscribe', app.may_market_email('quinn@example.test'), false);
  perform test.eq('a wrong token does nothing', (app.unsubscribe('x') ->> 'ok')::boolean, false);

  -- unassigned alert after the set minutes
  perform test.eq('no alert before the set minutes', app.leads_unassigned_alert(), 0);
  update app.lead set created_at = now() - interval '11 minutes' where id = lid;
  perform test.eq('one lead raises the alert', app.leads_unassigned_alert(), 1);
  perform test.ok('every active staff member gets it', (select count(*) from app.alert where code = 'lead_unassigned' and url = '/staff/leads/' || lid) = (select count(*) from app.staff where active));
  perform test.eq('it is raised once', app.leads_unassigned_alert(), 0);
  perform app.lead_assign(lid, s, s);
  perform test.eq('assigning clears the alert', (select count(*) from app.alert where code = 'lead_unassigned' and url = '/staff/leads/' || lid and read_at is null), 0::bigint);
  perform test.throws('assigning to someone who is not staff is refused', format('select app.lead_assign(%L, %L, %L)', lid, gen_random_uuid(), s), 'active staff');
  perform test.throws('an empty note is refused', format('select app.lead_note(%L, %L, %L)', lid, ' ', s), 'note');
  perform test.throws('an unknown status is refused', format('select app.lead_status(%L, %L, %L)', lid, 'maybe', s), 'status');
  perform app.lead_status(lid, 'contacted', s);
  perform test.ok('contacted sets the last contact time', (select last_contact_at is not null from app.lead where id = lid));

  -- supplier application and contact
  perform test.eq('a print shop application needs the business name', (app.lead_create('{"kind":"supplier","name":"A","email":"a@example.test","detail":{"location":"Toronto"}}') ->> 'ok')::boolean, false);
  perform test.eq('a contact message needs the message', (app.lead_create('{"kind":"contact","name":"A","email":"a@example.test","message":"hi"}') ->> 'ok')::boolean, false);

  -- the discount game
  g := app.game_start('{"visitor":"v-test-1","path":"/catalog"}');
  perform test.eq('the game starts', (g ->> 'ok')::boolean, true);
  perform test.ok('the prize is drawn before the game', g #>> '{prize,label}' is not null);
  perform test.eq('the same visitor gets the same play', app.game_start('{"visitor":"v-test-1"}') ->> 'token', g ->> 'token');
  c := app.game_claim(jsonb_build_object('token', g ->> 'token', 'first_name', '', 'email', 'bad'));
  perform test.eq('a claim lists what is missing', jsonb_array_length(c -> 'missing'), 2);
  c := app.game_claim(jsonb_build_object('token', g ->> 'token', 'first_name', 'Gia', 'email', 'gia@example.test'));
  perform test.eq('a claim gives a code', (c ->> 'ok')::boolean, true);
  perform test.ok('the code is 8 characters', c ->> 'code' ~ '^[A-Z0-9]{8}$');
  perform test.eq('the claim is a lead', (select count(*) from app.lead where kind = 'game' and email = 'gia@example.test'), 1::bigint);
  perform test.eq('no marketing consent without the tick', app.may_market_email('gia@example.test'), false);
  perform test.eq('the code is emailed', (select count(*) from zil.email_jobs where template = 'customer_game_code' and to_address = 'gia@example.test'), 1::bigint);
  perform test.eq('a prize is claimed once', (app.game_claim(jsonb_build_object('token', g ->> 'token', 'first_name', 'Gia', 'email', 'gia2@example.test')) ->> 'ok')::boolean, false);
  perform test.eq('a claimed visitor is not shown the game again', app.game_start('{"visitor":"v-test-1"}') ->> 'reason', 'claimed');
  g := app.game_start('{"visitor":"v-test-2"}');
  perform test.eq('one code per email address', (app.game_claim(jsonb_build_object('token', g ->> 'token', 'first_name', 'Gia', 'email', 'GIA@example.test')) ->> 'ok')::boolean, false);
  perform test.eq('the code takes money off an order', (app.promo_check(c ->> 'code', 100000) ->> 'ok')::boolean, true);
  perform test.ok('a percentage prize is capped', (app.promo_check(c ->> 'code', 100000000) ->> 'discount_cents')::bigint <= 7500 or (select amount_cents is not null from zil.promo_codes where code = c ->> 'code'));
  update zil.settings set value = value || '{"enabled": false}' where key = 'game';
  perform test.eq('the game can be switched off in settings', app.game_start('{"visitor":"v-test-3"}') ->> 'reason', 'off');
  update zil.settings set value = value || '{"enabled": true}' where key = 'game';
end $$;
