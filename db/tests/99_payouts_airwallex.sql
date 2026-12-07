select test.suite('payouts airwallex');
-- REQ-088 (0074): print shop payouts through Airwallex. The shop owner gives a bank account (the number is encrypted by the
-- server), an Admin verifies it and approves each payout, the tick claims it once and sends it; no verified bank keeps the To do.
do $$
declare
  adm uuid := test.mk_staff('Ada Bank', 'admin'); fin uuid := test.mk_staff('Fin Bank', 'finance');
  shop uuid; own uuid; mem uuid; y1 uuid; y2 uuid; r jsonb;
begin
  perform app.lead_create(jsonb_build_object('kind', 'supplier', 'name', 'Bea Bank', 'email', 'bea@example.test', 'detail', jsonb_build_object('business_name', 'Bank Print Co', 'location', 'Hamilton', 'decoration_types', jsonb_build_array('dtg'))));
  select id into shop from zil.print_shops where email = 'bea@example.test';
  perform app.door(adm, 'aal2', 'admin_do', 'print_shop_status', jsonb_build_object('id', shop, 'status', 'approved'));
  insert into zil.customers (email, name) values ('bea@example.test', 'Bea Bank') on conflict (email) do nothing; select id into own from zil.customers where email = 'bea@example.test';
  insert into zil.print_shop_members (shop_id, email, role) values (shop, 'pw-helper@example.test', 'staff');
  insert into zil.customers (email, name) values ('pw-helper@example.test', 'Hal Helper') on conflict (email) do nothing; select id into mem from zil.customers where email = 'pw-helper@example.test';
  perform test.ok('no bank yet: the payout block shows', app.data_checks('shop', shop) @> '[{"code":"shop_payout"}]');
  perform test.throws('only the owner gives the bank account', format('select app.shop_bank_save(%L, %L)', mem, '{"account_holder":"Bea Bank","institution_no":"004","transit_no":"12345","account_no":"v1.a.b","account_last4":"4567"}'), 'Only the shop owner');
  perform test.throws('the transit number is checked', format('select app.shop_bank_save(%L, %L)', own, '{"account_holder":"Bea Bank","institution_no":"004","transit_no":"12","account_no":"v1.a.b","account_last4":"4567"}'), '5 digits');
  perform app.shop_bank_save(own, '{"account_holder":"Bea Bank","institution_no":"004","transit_no":"12345","account_no":"v1.aaa.bbb","account_last4":"4567"}');
  perform test.eq('the shop home counts the bank account as the payments step', app.shop_home(own) ->> 'bank_added', 'true');
  perform test.ok('a bank account clears the payout block', not (app.data_checks('shop', shop) @> '[{"code":"shop_payout"}]'));
  perform test.eq('members see the last four digits, not verified', (app.shop_bank(mem) ->> 'last4') || ':' || (app.shop_bank(mem) ->> 'verified'), '4567:false');
  perform test.eq('the Admins get a To do to verify it', (select count(*) from app.todo t join app.payout_bank b on t.source = 'payout_bank:' || b.id where b.party_id = shop and t.done_at is null), 1::bigint);
  perform test.eq('the Admin sees the bank with the shop name', app.door(adm, 'aal2', 'admin_read', 'payout_approvals', '{}') -> 'banks' -> 0 ->> 'shop', 'Bank Print Co');
  perform test.throws('Finance cannot verify a bank', format('select app.door(%L, ''aal2'', ''admin_do'', ''payout_desk_do'', %L)', fin, jsonb_build_object('what', 'verify', 'id', (select id from app.payout_bank where party_id = shop))), 'administrators');

  -- a payout due before the bank is verified is a hand payment
  y1 := app.payout_queue(jsonb_build_object('party_id', shop, 'reference', 'ZJ-PW1', 'amount_cents', 20000, 'eligible_at', now() - interval '1 minute'));
  perform app.payouts_manual_todos(500);
  perform test.eq('unverified: the hand To do', (select count(*) from app.todo where source = 'payout:' || y1 and done_at is null), 1::bigint);
  perform test.throws('not approvable before the bank is verified', format('select app.door(%L, ''aal2'', ''admin_do'', ''payout_desk_do'', %L)', adm, jsonb_build_object('what', 'approve', 'id', y1)), 'no verified');

  perform app.door(adm, 'aal2', 'admin_do', 'payout_desk_do', jsonb_build_object('what', 'verify', 'id', (select id from app.payout_bank where party_id = shop)));
  perform test.eq('verifying closes its To do', (select count(*) from app.todo t join app.payout_bank b on t.source = 'payout_bank:' || b.id where b.party_id = shop and t.done_at is null), 0::bigint);
  perform test.eq('staff payouts count the verified bank as ready', (select x ->> 'account_ready' from jsonb_array_elements(app.door(fin, 'aal2', 'staff_read', 'shop_payouts', '{}')) x where x ->> 'reference' = 'ZJ-PW1'), 'true');

  -- verified: the next payout waits for an Admin approval, then goes once
  y2 := app.payout_queue(jsonb_build_object('party_id', shop, 'reference', 'ZJ-PW2', 'amount_cents', 15000, 'eligible_at', now() - interval '1 minute'));
  perform app.payouts_manual_todos(500);
  perform test.eq('verified: an approval To do, no hand To do', (select count(*) filter (where source = 'payout_approve:' || y2) || ':' || count(*) filter (where source = 'payout:' || y2) from app.todo), '1:0');
  perform test.eq('unapproved it is never claimed', app.payout_awx_claim(y2) ->> 'reason', 'Not approved');
  perform app.door(adm, 'aal2', 'admin_do', 'payout_desk_do', jsonb_build_object('what', 'approve', 'id', y2));
  perform test.ok('approved: due', (app.payout_awx_due() -> 'send') ? y2::text);
  r := app.payout_awx_claim(y2);
  perform test.eq('claimed once, with the verified account', r #>> '{bank,account_last4}', '4567');
  perform test.eq('a second run cannot claim it', app.payout_awx_claim(y2) ->> 'reason', 'Another run is sending it');
  perform test.eq('the transfer is recorded as sent', app.payout_awx_result(y2, '{"transfer_id":"tr_zil_1","status":"PROCESSING"}'), 'sent');

  -- the earlier one: approving retires its hand To do without recording a hand payment
  perform app.door(adm, 'aal2', 'admin_do', 'payout_desk_do', jsonb_build_object('what', 'approve', 'id', y1));
  perform test.eq('the hand To do is retired, the payout still waits', (select count(*) from app.todo where source = 'payout:' || y1 and done_at is null) || ':' || (select status || ':' || coalesce(transfer_id, '-') from app.payout where id = y1), '0:pending:-');

  -- no key: the switch goes off, the approved payout gets a hand To do, and on again it is never claimed while that is open
  perform app.payout_awx_no_key();
  perform test.eq('no key: the switch is off', app.door(adm, 'aal2', 'admin_read', 'payout_approvals', '{}') ->> 'on', 'false');
  perform app.payouts_manual_todos(500);
  perform test.eq('switched off: the approved payout gets its hand To do', (select count(*) from app.todo where source = 'payout:' || y1 and done_at is null), 1::bigint);
  perform app.door(adm, 'aal2', 'admin_do', 'payout_desk_do', '{"what":"switch","on":true}');
  perform test.eq('on again: never claimed while its hand To do is open', app.payout_awx_claim(y1) ->> 'reason', 'A hand payment To do is open for it');

  -- a new bank account takes the approval off payouts tied to the old one
  y1 := app.payout_queue(jsonb_build_object('party_id', shop, 'reference', 'ZJ-PW3', 'amount_cents', 900, 'eligible_at', now() + interval '1 day'));
  perform app.door(adm, 'aal2', 'admin_do', 'payout_desk_do', jsonb_build_object('what', 'approve', 'id', y1));
  perform app.shop_bank_save(own, '{"account_holder":"Bea Bank","institution_no":"010","transit_no":"54321","account_no":"v1.ccc.ddd","account_last4":"9876"}');
  perform test.ok('a new bank account clears the old approval', (select approved_at is null and bank_id is null from app.payout where id = y1));
end $$;
select test.throws('a browser role cannot read the bank table', $$set local role anon; select count(*) from app.payout_bank$$, 'permission denied');
select test.throws('the server role cannot read the bank table either', $$set local role service_role; select count(*) from app.payout_bank$$, 'permission denied');
