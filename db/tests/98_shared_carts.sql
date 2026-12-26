select test.suite('98 shared carts');
do $$
declare r jsonb; t text; c uuid := app.customer_upsert('sam@example.test', 'Sam Share'); p jsonb;
begin
  p := jsonb_build_object('name', 'Sam Share', 'email', 'Sam@Example.test', 'note', 'For the spring event', 'customer_id', c, 'items', '[{"productName":"Tee","quantity":24}]'::jsonb);
  perform test.throws('a name is needed', format('select app.shared_cart_make(%L)', p || '{"name":" "}'), 'Enter your name');
  perform test.throws('an empty cart is not shared', format('select app.shared_cart_make(%L)', p || '{"items":[]}'));
  t := app.shared_cart_make(p) ->> 'token';
  perform test.ok('the link never shows the maker''s email', app.shared_cart_get(t)::text not ilike '%sam@example%');
  perform test.eq('the account lists saved carts', (app.customer_saved_carts(c) -> 0 ->> 'pieces')::int, 24);
  perform test.throws('a change says what', format('select app.shared_cart_decide(%L, false, ''Bea Boss'', '''')', t), 'Say what to change');
  r := app.shared_cart_decide(t, true, 'Bea Boss', 'Go ahead');
  perform test.eq('approved with a name', r ->> 'status' || ' ' || (r ->> 'decided_by'), 'approved Bea Boss');
  perform test.ok('the maker is emailed, with no words of the person who answered', (select vars ->> 'cart_token' = t and (vars - 'cart_token')::text not ilike '%bea%' and (vars - 'cart_token')::text not ilike '%go ahead%' from zil.email_jobs where template = 'customer_cart_approved' and to_address = 'sam@example.test'));
  for i in 1..7 loop perform app.shared_cart_decide(app.shared_cart_make(p) ->> 'token', true, 'Bea Boss', null); end loop;
  perform test.eq('one address gets at most five answers a day', (select count(*) from zil.email_jobs where template = 'customer_cart_approved' and to_address = 'sam@example.test'), 5::bigint);
  perform test.throws('one answer per link', format('select app.shared_cart_decide(%L, false, ''Bea Boss'', ''No thanks'')', t), 'already has an answer');
end $$;
