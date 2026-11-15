select test.suite('16 quality check and claims');
do $$
declare
  pid uuid := (select id from zil.products where sanmar_style = 'DT6000');
  adm uuid := test.mk_staff('Ada Claim', 'admin'); pro uuid := test.mk_staff('Pia Claim', 'production'); sup uuid := test.mk_staff('Sue Claim', 'support');
  sal uuid := test.mk_staff('Sal Claim', 'sales'); fin uuid := test.mk_staff('Fay Claim', 'finance');
  shop uuid; prov uuid; member uuid; buyer uuid; other uuid; o jsonb; oid uuid; onum text; j zil.fulfilment_jobs; rj zil.fulfilment_jobs; r jsonb; c zil.order_claims; v_items jsonb; v_addr jsonb;
begin
  v_addr := '{"line1":"5 Test Ave","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb;
  v_items := jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Black', 'sizes', '{"M":6,"L":6}'::jsonb, 'quantity', 12, 'print_method', 'dtg', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 18000));

  r := app.door(adm, 'aal2', 'admin_do', 'print_shop_save', jsonb_build_object('slug', 'qc-press', 'name', 'QC Press', 'email', 'qc@example.test', 'capabilities', jsonb_build_array('dtg'),
    'address', '{"line1":"2 Shop St","city":"Hamilton","province":"ON","postal_code":"L8P 1A1"}'::jsonb, 'rates', jsonb_build_array(jsonb_build_object('method', 'dtg', 'unit_cents', 500))));
  shop := (r ->> 'id')::uuid;
  update zil.print_shops set agreement_signed_at = now(), status = 'active' where id = shop;
  insert into zil.print_shop_members (shop_id, email, role) values (shop, 'qc@example.test', 'owner') on conflict do nothing;
  insert into zil.customers (email, name) values ('qc@example.test', 'Quin Press') on conflict (email) do nothing;
  select id into member from zil.customers where email = 'qc@example.test';
  prov := (app.door(adm, 'aal2', 'admin_do', 'provider_save', '{"code":"qc-blanks","name":"QC Blanks","order_email":"po@qcblanks.example.test","lead_days":2}') ->> 'id')::uuid;
  perform app.skus_import(prov, jsonb_build_array(jsonb_build_object('style', 'DT6000', 'color', 'Black', 'size', 'M', 'cost_cents', '400', 'stock', '100'),
    jsonb_build_object('style', 'DT6000', 'color', 'Black', 'size', 'L', 'cost_cents', '410', 'stock', '100')));

  o := app.order_create(jsonb_build_object('name', 'Kim Claim', 'email', 'kim@example.test', 'speed_tier', 'standard', 'shipping_address', v_addr, 'items', v_items));
  oid := (o ->> 'id')::uuid; onum := (select number from zil.orders where id = oid);
  insert into zil.customers (email, name) values ('kim@example.test', 'Kim Claim') on conflict (email) do nothing;
  select id into buyer from zil.customers where email = 'kim@example.test';
  update zil.orders set customer_id = buyer where id = oid;
  insert into zil.customers (email, name) values ('nope@example.test', 'Nia Nope') returning id into other;
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_qc_1', 'type', 'checkout.session.completed', 'reference', oid, 'amount_cents', (o ->> 'total_cents')::bigint));
  select * into j from zil.fulfilment_jobs where order_id = oid;
  perform test.eq('the job goes to the shop', j.shop_id, shop);
  update zil.settings set value = value || '{"required_before_production": false}' where key = 'proof';
  perform app.order_status_set(oid, 'in_production', pro);
  perform app.shop_job_act(member, j.id, 'blanks_received');
  perform app.shop_job_act(member, j.id, 'printing');

  -- the quality check: the refusal names the missing photo, then the unticked check
  perform test.throws('printed needs the photos and names them', format('select app.shop_job_act(%L, %L, ''printed'')', member, j.id), 'a photo of one whole piece, laid flat, a close-up of the print');
  perform test.throws('a photo off the list is refused', format('select app.shop_qc_add(%L, %L, ''selfie'', %L, ''image/png'')', member, j.id, 'qc/2026/11/' || gen_random_uuid() || '.png'), 'not on the quality check list');
  perform test.throws('another person cannot add a photo', format('select app.shop_qc_add(%L, %L, ''full_piece'', %L, ''image/png'')', other, j.id, 'qc/2026/11/' || gen_random_uuid() || '.png'), 'not in your list');
  perform app.shop_qc_add(member, j.id, 'full_piece', 'qc/2026/11/' || gen_random_uuid() || '.jpg', 'image/jpeg');
  perform test.throws('one photo still missing is named alone', format('select app.shop_job_act(%L, %L, ''printed'')', member, j.id), 'Add the quality check photo first: a close-up of the print.');
  perform app.shop_qc_add(member, j.id, 'print_closeup', 'qc/2026/11/' || gen_random_uuid() || '.jpg', 'image/jpeg');
  perform test.throws('the checks must be ticked', format('select app.shop_job_act(%L, %L, ''printed'', ''{"checks":["matches_proof","placement"]}'')', member, j.id), 'the ink or thread colours match, the count by size matches the job');
  perform app.shop_job_act(member, j.id, 'printed', '{"checks":["matches_proof","placement","colours","count"]}');
  perform test.ok('the check is recorded on the job', (select qc_checked_at is not null and qc_checks ? 'count' from zil.fulfilment_jobs where id = j.id));
  perform test.throws('shipped needs the packed photo', format('select app.shop_job_act(%L, %L, ''shipped'', ''{"carrier":"UPS","tracking":"1ZQC"}'')', member, j.id), 'packed, with the shipping label on');
  perform test.throws('a stored key outside the photo folder is refused', format('insert into zil.job_qc_photos (job_id, shot, storage_key, content_type, actor) values (%L, ''packed'', ''designs/x.png'', ''image/png'', ''shop'')', j.id), 'check');
  perform app.shop_qc_add(member, j.id, 'packed', 'qc/2026/11/' || gen_random_uuid() || '.png', 'image/png');
  perform app.shop_job_act(member, j.id, 'shipped', '{"carrier":"UPS","tracking":"1ZQC"}');
  perform test.eq('the shop sees its three photos', (select count(*) from jsonb_array_elements(app.shop_job(member, j.id) #> '{qc,shots}') x where x ->> 'photo_id' is not null), 3::bigint);
  perform test.ok('staff read a quality check photo', app.door(pro, 'aal2', 'staff_read', 'qc_photo', jsonb_build_object('id', (select id from zil.job_qc_photos where job_id = j.id and shot = 'packed'))) ->> 'storage_key' like 'qc/%');
  perform app.shop_job_act(member, j.id, 'delivered');
  perform test.eq('the shop is told the job was delivered', (select count(*) from zil.email_jobs where template = 'shop_job_delivered' and to_address = 'qc@example.test'), 1::bigint);
  perform test.eq('and sees it in its updates', (select count(*) from zil.customer_notice where customer_id = member and template = 'shop_job_delivered'), 1::bigint);
  perform test.throws('a closed job takes no more photos', format('select app.shop_qc_add(%L, %L, ''packed'', %L, ''image/png'')', member, j.id, 'qc/2026/11/' || gen_random_uuid() || '.png'), 'closed');


  -- a customer reports a problem
  perform test.throws('only the order''s customer can report', format('select app.customer_claim_submit(%L, %L, ''{"kind":"misprint","note":"The print is crooked on two"}'')', other, onum), 'not in your account');
  perform test.throws('a misprint needs a photo', format('select app.customer_claim_submit(%L, %L, ''{"kind":"misprint","note":"The print is crooked on two"}'')', buyer, onum), 'Add a photo');
  perform test.throws('a report needs words', format('select app.customer_claim_submit(%L, %L, ''{"kind":"other","note":"bad"}'')', buyer, onum), 'sentence or two');
  perform test.throws('more pieces than ordered are refused', format('select app.customer_claim_submit(%L, %L, ''{"kind":"missing","note":"Most of the box was missing","sizes":{"M":50}}'')', buyer, onum), 'more pieces');
  r := app.customer_claim_submit(buyer, onum, jsonb_build_object('kind', 'misprint', 'note', 'Two medium shirts have the print crooked.', 'sizes', '{"M":2,"XL":0}'::jsonb,
         'photos', jsonb_build_array(jsonb_build_object('key', 'claims/2026/11/' || gen_random_uuid() || '.jpg', 'content_type', 'image/jpeg'))));
  select * into c from zil.order_claims where number = r ->> 'number';
  perform test.eq('the claim keeps the reported pieces', c.pieces, 2);
  perform test.eq('only sizes with pieces are kept', c.sizes, '{"M":2}'::jsonb);
  perform test.eq('the claim points at the job', c.job_id, j.id);
  perform test.eq('the customer is emailed', (select count(*) from zil.email_jobs where template = 'customer_claim_received' and to_address = 'kim@example.test'), 1::bigint);
  perform test.eq('and sees it in the account updates', (select count(*) from zil.customer_notice where customer_id = buyer and template = 'customer_claim_received'), 1::bigint);
  perform test.eq('support gets a To-do', (select count(*) from app.todo where source = 'claim:' || c.id and role = 'support' and done_at is null), 1::bigint);
  perform test.ok('support is alerted', exists (select 1 from app.alert where staff_id = sup and code = 'claim_new'));
  perform test.ok('the team inbox is emailed', exists (select 1 from zil.email_jobs where template = 'staff_claim_new'));
  perform test.throws('one open report per order', format('select app.customer_claim_submit(%L, %L, ''{"kind":"other","note":"Another thing went wrong here"}'')', buyer, onum), 'already has an open report');
  perform test.eq('the customer sees the report on the order', jsonb_array_length(app.customer_claims(buyer, onum)), 1);
  perform test.eq('another person sees none', jsonb_array_length(app.customer_claims(other, onum)), 0);

  -- staff decide: sales and finance cannot, support can; a reprint at the shop's cost
  perform test.ok('every staff role reads the claim', app.door(sal, 'aal2', 'staff_read', 'claim', jsonb_build_object('id', c.id)) ->> 'number' = c.number);
  perform test.throws('sales cannot decide a claim', format('select app.door(%L, ''aal2'', ''staff_do'', ''claim_act'', %L)', sal, jsonb_build_object('id', c.id, 'do', 'reprint', 'fault', 'shop')), 'Support, Production and Admin');
  perform test.throws('a reprint needs the fault', format('select app.door(%L, ''aal2'', ''staff_do'', ''claim_act'', %L)', sup, jsonb_build_object('id', c.id, 'do', 'reprint')), 'whose fault');
  r := app.door(sup, 'aal2', 'staff_do', 'claim_act', jsonb_build_object('id', c.id, 'do', 'reprint', 'fault', 'shop'));
  select * into rj from zil.fulfilment_jobs where id = (r ->> 'reprint_job_id')::uuid;
  perform test.eq('the reprint goes to the same shop', rj.shop_id, shop);
  perform test.eq('it reprints only the reported pieces', rj.quantity, 2);
  perform test.eq('the shop at fault is paid nothing for it', rj.payout_cents, 0::bigint);
  perform test.eq('the blanks for the reported sizes are ordered', rj.blanks_cost_cents, 800::bigint);
  perform test.eq('the shop is charged the blanks at cost', (select shop_charge_cents from zil.order_claims where id = c.id), 800::bigint);
  perform test.eq('the original job is still the first of the line', (select count(*) from zil.fulfilment_jobs where order_item_id = j.order_item_id and reprint_of is null), 1::bigint);
  perform test.ok('the purchase order went out', exists (select 1 from zil.blank_purchase_orders where job_id = rj.id and status = 'sent'));
  perform test.eq('the shop is emailed the reprint', (select count(*) from zil.email_jobs where template = 'shop_reprint_new' and to_address = 'qc@example.test'), 1::bigint);
  perform test.eq('the customer hears of the reprint', (select count(*) from zil.email_jobs where template = 'customer_claim_reprint' and to_address = 'kim@example.test'), 1::bigint);
  perform test.eq('the claim To-do is done', (select count(*) from app.todo where source = 'claim:' || c.id and done_at is null), 0::bigint);
  perform test.throws('a decided claim is not decided again', format('select app.door(%L, ''aal2'', ''staff_do'', ''claim_act'', %L)', sup, jsonb_build_object('id', c.id, 'do', 'decline', 'note', 'Changed our mind on this one')), 'already decided');
  perform test.ok('the shop gets the address for a reprint of a delivered order', app.shop_job(member, rj.id) #>> '{ship_to,city}' = 'Ottawa');
  perform test.ok('the shop sees it is a reprint', (app.shop_job(member, rj.id) ->> 'reprint')::boolean);

  -- the reprint is worked: printing is allowed on a delivered order, the QC gate applies, staff waive only with a reason
  perform app.door(pro, 'aal2', 'ops_do', 'fulfilment_act', jsonb_build_object('id', rj.id, 'do', 'step', 'to', 'blanks_received'));
  perform app.shop_job_act(member, rj.id, 'printing');
  perform test.throws('staff without a reason meet the same gate', format('select app.door(%L, ''aal2'', ''ops_do'', ''fulfilment_act'', %L)', pro, jsonb_build_object('id', rj.id, 'do', 'step', 'to', 'printed')), 'quality check photo');
  perform app.door(pro, 'aal2', 'ops_do', 'fulfilment_act', jsonb_build_object('id', rj.id, 'do', 'step', 'to', 'printed', 'waive', 'The shop sent the photos by email'));
  perform test.ok('the waiver is in the history', exists (select 1 from zil.fulfilment_events where job_id = rj.id and kind = 'qc_waived' and note like '%sent the photos by email%'));
  perform app.shop_qc_add(member, rj.id, 'packed', 'qc/2026/11/' || gen_random_uuid() || '.jpg', 'image/jpeg');
  perform app.shop_job_act(member, rj.id, 'shipped', '{"carrier":"UPS","tracking":"1ZRE"}');
  perform test.eq('the claim moves to reprint shipped', (select status from zil.order_claims where id = c.id), 'reprint_shipped');
  perform test.ok('the customer gets the tracking', exists (select 1 from zil.email_jobs where template = 'customer_claim_reprint_shipped' and vars ->> 'tracking' like '%1ZRE%'));
  perform test.eq('no payout is queued for a reprint at the shop''s cost', (select count(*) from app.payout where reference = rj.number), 0::bigint);
  perform app.shop_job_act(member, rj.id, 'delivered');
  perform test.eq('the claim is resolved when the reprint arrives', (select status from zil.order_claims where id = c.id), 'resolved');
  perform test.eq('the order stays delivered', (select status from zil.orders where id = oid), 'delivered');

  -- a second report: a refund is prepared for Finance, never sent from here
  r := app.customer_claim_submit(buyer, onum, '{"kind":"sizing","note":"The large shirts run very small for us."}');
  select * into c from zil.order_claims where number = r ->> 'number';
  perform test.throws('a refund cannot pass what was paid', format('select app.door(%L, ''aal2'', ''staff_do'', ''claim_act'', %L)', adm, jsonb_build_object('id', c.id, 'do', 'refund', 'fault', 'zillions', 'amount_cents', 99999999)), 'left to refund');
  perform app.door(adm, 'aal2', 'staff_do', 'claim_act', jsonb_build_object('id', c.id, 'do', 'refund', 'fault', 'zillions', 'amount_cents', 3000));
  perform test.eq('the claim waits for the refund', (select status from zil.order_claims where id = c.id), 'refund_pending');
  perform test.eq('finance gets a To-do to refund', (select count(*) from app.todo where source = 'claim_refund:' || c.id and role = 'finance' and done_at is null), 1::bigint);
  perform test.eq('the customer is told', (select count(*) from zil.email_jobs where template = 'customer_claim_refund'), 1::bigint);
  update zil.orders set refunded_cents = refunded_cents + 3000 where id = oid;
  perform test.eq('the recorded refund resolves the claim', (select status from zil.order_claims where id = c.id), 'resolved');
  perform test.eq('and closes the Finance To-do', (select count(*) from app.todo where source = 'claim_refund:' || c.id and done_at is null), 0::bigint);

  -- a third: declined with a reason the customer reads
  r := app.customer_claim_submit(buyer, onum, '{"kind":"other","note":"We changed our minds on the colour."}');
  select * into c from zil.order_claims where number = r ->> 'number';
  perform test.throws('a decline needs a reason', format('select app.door(%L, ''aal2'', ''staff_do'', ''claim_act'', %L)', sup, jsonb_build_object('id', c.id, 'do', 'decline', 'note', 'no')), 'reason');
  perform app.door(sup, 'aal2', 'staff_do', 'claim_act', jsonb_build_object('id', c.id, 'do', 'decline', 'note', 'The colour matches the proof you approved, so we cannot reprint it.'));
  perform test.eq('the customer gets the answer', (select vars ->> 'resolution' from zil.email_jobs where template = 'customer_claim_declined'), 'The colour matches the proof you approved, so we cannot reprint it.');
  perform test.ok('the decision is audited', exists (select 1 from app.audit_log where action = 'claim.decline' and subject = c.id::text));

  -- late reports are refused
  update zil.fulfilment_jobs set delivered_at = now() - interval '40 days' where id = j.id;
  perform test.throws('reports close after the set days', format('select app.customer_claim_submit(%L, %L, ''{"kind":"other","note":"Found another problem today"}'')', buyer, onum), 'within 30 days');

  -- print shop applications: ask for more
  r := app.door(adm, 'aal2', 'admin_do', 'print_shop_save', jsonb_build_object('slug', 'ask-press', 'name', 'Ask Press', 'email', 'ask@example.test'));
  update zil.print_shops set status = 'applied' where id = (r ->> 'id')::uuid;
  perform test.throws('sales cannot ask an applicant', format('select app.door(%L, ''aal2'', ''admin_do'', ''print_shop_ask'', %L)', sal, jsonb_build_object('id', r ->> 'id', 'note', 'Send photos of your press')), 'administrators');
  perform app.door(adm, 'aal2', 'admin_do', 'print_shop_ask', jsonb_build_object('id', r ->> 'id', 'note', 'Please send two photos of recent work and your weekly capacity.'));
  perform test.eq('the applicant is emailed the question', (select count(*) from zil.email_jobs where template = 'shop_info_requested' and to_address = 'ask@example.test'), 1::bigint);
  perform test.ok('finance reads no claim action rights', (select count(*) from zil.order_claims) = 3);
  perform test.throws('finance cannot decide', format('select app.door(%L, ''aal2'', ''staff_do'', ''claim_act'', %L)', fin, jsonb_build_object('id', c.id, 'do', 'resolve')), 'Support, Production and Admin');
end $$;
