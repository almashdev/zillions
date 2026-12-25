select test.suite('10 proofs and documents');
do $$
declare
  pid uuid := (select id from zil.products where 'screen_print' = any (available_methods) order by name limit 1);
  pro uuid := test.mk_staff('Prue Proofs', 'production'); fin uuid := test.mk_staff('Fenna Proofs', 'finance'); sal uuid := test.mk_staff('Solly Proofs', 'sales');
  o jsonb; oid uuid; otok text; r jsonb; f1 uuid; f2 uuid; q1 uuid; q2 uuid; q3 uuid; tok1 text := 'proof-token-one-aaaaaaaaaaaaaaaaaaaaaa'; tok2 text := 'proof-token-two-bbbbbbbbbbbbbbbbbbbbbb';
  tok3 text := 'proof-token-three-cccccccccccccccccccc'; csha text := repeat('c', 64); v_proof jsonb;
begin
  o := app.order_create(jsonb_build_object('name', 'Pam Proof', 'email', 'pam@example.test', 'speed_tier', 'standard',
    'shipping_address', '{"line1":"3 Test Ave","city":"Ottawa","province":"ON","postal_code":"K1A 0B1"}'::jsonb,
    'items', jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Navy', 'sizes', '{"M":24}'::jsonb, 'quantity', 24, 'print_method', 'screen_print', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 450, 'unit_cents', 1250, 'setup_cents', 10000, 'line_total_cents', 40000))));
  oid := (o ->> 'id')::uuid; otok := o ->> 'token';
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_proof_1', 'type', 'checkout.session.completed', 'reference', oid, 'amount_cents', (o ->> 'total_cents')::bigint));
  v_proof := jsonb_build_object('order_id', oid, 'storage_key', 'proofs/2026/11/11111111-1111-4111-8111-111111111111.png', 'sha256', repeat('a', 64), 'bytes', 1200, 'content_type', 'image/png', 'filename', 'proof-1.png', 'note', 'Logo 10 cm wide.');

  -- who may add a proof, and what
  perform test.throws('finance cannot send a proof', format('select app.door(%L, ''aal2'', ''staff_do'', ''proof_add'', %L)', fin, v_proof), 'Production, Sales, Support and Admin');
  perform test.throws('a key the server did not make is refused', format('select app.door(%L, ''aal2'', ''staff_do'', ''proof_add'', %L)', pro, v_proof || '{"storage_key": "designs/../x.png"}'), 'PNG, JPEG or PDF');
  perform test.throws('an SVG proof is refused', format('select app.door(%L, ''aal2'', ''staff_do'', ''proof_add'', %L)', pro, v_proof || '{"content_type": "image/svg+xml"}'), 'PNG, JPEG or PDF');
  perform test.throws('production cannot start before the proof is approved', format('select app.order_status_set(%L, %L, %L)', oid, 'in_production', pro), 'approve it before production');

  r := app.door(pro, 'aal2', 'staff_do', 'proof_add', v_proof); f1 := (r ->> 'id')::uuid;
  perform test.eq('the first proof is version 1', (r ->> 'version')::int, 1);
  perform test.eq('the proof file is in the document store for the order', (select count(*) from app.document where subject = 'order:' || oid and kind = 'proof'), 1::bigint);
  perform test.ok('the approval text gets the file fingerprint and the items', r #>> '{fields,proof_sha256}' = repeat('a', 64) and r #>> '{fields,items}' like '24 x % (Navy), screen printing');
  perform test.eq('the signer is the customer', r ->> 'signer_email', 'pam@example.test');
  q1 := app.sign_request_create(pro, jsonb_build_object('token_sha256', app.sha256_hex(tok1), 'kind', 'artwork_approval', 'subject', 'order:' || oid, 'party_id', o ->> 'customer_id',
    'signer_name', 'Pam Proof', 'signer_email', 'pam@example.test', 'fields', r -> 'fields', 'content_sha256', csha));
  perform test.throws('a link with another token is refused', format('select app.door(%L, ''aal2'', ''staff_do'', ''proof_send'', %L)', pro, jsonb_build_object('id', f1, 'sign_request_id', q1, 'token', 'wrong-token-xxxxxxxxxxxxxxxxxxxx')), 'does not belong');
  perform app.door(pro, 'aal2', 'staff_do', 'proof_send', jsonb_build_object('id', f1, 'sign_request_id', q1, 'token', tok1));
  perform test.eq('the proof is sent', (select status from zil.order_proofs where id = f1), 'sent');
  perform test.eq('the customer is emailed the sign link', (select count(*) from zil.email_jobs where template = 'customer_proof_ready' and to_address = 'pam@example.test' and vars ->> 'sign_token' = tok1), 1::bigint);
  perform test.eq('the sign page finds the proof file', app.proof_for_sign(app.sha256_hex(tok1)) ->> 'storage_key', v_proof ->> 'storage_key');
  perform test.eq('the customer sees the open proof on the order page', app.order_proofs_public(otok) -> 0 ->> 'status', 'sent');
  perform test.ok('without staff fields', not ((app.order_proofs_public(otok) -> 0) ? 'created_by_name'));

  -- changes asked
  perform test.throws('changes need words', format('select app.proof_request_changes(%L, %L)', app.sha256_hex(tok1), ''), 'what to change');
  perform app.proof_request_changes(app.sha256_hex(tok1), 'Make the logo bigger, please.');
  perform test.eq('the proof waits for changes', (select status from zil.order_proofs where id = f1), 'changes');
  perform test.eq('the link is closed', (select status from app.sign_request where id = q1), 'declined');
  perform test.eq('staff are emailed the changes', (select vars ->> 'changes' from zil.email_jobs where template = 'staff_proof_changes'), 'Make the logo bigger, please.');
  perform test.eq('the maker gets an alert', (select count(*) from app.alert where staff_id = pro and code = 'proof_changes'), 1::bigint);
  perform test.throws('a closed link cannot ask again', format('select app.proof_request_changes(%L, %L)', app.sha256_hex(tok1), 'Again'), 'not waiting');

  -- a new proof, then a fresh link from the order page, then the signature
  r := app.door(sal, 'aal2', 'staff_do', 'proof_add', v_proof || '{"storage_key": "proofs/2026/11/22222222-2222-4222-8222-222222222222.pdf", "content_type": "application/pdf", "sha256": "bbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbbb"}');
  f2 := (r ->> 'id')::uuid;
  perform test.eq('the next proof is version 2', (r ->> 'version')::int, 2);
  perform test.eq('the earlier proof is replaced', (select status from zil.order_proofs where id = f1), 'replaced');
  q2 := app.sign_request_create(sal, jsonb_build_object('token_sha256', app.sha256_hex(tok2), 'kind', 'artwork_approval', 'subject', 'order:' || oid, 'signer_name', 'Pam Proof', 'signer_email', 'pam@example.test', 'fields', r -> 'fields', 'content_sha256', csha));
  perform app.door(sal, 'aal2', 'staff_do', 'proof_send', jsonb_build_object('id', f2, 'sign_request_id', q2, 'token', tok2));
  perform test.eq('the order page offers the open proof', app.proof_open(otok) ->> 'id', f2::text);
  perform test.ok('another order token finds nothing', app.proof_open(repeat('0', 48)) is null);
  q3 := app.sign_request_create(null, jsonb_build_object('token_sha256', app.sha256_hex(tok3), 'kind', 'artwork_approval', 'subject', 'order:' || oid, 'signer_name', 'Pam Proof', 'signer_email', 'pam@example.test', 'fields', r -> 'fields', 'content_sha256', csha));
  perform test.throws('a staff link cannot be linked from the order page', format('select app.proof_relink(%L, %L, %L)', otok, f2, q2), 'does not belong');
  perform app.proof_relink(otok, f2, q3);
  perform test.eq('a fresh link closes the emailed one', (select status from app.sign_request where id = q2), 'void');
  perform test.throws('the wrong name does not sign', format('select app.sign_complete(%L, %L)', app.sha256_hex(tok3), jsonb_build_object('method', 'typed', 'signed_name', 'Someone Else', 'consent', true, 'consent_text', 'I agree to sign electronically.', 'content_sha256', csha)), 'Type your full name');
  perform app.sign_complete(app.sha256_hex(tok3), jsonb_build_object('method', 'typed', 'signed_name', 'pam proof', 'consent', true, 'consent_text', 'I agree to sign electronically.', 'content_sha256', csha, 'ip', '203.0.113.9'));
  perform test.eq('signing approves the proof', (select status from zil.order_proofs where id = f2), 'approved');
  perform test.eq('a paid order goes into production', (select status from zil.orders where id = oid), 'in_production');
  perform test.eq('staff are emailed the approval', (select count(*) from zil.email_jobs where template = 'staff_proof_approved' and vars ->> 'order_id' = oid::text), 1::bigint);
  perform test.eq('the signed copy is queued as a PDF job', (select count(*) from app.pdf_job where kind = 'signed_copy' and ref = q3::text), 1::bigint);
  perform test.ok('the signature chain holds', app.signature_chain_check() is null);
  perform test.throws('a signature cannot be changed', format('update app.signature set signed_name = %L where sign_request_id = %L', 'X', q3), 'cannot be changed');

  -- documents
  perform test.eq('staff see both proof files', jsonb_array_length(app.door(fin, 'aal2', 'staff_read', 'order', jsonb_build_object('id', oid)) -> 'documents'), 2);
  perform test.ok('staff read a file of the order', app.door(fin, 'aal2', 'staff_read', 'order_document', jsonb_build_object('order_id', oid, 'id', (r ->> 'document_id'))) ->> 'storage_key' like 'proofs/%');
  perform test.ok('the customer reads a file by the order token', app.order_document_by_token(otok, (r ->> 'document_id')::uuid) ->> 'content_type' = 'application/pdf');
  perform test.ok('not by another token', app.order_document_by_token(repeat('0', 48), (r ->> 'document_id')::uuid) is null);
  perform test.ok('nor a file of another order', app.order_document_file(gen_random_uuid(), (r ->> 'document_id')::uuid) is null);
  perform test.throws('a shipped order takes no proof', format('select app.order_status_set(%L, %L, %L); select app.door(%L, ''aal2'', ''staff_do'', ''proof_add'', %L)', oid, 'shipped', pro, pro, v_proof || '{"storage_key": "proofs/2026/11/33333333-3333-4333-8333-333333333333.png"}'), 'before an order ships');

  -- reminder
  update zil.order_proofs set status = 'sent', sent_at = now() - interval '3 days', reminded_at = null where id = f1;
  perform test.eq('a proof with no answer gets one reminder', (app.proofs_tick() ->> 'reminded')::int, 1);
  perform test.eq('and only one', (app.proofs_tick() ->> 'reminded')::int, 0);
  perform test.ok('the artwork approval text is published', app.agreement_current('artwork_approval') ->> 'body' like '%{{proof_sha256}}%');
end $$;
