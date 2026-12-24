-- 0093 (REQ-112, REQ-103): the company in the customer lookup, payouts that prove themselves, a card payment that will not
-- open, a chat that waits, a new academy section. The kit's own SQL tests (30 to 37) check each rule in full; these check that
-- they hold on this business's tables.
select test.suite('kit 0.50');
do $$
declare
  adm uuid := test.mk_staff('Kia Admin', 'admin'); fin uuid := test.mk_staff('Kia Finance', 'finance'); sal uuid := test.mk_staff('Kia Sales', 'sales');
  o jsonb; r jsonb; v_num text; v_tot bigint; shop uuid := gen_random_uuid(); bank uuid; big uuid; small uuid; cid uuid; tok text; v_rid text;
begin
  -- the company of the newest quote request that names one
  o := app.order_create(jsonb_build_object('name', 'Cora Firm', 'email', 'k50-cora@example.test', 'shipping_address', '{"line1":"1 Test St","city":"Toronto","province":"ON","postal_code":"M5V 2T6"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', (select id from zil.products order by id limit 1), 'color', 'Black', 'sizes', '{"M":10}'::jsonb, 'quantity', 10, 'print_method', 'screen_print', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 500, 'unit_cents', 1300, 'setup_cents', 10000, 'line_total_cents', 23000))));
  select number, total_cents, customer_id into v_num, v_tot, cid from zil.orders where id = (o ->> 'id')::uuid;
  perform test.eq('no company named yet', app.internal_customer_lookup('k50-cora@example.test') -> 0 ->> 'company', null);
  insert into app.lead (kind, name, email, customer_id, detail, created_at) values
    ('quote', 'Cora Firm', 'k50-cora@example.test', cid, '{"company": "Old Co"}', now() - interval '2 days'), ('quote', 'Cora Firm', 'k50-cora@example.test', cid, '{"company": " Cora Prints Inc "}', now() - interval '1 day'),
    ('quote', 'Cora Firm', 'k50-cora@example.test', cid, '{"company": " "}', now());
  perform test.eq('the company comes from the newest quote request that names one', (select app.internal_customer_json(c) ->> 'company' from zil.customers c where c.id = cid), 'Cora Prints Inc');

  -- a refused card payment: one alert to Admins and Finance, one To do, closed when the order is paid
  r := app.card_payment_refused(jsonb_build_object('key', v_num, 'reference', v_num, 'what', 'Zillions order ' || v_num, 'reason', '400 test', 'url', '/staff/orders'));
  perform test.eq('the first refusal alerts', r ->> 'alerted', 'true');
  perform test.eq('told to the Admin and Finance, not to Sales', (select string_agg(s.role, ',' order by s.role) from app.alert a join app.staff s on s.id = a.staff_id where a.code = 'card_payment_refused' and s.id in (adm, fin, sal)), 'admin,finance');
  perform test.eq('again within 30 minutes is quiet', app.card_payment_refused(jsonb_build_object('key', v_num, 'reference', v_num, 'reason', 'x')) ->> 'alerted', 'false');
  perform test.eq('one To do is open', (select count(*) from app.todo where source = 'card_refused:' || v_num and done_at is null), 1::bigint);
  perform app.stripe_event_apply(jsonb_build_object('id', 'k50:' || v_num, 'type', 'payment_intent.succeeded', 'payment_intent', 'int_k50', 'reference', o ->> 'id', 'amount_cents', v_tot));
  perform test.eq('the paid order closes it', (select count(*) from app.todo where source = 'card_refused:' || v_num and done_at is null), 0::bigint);

  -- payouts: what fits goes, the rest waits with one To do; a failed transfer goes again under a new request id
  insert into app.payout_bank (party_id, account_holder, institution_no, transit_no, account_no, account_last4, is_current, verified_at, verified_by) values (shop, 'Kit Shop', '004', '12345', 'v1.a.b', '4567', true, now(), adm) returning id into bank;
  update app.payout_switch set on_ = true where one;
  insert into app.payout (party_id, reference, amount_cents, eligible_at, approved_at, approved_by, bank_id) values (shop, 'ZJ-K50A', 90000, now() - interval '2 hours', now(), adm, bank) returning id into big;
  insert into app.payout (party_id, reference, amount_cents, eligible_at, approved_at, approved_by, bank_id) values (shop, 'ZJ-K50B', 1000, now() - interval '1 hour', now(), adm, bank) returning id into small;
  r := app.payout_awx_fit(jsonb_build_object('ids', jsonb_build_array(big, small), 'available_cents', 5000));
  perform test.eq('the small payout goes, the large one waits', r -> 'send' = jsonb_build_array(small) and (r ->> 'waiting_cents')::int = 90000, true);
  perform test.eq('one To do asks for the money', (select title from app.todo where source = 'payout_wallet' and done_at is null), 'Add $860.00 CAD to the Airwallex wallet: 1 approved payout waits. Then it goes by itself.');
  perform app.payout_awx_fit('{"ids": []}');
  perform test.eq('nothing waits: it closes', (select count(*) from app.todo where source = 'payout_wallet' and done_at is null), 0::bigint);
  r := app.payout_awx_claim(small); v_rid := r ->> 'request_id';
  perform test.eq('a first try is not looked up', r ->> 'recover', 'false');
  perform app.payout_awx_result(small, '{"transfer_id": "tr_k50", "status": "PROCESSING"}');
  perform app.payout_awx_result(small, '{"status": "FAILED"}');
  update app.payout set status = 'pending', approved_at = now(), approved_by = adm, bank_id = bank where id = small;
  perform test.eq('a transfer that failed goes again under a new request id', app.payout_awx_claim(small) ->> 'request_id', v_rid || '_1');
  -- the answer was lost and the switch went off: never asked for by hand, and it is told
  update app.payout set status = 'pending', claimed_at = null where id = small;
  update app.payout_switch set on_ = false where one;
  perform app.payouts_manual_todos(500);
  perform test.eq('a tried payout is not paid by hand', (select count(*) from app.todo where source = 'payout:' || small), 0::bigint);
  perform test.eq('one To do about it is open, never two', (select count(*) from app.todo where source like 'payout_failed:' || small || ':%' and done_at is null), 1::bigint);
  update app.payout set status = 'canceled' where id in (big, small);
  perform test.eq('a canceled payout has no open To do', (select count(*) from app.todo where source ~ (big || '|' || small) and done_at is null), 0::bigint);
  update app.payout_switch set on_ = true where one;

  -- a chat that waits
  tok := app.chat_open('{"vid": "00000000-0000-4000-8000-0000005000e1", "page": "/"}') ->> 'token';
  perform app.chat_handoff(tok, 'asked for a person');
  perform test.eq('a waiting chat takes known facts only', app.chat_visitor_message(tok, 'What does shipping cost?') ->> 'facts_only', 'true');
  perform test.ok('the known answer is kept', app.chat_ai_reply(tok, '{"body": "Shipping is shown at checkout.", "facts_only": true}') ->> 'id' is not null);
  perform test.eq('and the chat still waits', (select status from app.chat_conversation where token = tok), 'waiting');
  perform test.eq('no person has answered in the reply watch', (select replied_at is null from app.reply_event e join app.chat_conversation c on e.ref = c.id::text where e.channel = 'chat' and c.token = tok), true);
end $$;

-- a new academy section does not lock a person who had finished
do $$
declare s uuid := test.mk_staff('Kia Done', 'production'); v_got text; v_old boolean := (select gate from app.learn_setting);
begin
  insert into app.academy_attempt (staff_id, section_id, correct, total, score_bps, passed)
    select distinct s, ps.section_id, 5, 5, 10000, true from app.academy_path p join app.academy_path_section ps on ps.path_code = p.code where 'production' = any (p.roles);
  perform test.ok('production has an academy path', found);
  update app.learn_setting set gate = true;
  perform test.eq('finished: the portal is open', app.learn_gate(s) ->> 'blocked', 'false');
  begin   -- the real academy comes back after this check
    perform app.learn_seed(jsonb_build_object('academy', jsonb_build_object(
      'paths', '[{"code": "k50", "title": "K50", "roles": ["production"], "sections": ["k50-new"]}]'::jsonb,
      'sections', jsonb_build_array(jsonb_build_object('slug', 'k50-new', 'title', 'New', 'lessons', '[]'::jsonb, 'questions',
        (select jsonb_agg(jsonb_build_object('prompt', 'Question ' || i, 'options', '["Right", "Wrong"]'::jsonb, 'answer', 0)) from generate_series(1, 5) i))))));
    v_got := concat_ws(' ', app.learn_gate(s) ->> 'blocked', (select count(*) from app.academy_excused where staff_id = s));
    raise exception 'undo' using errcode = 'U0001';
  exception when sqlstate 'U0001' then null;
  end;
  perform test.eq('a new section keeps it open', v_got, 'false 1');
  update app.learn_setting set gate = v_old;
end $$;
select test.throws('a browser role cannot raise the card alert', $$set local role anon; select app.card_payment_refused('{"key": "x"}')$$, 'permission denied');
