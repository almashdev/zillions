-- Self-healing clears the limits that are over and keeps the ones that count (0135).
do $$
declare r jsonb;
begin
  insert into app.rate_limit_hits (key, window_start, window_length, hits) values ('heal-test:old', now() - interval '2 hours', '1 hour', 5), ('heal-test:now', now() - interval '10 minutes', '1 hour', 5);
  r := app.heal_run_action('purge_expired', '{}'::jsonb, null::app.heal_incident, now());
  perform test.ok('it says how many went', (r ->> 'rate_limit_hits')::integer >= 1);
  perform test.eq('only the limit that is over went', (select string_agg(key, ',') from app.rate_limit_hits where key like 'heal-test:%'), 'heal-test:now');
  delete from app.rate_limit_hits where key like 'heal-test:%';
end $$;
