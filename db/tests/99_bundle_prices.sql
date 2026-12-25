-- Bundle prices and the extra for 2XL and larger (0130, REQ-046)
select test.eq('the bundle prices', (select value from zil.settings where key = 'bundles'),
  '{"starter-team": 107500, "full-team": 194900, "event-pack": 167900, "merch-drop": 227500, "corporate-gift": 136900, "all-in": 333900}'::jsonb);
select test.eq('2XL and larger add three dollars', (select value ->> 'BIG_SIZE_EXTRA' from zil.settings where key = 'pricing'), '3');
select test.eq('the site reads the extra', app.settings_public() #>> '{settings,pricing,BIG_SIZE_EXTRA}', '3');
