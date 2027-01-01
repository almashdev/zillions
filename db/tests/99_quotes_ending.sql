select test.suite('99 quotes ending');
-- the number on Today and the list it opens are the same quotes: sent, and closing within three days
do $$
declare
  t uuid := (select id from zil.tenants where is_zillions); v jsonb; q jsonb;
begin
  insert into zil.quotes (number, token, tenant_id, customer_name, email, lines, subtotal_cents, status, sent_at, expires_at)
    select 'ZEND-' || n, md5('zend' || n), t, 'Ending Test', 'ending@example.test', '[]'::jsonb, 1000, s, now(), now() + d
      from (values (1, 'sent', interval '1 day'), (2, 'sent', interval '9 days'), (3, 'approved', interval '1 day'), (4, 'sent', interval '-1 hour')) x (n, s, d);
  v := app.quotes_list('{"status":"ending"}') -> 'rows';
  perform test.ok('only a sent quote that closes within three days', (select count(*) filter (where x ->> 'number' = 'ZEND-1') = 1 and count(*) filter (where x ->> 'number' in ('ZEND-2', 'ZEND-3', 'ZEND-4')) = 0 from jsonb_array_elements(v) x));
  perform set_config('app.staff_role', 'admin', true);
  select x into q from jsonb_array_elements(app.staff_today(null) -> 'queues') x where x ->> 'k' = 'Quotes ending soon';
  perform test.eq('Today counts the same quotes', (q ->> 'n')::int, jsonb_array_length(v));
  perform test.eq('and opens them', q ->> 'url', '/staff/quotes?status=ending');
  insert into app.audit_log (actor, action) select 'investor:' || id, 'investor_sign_in' from app.investor limit 1;
  insert into app.audit_log (actor, action) select 'shop:' || id, 'store.save' from zil.print_shops limit 1;
  select jsonb_agg(x -> 'actor') into v from jsonb_array_elements(app.audit_recent()) x;
  perform test.ok('the audit log names an investor and a shop', v::text like '%, investor"%' and v::text like '%, print shop"%');
  delete from zil.quotes where number like 'ZEND-%';
end $$;
