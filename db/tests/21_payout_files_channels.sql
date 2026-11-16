select test.suite('21 payout files and the reseller channel');
do $$
declare
  pid uuid := (select id from zil.products where sanmar_style = 'DT6000');
  fin uuid := test.mk_staff('Fin Channel', 'finance'); sal uuid := test.mk_staff('Sal Channel', 'sales');
  o jsonb; oid uuid; r jsonb; v_items jsonb; v_month date := date_trunc('month', now() at time zone 'America/Toronto')::date; v_day text; part uuid; v_key text := app.sha256_hex('zch_test_channel_key_0123456789');
  line jsonb;
begin
  v_day := to_char((now() at time zone 'America/Toronto')::date, 'YYYY-MM-DD');
  v_items := jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Grey', 'sizes', '{"M":2}'::jsonb, 'quantity', 2, 'print_method', 'dtg', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 3000));
  o := app.order_create(jsonb_build_object('name', 'Pia Payout', 'email', 'pia@example.test', 'speed_tier', 'standard', 'items', v_items,
    'shipping_address', '{"line1":"2 Fee St","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb));
  oid := (o ->> 'id')::uuid;
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_pf_1', 'type', 'checkout.session.completed', 'reference', oid, 'amount_cents', (o ->> 'total_cents')::bigint, 'payment_intent', 'pi_payfile_1'));

  -- the payout file: Finance and Admin only, each charge tied to its payment, fees on 6400, lines once
  perform test.throws('Sales cannot import a payout file', format('select app.door(%L, ''aal2'', ''staff_do'', ''payout_file_import'', %L)', sal, '{"rows":[{}]}'), 'Finance and Admin');
  r := app.door(fin, 'aal2', 'staff_do', 'payout_file_import', jsonb_build_object('name', 'payouts.csv', 'rows', jsonb_build_array(
    jsonb_build_object('balance_txn', 'txn_pf_1', 'payout_ref', 'po_1', 'paid_out_on', v_day, 'category', 'charge', 'gross_cents', (o ->> 'total_cents'), 'fee_cents', '95', 'net_cents', ((o ->> 'total_cents')::bigint - 95)::text, 'intent_ref', 'pi_payfile_1'),
    jsonb_build_object('balance_txn', 'txn_pf_2', 'payout_ref', 'po_1', 'paid_out_on', v_day, 'category', 'charge', 'gross_cents', '1234', 'fee_cents', '40', 'net_cents', '1194', 'intent_ref', 'pi_unknown'),
    jsonb_build_object('balance_txn', 'bad id!', 'paid_out_on', v_day, 'category', 'charge', 'gross_cents', '1', 'net_cents', '1'))));
  perform test.eq('two lines saved, one unreadable', (r ->> 'saved')::integer * 10 + (r ->> 'skipped')::integer, 21);
  perform test.ok('the charge ties to its payment', (select payment_id from zil.payout_lines where balance_txn = 'txn_pf_1') = (select id from zil.payments where order_id = oid and kind = 'payment'));
  r := app.reconcile(v_month);
  perform test.eq('the charge without a payment is listed', (select count(*) from jsonb_array_elements(r -> 'payout_unmatched') x where x ->> 'intent_ref' = 'pi_unknown'), 1::bigint);
  perform test.ok('the tied charge is not listed', not exists (select 1 from jsonb_array_elements(r -> 'payout_unmatched') x where x ->> 'balance_txn' = 'txn_pf_1'));
  perform test.ok('the fees are counted', (r ->> 'payout_fee_cents')::bigint >= 135);
  select x into line from jsonb_array_elements(app.statement_lines(v_month) -> 'lines') x where x ->> 'label' like 'Card processing fees%';
  perform test.ok('the fees are money out on 6400', line ->> 'gl' = '6400' and (line ->> 'cents')::bigint >= 135);
  r := app.door(fin, 'aal2', 'staff_do', 'payout_file_import', jsonb_build_object('name', 'again.csv', 'rows', jsonb_build_array(
    jsonb_build_object('balance_txn', 'txn_pf_1', 'paid_out_on', v_day, 'category', 'charge', 'gross_cents', '1', 'net_cents', '1'))));
  perform test.eq('a line already in is not added twice', (r ->> 'already_in')::integer, 1);

  -- the reseller feed and widget: only an active partner with its feed on
  insert into zil.partners (code, name, email, commission_pct, portal_sha256, status) values ('feedclub', 'Feed Club', 'feed@example.test', 10, repeat('c', 64), 'active') returning id into part;
  r := app.partner_feed('FeedClub');
  perform test.ok('the feed lists the active catalogue', jsonb_array_length(r -> 'products') > 0);
  perform test.ok('every link credits the partner', not exists (select 1 from jsonb_array_elements(r -> 'products') x where x ->> 'url' not like '%/r/feedclub?to=/product/%'));
  perform test.ok('prices are in cents', (r #>> '{products,0,from_price_cents}')::bigint > 0);
  perform app.door(fin, 'aal2', 'staff_do', 'partner_feed_set', jsonb_build_object('id', part, 'on', false));
  perform test.ok('a feed that is off is not served', app.partner_feed('feedclub') is null);
  perform app.door(fin, 'aal2', 'staff_do', 'partner_feed_set', jsonb_build_object('id', part, 'on', true));
  update zil.partners set status = 'paused' where id = part;
  perform test.ok('a partner that is not active has no feed', app.partner_feed('feedclub') is null);
  update zil.partners set status = 'active' where id = part;

  -- channel keys: made by Finance with the hash only, read the catalogue, revoked at once
  perform test.throws('Sales cannot make a key', format('select app.door(%L, ''aal2'', ''staff_do'', ''channel_key_make'', %L)', sal, jsonb_build_object('partner_id', part, 'label', 'Web', 'key_sha256', v_key, 'key_hint', 'abcd')), 'Finance and Admin');
  perform test.throws('a key needs a name', format('select app.door(%L, ''aal2'', ''staff_do'', ''channel_key_make'', %L)', fin, jsonb_build_object('partner_id', part, 'label', '', 'key_sha256', v_key, 'key_hint', 'abcd')), 'Name the key');
  perform app.door(fin, 'aal2', 'staff_do', 'channel_key_make', jsonb_build_object('partner_id', part, 'label', 'Club website', 'key_sha256', v_key, 'key_hint', '6789'));
  perform test.eq('the partner is emailed, without the key', (select count(*) from zil.email_jobs where template = 'partner_channel_key' and to_address = 'feed@example.test' and vars::text not like '%' || v_key || '%'), 1::bigint);
  r := app.channel_read(v_key);
  perform test.eq('the key reads its partner catalogue', r ->> 'partner', 'feedclub');
  perform test.eq('and counts the read', (select uses from zil.channel_keys where key_sha256 = v_key), 1::bigint);
  perform test.eq('one product by slug', jsonb_array_length(app.channel_read(v_key, 'district-very-important-tee-dt6000') -> 'products'), 1);
  perform test.ok('a wrong key reads nothing', app.channel_read(app.sha256_hex('zch_wrong')) is null);
  perform test.ok('Sales sees the keys without their hash', (app.door(sal, 'aal2', 'staff_read', 'channel_keys', jsonb_build_object('partner_id', part)))::text not like '%' || v_key || '%');
  perform app.door(fin, 'aal2', 'staff_do', 'channel_key_revoke', jsonb_build_object('id', (select id from zil.channel_keys where key_sha256 = v_key)));
  perform test.ok('a revoked key reads nothing', app.channel_read(v_key) is null);
  perform test.ok('the channel functions are for the server only', not has_function_privilege('anon', 'app.channel_read(text, text)', 'execute') and not has_function_privilege('authenticated', 'app.partner_feed(text, integer)', 'execute'));
end $$;
