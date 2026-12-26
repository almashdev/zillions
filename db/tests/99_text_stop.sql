select test.suite('99 a text STOP stops marketing email');
-- 0167: the hub posts the numbers on STOP; marketing email of the person behind such a number stops, order email goes on
do $$
declare v_email jsonb := app.setting('email'); v_today date := (now() at time zone 'America/Toronto')::date; x text; r jsonb;
begin
  perform app.text_stops_set('[]');
  perform app.customer_upsert('cli@stop.example.test', 'Cli Test', '416-555-0141');
  update zil.customers set birthday = v_today - interval '30 years' where email = 'cli@stop.example.test';
  perform app.consent_set('cli@stop.example.test', null, true, 'express');
  -- one who only wrote to a print shop's own store
  r := app.lead_create('{"kind":"contact","name":"Lee Test","email":"lee@stop.example.test","phone":"+14165550142","message":"Twenty shirts please"}');
  update app.lead set email = 'Lee@Stop.example.test' where id = (r ->> 'id')::uuid;
  perform app.consent_set('lee@stop.example.test', null, true, 'express');
  insert into app.notification_outbox (to_address, subject, html, body_text, category, unsubscribe_url) values ('cli@stop.example.test', 's', 'h', 't', 'marketing', 'https://example.test/u');
  perform test.ok('before STOP both may get offers', app.email_may_send('cli@stop.example.test', 'marketing') and app.greeting_may('cli@stop.example.test') and app.greeting_may('lee@stop.example.test'));

  perform test.eq('the list is kept', app.text_stops_set('["+14165550141","+14165550142"]'), 2);
  perform test.ok('the hub has told us', app.text_stops_known());
  perform test.eq('what was waiting is held', (select status from app.notification_outbox where to_address = 'cli@stop.example.test' and category = 'marketing'), 'suppressed');
  foreach x in array array['cli@stop.example.test', 'lee@stop.example.test'] loop
    perform test.ok('on STOP: no offer and no greeting', not app.email_may_send(x, 'marketing') and not app.greeting_may(x));
    insert into app.notification_outbox (to_address, subject, html, body_text, category, unsubscribe_url) values (x, 'new', 'h', 't', 'marketing', 'https://example.test/u');
  end loop;
  perform test.eq('the outbox guard holds a new one', (select count(*) from app.notification_outbox where subject = 'new' and status = 'suppressed'), 2::bigint);
  perform test.ok('order email still goes', app.email_may_send('cli@stop.example.test', 'order'));
  perform app.rewards_job();
  perform test.eq('no birthday offer by email', (select count(*) from zil.email_jobs where template = 'customer_rewards_birthday' and to_address = 'cli@stop.example.test'), 0::bigint);

  perform test.eq('START ends it', app.text_stops_set('[]'), 0);
  perform test.ok('offers may go again', app.email_may_send('cli@stop.example.test', 'marketing') and app.greeting_may('lee@stop.example.test'));
  perform app.rewards_job();
  perform test.eq('and the birthday email goes', (select count(*) from zil.email_jobs where template = 'customer_rewards_birthday' and to_address = 'cli@stop.example.test'), 1::bigint);
  perform test.throws('a list with a bad number changes nothing', $q$select app.text_stops_set('["x"]')$q$, 'not a phone number');
  delete from app.notification_outbox where to_address like '%@stop.example.test';
end $$;
