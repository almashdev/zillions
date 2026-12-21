select test.suite('07 r1 finish');
do $$
declare r jsonb; adm uuid := test.mk_staff('Opal', 'admin'); sal uuid := test.mk_staff('Sam', 'sales'); v_lead uuid; v_lead2 uuid; t uuid; i int; kinds text[];
begin
  -- games
  perform test.ok('six games may be drawn', (select value -> 'kinds' from zil.settings where key = 'game') = '["wheel", "scratch", "cups", "coin", "dice", "jar"]'::jsonb);
  for i in 1..60 loop r := app.game_start(jsonb_build_object('visitor', 'v-kinds-' || i, 'path', '/')); kinds := kinds || (r ->> 'kind'); end loop;
  perform test.ok('the new games are drawn', 'coin' = any (kinds) or 'dice' = any (kinds));
  perform test.ok('the cookie jar is drawn', 'jar' = any (kinds));
  perform test.ok('only known games are drawn', kinds <@ array['wheel', 'scratch', 'cups', 'coin', 'dice', 'jar']);
  update zil.settings set value = value || '{"kinds": ["dice"]}'::jsonb where key = 'game';
  perform test.eq('a game switched off in settings is never drawn', app.game_start('{"visitor": "v-only-dice", "path": "/"}') ->> 'kind', 'dice');
  update zil.settings set value = value || '{"kinds": ["wheel", "scratch", "cups", "coin", "dice", "jar"]}'::jsonb where key = 'game';

  -- texts through the hub
  v_lead := (app.lead_create('{"kind": "contact", "name": "Tess Example", "email": "tess@example.test", "phone": "416 555 0142", "message": "Hello there, a question about hoodies."}') ->> 'id')::uuid;
  v_lead2 := (app.lead_create('{"kind": "contact", "name": "No Phone", "email": "nophone@example.test", "message": "Hello there, a question about hats."}') ->> 'id')::uuid;
  r := app.door(sal, 'aal2', 'staff_do', 'text_send', jsonb_build_object('lead', v_lead, 'body', 'Your quote is ready.'));
  perform test.eq('a staff member queues a text about an open lead', (r ->> 'ok')::boolean, true);
  perform test.eq('the number comes from the record', (select to_phone from zil.text_outbox where id = (r ->> 'id')::uuid), '+14165550142');
  perform test.eq('the text is signed with the first name only', (select signer from zil.text_outbox where id = (r ->> 'id')::uuid), 'Sam');
  perform test.throws('a record with no number is refused', format('select app.door(%L, ''aal2'', ''staff_do'', ''text_send'', %L)', sal, jsonb_build_object('lead', v_lead2, 'body', 'Hi')), 'no mobile number');
  perform test.throws('an empty text is refused', format('select app.door(%L, ''aal2'', ''staff_do'', ''text_send'', %L)', sal, jsonb_build_object('lead', v_lead, 'body', ' ')), 'Write the message');
  delete from zil.text_outbox where template is not null;  -- automatic texts queued by earlier suites (0027) are not this test's
  r := app.texts_take(10);
  perform test.eq('the tick takes the queued text', jsonb_array_length(r), 1);
  perform test.eq('with the shared line as sender', r -> 0 ->> 'from_number_id', 'shared');
  t := (r -> 0 ->> 'id')::uuid;
  perform app.text_result(t, 'sent', 'hub-msg-1');
  perform test.eq('a sent text is marked sent', (select status from zil.text_outbox where id = t), 'sent');
  perform test.eq('and joins the one thread of that number', (select count(*) from app.phone_message m join app.phone_thread th on th.id = m.thread_id where th.phone = '+14165550142' and m.direction = 'out'), 1::bigint);
  perform test.eq('a sent text is not taken again', jsonb_array_length(app.texts_take(10)), 0);
  perform app.door(sal, 'aal2', 'staff_do', 'text_send', jsonb_build_object('lead', v_lead, 'body', 'Second'));
  perform app.door(sal, 'aal2', 'staff_do', 'text_send', jsonb_build_object('lead', v_lead, 'body', 'Third'));
  perform test.throws('the daily limit per number holds', format('select app.door(%L, ''aal2'', ''staff_do'', ''text_send'', %L)', sal, jsonb_build_object('lead', v_lead, 'body', 'Fourth')), 'most texts allowed');
  r := app.texts_take(1); t := (r -> 0 ->> 'id')::uuid;
  perform app.text_result(t, 'held', null, 'quiet hours');
  perform test.eq('a text the hub holds is not an error', (select status from zil.text_outbox where id = t), 'held');
  update app.lead set status = 'lost' where id = v_lead;
  perform test.throws('a closed lead cannot be texted', format('select app.door(%L, ''aal2'', ''staff_do'', ''text_send'', %L)', sal, jsonb_build_object('lead', v_lead, 'body', 'Hi')), 'closed');
  perform test.eq('staff read the texts of a record', jsonb_array_length(app.door(sal, 'aal2', 'staff_read', 'texts', jsonb_build_object('kind', 'lead', 'id', v_lead))), 3);

  -- break-glass
  perform test.eq('break-glass is off until it is set', (app.local_admin_get() ->> 'enabled')::boolean, false);
  perform test.ok('the site role cannot set the break-glass password', not has_function_privilege('service_role', 'app.local_admin_set(text, text, boolean)', 'execute'));
  perform app.local_admin_set('scrypt$x$y', 'JBSWY3DPEHPK3PXP', true);
  perform test.eq('the owner switches it on', (app.local_admin_get() ->> 'enabled')::boolean, true);
  perform test.eq('a refused try is not a sign-in', (app.local_admin_sign_in(false, 'bg-test') ->> 'ok')::boolean, false);
  for i in 1..4 loop perform app.local_admin_sign_in(false, 'bg-test'); end loop;
  perform test.eq('five refused tries lock it for 15 minutes', (app.local_admin_get() ->> 'locked')::boolean, true);
  r := app.local_admin_sign_in(true, 'bg-test-ok');
  perform test.eq('a good sign-in is an admin', (select role from app.staff where id = (r ->> 'staff_id')::uuid), 'admin');
  perform test.eq('every try is in the audit log', (select count(*) from app.audit_log where actor = 'break-glass'), 6::bigint);
  perform test.eq('staff are told by email', (select count(*) from zil.email_jobs where template = 'staff_site_alert' and vars ->> 'problem' like 'The break-glass admin%'), 1::bigint);
  perform app.local_admin_set(null, null, false);

  -- heartbeats and the watch
  perform test.eq('no report and not the server: nothing to say', jsonb_array_length(app.ops_watch(false) -> 'problems'), 0);
  perform app.ops_heartbeat('backup', true, '{"bytes": 1000}');
  perform app.ops_heartbeat('disk', true, '{"used_pct": 91}');
  r := app.ops_watch(false);
  perform test.eq('a full disk is a problem', r -> 'problems', '["disk"]'::jsonb);
  perform test.eq('staff get one email about it', (select count(*) from zil.email_jobs where template = 'staff_site_alert' and vars ->> 'problem' like '%disk%'), 1::bigint);
  perform app.ops_watch(false);
  perform test.eq('and not a second one the same day', (select count(*) from zil.email_jobs where template = 'staff_site_alert' and vars ->> 'problem' like '%disk%'), 1::bigint);
  perform app.ops_heartbeat('disk', true, '{"used_pct": 40}');
  update zil.ops_heartbeat set at = now() - interval '30 hours' where name = 'backup';
  r := app.ops_watch(false);
  perform test.eq('an old backup is a problem, the disk recovered', r -> 'problems', '["backup"]'::jsonb);
  perform test.eq('the recovery is emailed', (select count(*) from zil.email_jobs where template = 'staff_site_recovered' and vars ->> 'problem' like '%disk%'), 1::bigint);
  perform app.ops_heartbeat('backup', false, '{"error": "dump failed"}');
  perform test.eq('a failed backup is a problem', app.ops_watch(false) -> 'problems', '["backup"]'::jsonb);
  perform test.throws('an unknown report name is refused', 'select app.ops_heartbeat(''other'', true)', 'check');
  perform app.usage_snapshot();
  perform test.eq('usage is one row a day', (select count(*) from zil.usage_daily), 1::bigint);
  perform test.ok('an admin reads the server page', app.door(adm, 'aal2', 'admin_read', 'ops') ? 'heartbeats');
  perform test.throws('sales cannot read the server page', format('select app.door(%L, ''aal2'', ''admin_read'', ''ops'')', sal), 'administrators');

  -- IndexNow and Search Console
  perform app.post_upsert('{"slug": "ink-test", "title": "Ink test", "description": "A test post about ink that is long enough to be a real page description for search.", "body_md": "Hello, this is the body of the test post about ink.", "published_at": "2026-01-01T00:00:00Z"}');
  perform test.ok('a published post is queued for IndexNow', app.indexnow_take() @> '["/blog/ink-test", "/blog"]'::jsonb);
  perform app.indexnow_sent(array['/blog/ink-test', '/blog']);
  perform test.ok('a sent address leaves the queue', not app.indexnow_take() @> '["/blog/ink-test"]'::jsonb);
  perform app.post_upsert('{"slug": "ink-test", "title": "Ink test, edited", "description": "A test post about ink that is long enough to be a real page description for search.", "body_md": "Hello again, this is the edited body of the test post.", "published_at": "2026-01-01T00:00:00Z"}');
  perform test.ok('an edit queues it again', app.indexnow_take() @> '["/blog/ink-test"]'::jsonb);
  perform test.eq('Search Console is not due before it is connected', (app.gsc_begin(array['/']) ->> 'due')::boolean, false);
  perform app.gsc_connect('Owner@Example.test', adm);
  r := app.gsc_begin(array['/', '/catalog', 'bad path']);
  perform test.eq('connected: the day''s sync is due', (r ->> 'due')::boolean, true);
  perform test.eq('only real paths are inspected', jsonb_array_length(r -> 'pages'), 2);
  perform test.eq('not tried twice within the hour', (app.gsc_begin(array['/']) ->> 'due')::boolean, false);
  perform app.gsc_finish('{"ok": true, "property": "sc-domain:zillions.ink", "window_start": "2026-10-01", "window_end": "2026-10-28", "totals": {"clicks": 12, "impressions": 340, "ctr": 0.035, "position": 14.2},
    "pages": [{"path": "/", "clicks": 10, "impressions": 200, "ctr": 0.05, "position": 9}, {"path": "/catalog", "clicks": 2, "impressions": 140, "ctr": 0.014, "position": 15}],
    "rows": [{"path": "/", "query": "custom merch toronto", "clicks": 6, "impressions": 90, "ctr": 0.066, "position": 7}],
    "candidates": [{"path": "/catalog", "reason": "position", "clicks": 2, "impressions": 140, "ctr": 0.014, "position": 15, "queries": []}],
    "inspected": [{"path": "/catalog", "state": "Submitted and indexed", "bucket": "indexed", "sitemap": null, "last_crawl": null}], "sitemap": {"path": "https://zillions.ink/sitemap.xml", "ok": true, "error": null}, "warning": null}');
  r := app.door(adm, 'aal2', 'admin_read', 'seo');
  perform test.eq('the totals are stored', (r -> 'link' ->> 'clicks')::int, 12);
  perform test.eq('the pages are stored', jsonb_array_length(r -> 'pages'), 2);
  perform test.eq('a page worth rewriting is queued', jsonb_array_length(r -> 'rewrite'), 1);
  perform test.eq('index states are counted', (r -> 'index' ->> 'indexed')::int, 1);
  perform test.eq('done for today', (app.gsc_begin(array['/']) ->> 'due')::boolean, false);
  update app.gsc_link set last_sync_day = null, last_attempt_at = null where id;
  perform app.gsc_begin(array['/']);
  perform app.gsc_finish('{"ok": false, "error": "401 invalid", "reconnect": true}');
  perform test.eq('a refused connection asks to connect again', (select status from app.gsc_link where id), 'error');
  perform app.door(adm, 'aal2', 'admin_do', 'gsc_disconnect');
  perform test.eq('an admin disconnects', (select status from app.gsc_link where id), 'not_connected');

  -- imports
  perform test.eq('an imported product is made', app.product_import('{"slug": "import-test-tee", "name": "Import test tee", "product_type": "t-shirt", "brand": "Test", "base_price": "9.50", "variants": [{"color": "Black", "color_hex": "#000000", "sizes": ["M"], "images": []}]}'), 'created');
  perform test.eq('the same address updates it', app.product_import('{"slug": "import-test-tee", "name": "Import test tee 2", "product_type": "t-shirt", "base_price": "10.00", "variants": []}'), 'updated');
  perform test.eq('with the new price', (select base_price from zil.products where slug = 'import-test-tee'), 10.00::numeric);
  perform test.throws('an unknown product type is refused', $q$select app.product_import('{"slug": "import-bad", "name": "Bad", "product_type": "sofa", "base_price": "1", "variants": []}')$q$, 'check');
  perform test.ok('the imported product is queued for IndexNow', app.indexnow_take() @> '["/product/import-test-tee"]'::jsonb);

  perform app.customer_import('{"email": "Old.Customer@Example.test", "name": "Old Customer", "phone": "647-555-0177", "marketing": true}');
  perform test.eq('an imported customer keeps the phone in one form', (select phone from zil.customers where email = 'old.customer@example.test'), '+16475550177');
  perform test.eq('and the consent the old store recorded', (select count(*) from app.contact_consent where email = 'old.customer@example.test' and status = 'granted'), 1::bigint);
  perform app.customer_import('{"email": "quiet@example.test", "name": "Quiet Person", "marketing": false}');
  perform test.eq('no consent is invented', (select count(*) from app.contact_consent where email = 'quiet@example.test'), 0::bigint);

  -- places
  perform test.eq('the ship-to places are the 444 municipalities of the official list', (select count(*) from zil.places where province = 'ON' and enabled), 444::bigint);
  perform test.eq('every one is in the shared place set', (select count(*) from zil.places z join app.place p on p.slug = z.slug), 444::bigint);
  perform test.ok('townships are there too', exists (select 1 from zil.places where slug = 'addington-highlands'));
  update app.place set population = null, lat = null, lng = null where slug = 'amherstburg';   -- migration 0069 loaded it; take it away for the gate test
  perform test.eq('a place has no facts until they come from a named source', (app.seo_place('amherstburg') ->> 'has_facts')::boolean, false);
  update app.place set population = 23524, lat = 42.1, lng = -83.1 where slug = 'amherstburg';
  perform test.eq('with population and coordinates it has', (app.seo_place('amherstburg') ->> 'has_facts')::boolean, true);
  perform test.eq('and the list says so', (select (e ->> 'has_facts')::boolean from jsonb_array_elements(app.seo_places()) e where e ->> 'slug' = 'amherstburg'), true);
  perform test.eq('place addresses are lower case with hyphens', (select count(*) from zil.places where slug !~ '^[a-z0-9][a-z0-9-]{1,60}$'), 0::bigint);
  perform test.ok('a new place page has its facts', app.seo_place('amherstburg') ->> 'name' = 'Amherstburg');
end $$;
