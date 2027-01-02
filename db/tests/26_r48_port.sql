select test.suite('26 r48 port');
-- Every template of the email catalogue, one per line (tests/unit/r48-port.test.ts fails when this list and
-- emails/templates.ts differ). Each must belong to a topic of the notification choices.
create temp table catalogue (template text primary key);
insert into catalogue values
  ('customer_message_received'), ('customer_finish_request'), ('customer_request_declined'), ('customer_request_needs_info'), ('customer_payment_due'), ('customer_invoice'), ('customer_invoice_reminder'), ('customer_invoice_payment'), ('customer_invoice_changed'), ('customer_etransfer_declined'), ('customer_payment_corrected'), ('customer_payment_extra'), ('customer_payment_refunded'), ('shop_charge_added'), ('shop_charge_paid'), ('shop_charge_late'), ('shop_charge_void'), ('shop_agreement_new'), ('shop_fee_change'), ('shop_document_asked'), ('shop_document_approved'), ('shop_document_returned'), ('shop_document_ending'), ('shop_recruit'), ('meeting_invite'), ('meeting_confirmed'), ('meeting_reminder'), ('meeting_cancelled'), ('staff_meeting_booked'), ('staff_meeting_cancelled'), ('customer_order_again'), ('staff_owed_digest'), ('shop_job_week'),
  ('account_sign_in_link'), ('account_email_confirm'), ('account_email_changed'), ('account_merge_confirm'), ('account_merged'), ('account_security_notice'), ('customer_account_created'), ('customer_continue_order'), ('customer_etransfer_steps'), ('customer_etransfer_reminder'), ('customer_cart_approved'), ('customer_cart_changes'), ('customer_request_received'), ('customer_payment_receipt'), ('customer_order_price_changed'), ('customer_order_change_asked'), ('customer_order_change_reminder'), ('customer_order_change_result'),
  ('customer_payment_failed'), ('customer_chat_reply'), ('customer_chat_waiting'), ('customer_message'), ('customer_order_confirmed'), ('customer_order_in_production'), ('customer_order_shipped'), ('customer_order_delivered'), ('customer_order_cancelled'),
  ('customer_order_refunded'), ('customer_game_code'), ('holiday_greeting'), ('customer_new_products'), ('customer_gift_card_pay'), ('customer_gift_card_paid'), ('customer_gift_card'), ('customer_quote_ready'), ('customer_quote_changed'), ('customer_quote_reminder'), ('customer_quote_expired'), ('customer_quote_withdrawn'),
  ('staff_quote_approved'), ('staff_quote_declined'), ('staff_quote_request_new'), ('staff_request_waiting'), ('customer_proof_ready'), ('customer_proof_reminder'), ('customer_proof_due'),
  ('staff_proof_approved'), ('staff_proof_changes'), ('staff_order_paid'), ('staff_payment_failed'), ('staff_site_alert'), ('staff_site_recovered'), ('staff_job_failed'),
  ('provider_purchase_order'), ('shop_approved'), ('shop_declined'), ('shop_activated'), ('shop_agreement_signed'), ('shop_job_new'), ('shop_blanks_shipped'), ('shop_job_ready'),
  ('shop_job_cancelled'), ('shop_job_changed'), ('shop_job_late'), ('shop_payout_queued'), ('shop_payout_sent'), ('customer_order_delayed'), ('staff_fulfilment_issue'), ('shop_store_domain_live'),
  ('shop_domain_on'), ('shop_domain_ending'), ('shop_domain_renewed'), ('shop_domain_included'), ('shop_domain_payment_failed'), ('shop_domain_last_days'), ('shop_domain_ended'), ('staff_shop_agreement_signed'), ('shop_job_delivered'),
  ('shop_reprint_new'), ('shop_info_requested'), ('shop_message'), ('customer_claim_received'), ('customer_claim_reprint'), ('customer_claim_reprint_shipped'), ('customer_claim_refund'),
  ('customer_claim_declined'), ('staff_claim_new'), ('shop_statement_ready'), ('staff_shop_statements_ready'), ('partner_welcome'), ('partner_commission_paid'),
  ('staff_company_statement_ready'), ('shop_referral_joined'), ('shop_referral_earned'), ('shop_referral_paid'), ('staff_shop_referral_due'), ('partner_channel_key'),
  ('investor_welcome'), ('investor_agreement'), ('investor_agreement_signed'), ('investor_investment_received'), ('investor_return_paid'), ('investor_year_statement'),
  ('staff_investment_signed'), ('staff_investor_returns_due'), ('staff_commissions_due'), ('customer_rewards_earned'), ('customer_rewards_tier_up'), ('customer_rewards_code'),
  ('customer_rewards_birthday'), ('customer_rewards_expiring'), ('staff_ledger_statement'), ('customer_rewards_referral'), ('staff_company_document_due'),
  ('account_alerts_stopped'), ('account_deleted'), ('account_terms_updated'), ('notify_digest'), ('staff_suspended'), ('staff_restore_requested'), ('staff_restored'), ('staff_agreement_signed'),
  ('staff_academy_reminder'), ('staff_social_plan_ready'), ('staff_dispute_due'), ('staff_digest'), ('customer_follow_up'), ('staff_fee_evidence_needed'), ('staff_text_line_paused'), ('shop_data_check'), ('customer_data_check'), ('customer_rewards_kit'), ('admin_digest'), ('applicant_application_received'),
  ('shop_step_reminder'), ('document_to_sign'), ('document_reminder'), ('document_signed'), ('document_withdrawn'), ('staff_document_signed');
select test.eq('every template belongs to a topic', (select string_agg(template, ', ') from catalogue c where (select topic from app.notify_class(c.template)) is null), null::text);
select test.ok('security, money and legal topics are locked', not exists (select 1 from zil.notify_topic where topic in ('security', 'money', 'legal', 'system') and not locked));
select test.ok('a receipt, a sign-in link and an agreement cannot be switched off',
  (select locked from app.notify_class('customer_payment_receipt')) and (select locked from app.notify_class('account_sign_in_link')) and (select locked from app.notify_class('shop_agreement_signed'))
  and (select locked from app.notify_class('investor_return_paid')) and (select locked from app.notify_class('staff_suspended')));

do $$
declare
  pid uuid := (select id from zil.products where sanmar_style = 'DT6000');
  adm uuid := test.mk_staff('Ada Port', 'admin'); sal uuid := test.mk_staff('Sal Port', 'sales'); sup uuid := test.mk_staff('Sue Port', 'support'); fin uuid := test.mk_staff('Fin Port', 'finance');
  o jsonb; oid uuid; cid uuid; r jsonb; v_items jsonb; v_tok text; v_n bigint; v_id uuid; v_id2 uuid; v_shop uuid; v_charge uuid; v_claim uuid; v_text uuid; v_bal integer;
  v_mail text := 'nora.port@example.test';
begin
  update app.staff set email = replace(email, ' ', '.'), created_at = now() - interval '30 days' where id in (adm, sal, sup, fin);
  v_items := jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Grey', 'sizes', '{"M":40}'::jsonb, 'quantity', 40, 'print_method', 'dtg', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 60000));
  o := app.order_create(jsonb_build_object('name', 'Nora Port', 'email', v_mail, 'phone', '+14165550142', 'speed_tier', 'standard', 'items', v_items,
    'shipping_address', '{"line1":"1 Port St","city":"Toronto","province":"ON","postal_code":"M5V 2T6"}'::jsonb));
  oid := (o ->> 'id')::uuid; cid := (select customer_id from zil.orders where id = oid);
  update zil.customers set phone = '+14165550142' where id = cid;

  -- ---------------------------------------------------------------- choices: the view, saving, enforcement
  r := app.customer_notify(cid);
  perform test.eq('a customer sees seven topics', jsonb_array_length(r -> 'topics'), 7);
  perform test.eq('everything is on at first', (select count(*) from jsonb_array_elements(r -> 'topics') t, jsonb_each_text(t -> 'on') e where e.value <> 'true'), 0::bigint);
  perform test.ok('a customer without a print shop has no shop choices', app.customer_notify(cid, 'shop') is null);
  -- orders email off, proofs text off, everything else on
  perform app.customer_notify(cid, 'customer', '{"cadence":"instant","quiet_on":"on","quiet_from":"21:00","quiet_until":"08:00","t_orders_push":"on","t_proofs_email":"on","t_proofs_push":"on","t_quotes_email":"on","t_quotes_push":"on","t_quotes_text":"on","t_rewards_email":"on","t_rewards_push":"on"}');
  perform test.ok('orders email is off', not app.notify_allows('customer_order_shipped', v_mail, 'email'));
  perform test.ok('a locked notice ignores the choice', app.notify_allows('customer_payment_receipt', v_mail, 'email'));
  perform test.ok('the security topic cannot be saved off', not exists (select 1 from zil.notify_pref where who = 'customer:' || v_mail and topic in ('security', 'money', 'legal')));
  perform test.ok('an email switched off is not queued', app.email_enqueue('customer_order_shipped', v_mail, jsonb_build_object('order_number', o ->> 'number', 'tracking', 'T1'), 'transactional', 'r48:ship:1') is null);
  perform test.ok('its update still shows in the account', exists (select 1 from zil.customer_notice where customer_id = cid and template = 'customer_order_shipped'));
  perform app.email_enqueue('customer_order_shipped', v_mail, jsonb_build_object('order_number', o ->> 'number', 'tracking', 'T1'), 'transactional', 'r48:ship:1');
  perform test.eq('and only once', (select count(*) from zil.customer_notice where customer_id = cid and template = 'customer_order_shipped'), 1::bigint);
  perform test.ok('a receipt is queued whatever the choice', app.email_enqueue('customer_payment_receipt', v_mail, jsonb_build_object('order_number', o ->> 'number', 'total', '$1'), 'transactional', 'r48:rcpt:1') is not null);
  perform test.throws('quiet hours must be times', format('select app.customer_notify(%L, ''customer'', ''{"quiet_from":"late"}'')', cid), 'quiet hours');
  perform test.throws('the pace is one of three', format('select app.customer_notify(%L, ''customer'', ''{"cadence":"hourly"}'')', cid), 'daily or weekly');

  -- the urgent text follows the text choice: proofs text is off, quotes text is on
  delete from zil.text_outbox where to_phone = '+14165550142';
  perform app.email_enqueue('customer_proof_ready', v_mail, jsonb_build_object('order_number', o ->> 'number', 'proof_version', '1'), 'transactional', 'r48:proof:1');
  perform test.eq('no text when the topic text is off', (select count(*) from zil.text_outbox where to_phone = '+14165550142'), 0::bigint);
  perform test.ok('the proof email still goes', exists (select 1 from zil.email_jobs where dedupe_key = 'r48:proof:1'));
  perform app.email_enqueue('customer_quote_reminder', v_mail, jsonb_build_object('quote_number', 'Q-1', 'expires', 'Friday', 'quote_token', 'abc'), 'transactional', 'r48:quote:1');
  select id into v_text from zil.text_outbox where to_phone = '+14165550142' and template = 'customer_quote_reminder';
  perform test.ok('a text when the topic text is on, with its fallback', v_text is not null and (select fallback ->> 'to' = v_mail from zil.text_outbox where id = v_text));

  -- the link: the same token every time, only its hash is kept, and it opens the same choices
  v_tok := app.notify_link_token('customer_order_shipped', v_mail);
  perform test.ok('the link token is 64 hex characters and stable', v_tok ~ '^[0-9a-f]{64}$' and v_tok = app.notify_token('customer', v_mail));
  perform test.ok('only the hash is stored', not exists (select 1 from zil.notify_token where token_sha256 = v_tok));
  perform test.eq('the link opens the person''s choices', app.notify_by_token(v_tok) #>> '{profile,cadence}', 'instant');
  perform test.ok('a wrong link opens nothing', app.notify_by_token(repeat('a', 64)) is null);
  perform test.ok('a provider email has no choices link', app.notify_link_token('provider_purchase_order', 'po@example.test') is null);

  -- ---------------------------------------------------------------- the digest
  perform app.notify_by_token(v_tok, '{"cadence":"daily","quiet_on":"on","quiet_from":"21:00","quiet_until":"08:00","t_orders_email":"on","t_proofs_email":"on","t_quotes_email":"on","t_rewards_email":"on","t_quotes_text":"on"}');
  v_id := app.email_enqueue('customer_order_in_production', v_mail, jsonb_build_object('order_number', o ->> 'number'), 'transactional', 'r48:prod:1');
  v_id2 := app.email_enqueue('customer_order_delivered', v_mail, jsonb_build_object('order_number', o ->> 'number'), 'transactional', 'r48:deliv:1');
  perform test.ok('on a digest the emails are held', (select count(*) = 2 from zil.email_jobs where id in (v_id, v_id2) and held_for = 'customer:' || v_mail));
  perform test.ok('a held email is not taken for sending', not exists (select 1 from jsonb_array_elements(app.email_jobs_take(100)) j where (j ->> 'id')::uuid in (v_id, v_id2)));
  perform app.email_enqueue('customer_proof_reminder', v_mail, jsonb_build_object('order_number', o ->> 'number'), 'transactional', 'r48:proofrem:1');
  perform test.ok('an urgent one goes at once', (select held_for is null from zil.email_jobs where dedupe_key = 'r48:proofrem:1'));
  perform app.email_enqueue('customer_order_confirmed', v_mail, jsonb_build_object('order_number', o ->> 'number'), 'transactional', 'r48:conf:1');
  perform test.ok('a locked one goes at once', (select held_for is null from zil.email_jobs where dedupe_key = 'r48:conf:1'));
  perform test.eq('no digest before 8 in the morning', app.notify_digest_job('2026-11-18 11:00+00') ->> 'digests', '0');
  perform test.eq('one digest after 8', app.notify_digest_job('2026-11-18 14:00+00') ->> 'digests', '1');
  perform test.eq('it names both emails', (select jsonb_array_length(vars -> 'items') from zil.email_jobs where template = 'notify_digest' and to_address = v_mail), 2);
  perform test.ok('the held emails are closed', (select count(*) = 2 from zil.email_jobs where id in (v_id, v_id2) and rendered_at is not null));
  perform app.email_enqueue('customer_order_delayed', v_mail, jsonb_build_object('order_number', o ->> 'number'), 'transactional', 'r48:delay:1');
  perform test.eq('one digest a day', app.notify_digest_job('2026-11-18 20:00+00') ->> 'digests', '0');
  perform app.notify_by_token(v_tok, '{"cadence":"instant","quiet_on":"on","quiet_from":"21:00","quiet_until":"08:00","t_orders_email":"on","t_proofs_email":"on","t_quotes_email":"on","t_rewards_email":"on","t_quotes_text":"on","t_proofs_text":"on"}');
  perform app.notify_digest_job('2026-11-18 20:05+00');
  perform test.ok('back to at once releases what was held', (select held_for is null and rendered_at is null from zil.email_jobs where dedupe_key = 'r48:delay:1'));

  -- quiet hours
  perform test.eq('quiet at 23:00 Toronto ends at 8 the next morning', app.quiet_end('customer:' || v_mail, '2026-11-18 04:00+00'), '2026-11-18 13:00+00'::timestamptz);
  perform test.ok('not quiet at noon', app.quiet_end('customer:' || v_mail, '2026-11-18 17:00+00') is null);

  -- ---------------------------------------------------------------- texts that cannot go
  perform app.text_result(v_text, 'failed', null, 'number unreachable');
  perform test.ok('a failed text is marked as fallen back (its email went by itself)', (select status = 'failed' and fell_back_at is not null from zil.text_outbox where id = v_text));
  perform test.eq('no second email when one went', (select count(*) from zil.email_jobs where template = 'customer_quote_reminder' and to_address = v_mail), 1::bigint);
  -- the email was switched off, the text fails: the email goes after all
  perform app.notify_by_token(v_tok, '{"cadence":"instant","quiet_on":"","t_orders_email":"on","t_proofs_email":"on","t_rewards_email":"on","t_quotes_text":"on","t_proofs_text":"on"}');
  perform app.email_enqueue('customer_quote_reminder', v_mail, jsonb_build_object('quote_number', 'Q-2', 'expires', 'Monday', 'quote_token', 'abd'), 'transactional', 'r48:quote:2');
  perform test.ok('quotes email off: nothing queued', not exists (select 1 from zil.email_jobs where dedupe_key = 'r48:quote:2'));
  select id into v_text from zil.text_outbox where to_phone = '+14165550142' and template = 'customer_quote_reminder' and status = 'queued';
  perform test.ok('quiet hours off: the text may go now', (select not_before is null from zil.text_outbox where id = v_text));
  perform app.text_result(v_text, 'failed', null, 'carrier refused');
  perform test.ok('the fallback email is queued', exists (select 1 from zil.email_jobs where dedupe_key = 'textfb:' || v_text and template = 'customer_quote_reminder' and vars ->> 'quote_number' = 'Q-2'));
  -- a late text is dropped
  insert into zil.text_outbox (to_phone, body, signer, about_kind, about_id, template, fallback, created_at) values ('+14165550142', 'Late text for the test', 'The team', 'customer', cid, 'customer_proof_ready',
    jsonb_build_object('to', v_mail, 'vars', '{}'::jsonb), now() - interval '13 hours') returning id into v_text;
  perform app.texts_take(10);
  perform test.eq('a text older than 12 hours is dropped', (select status from zil.text_outbox where id = v_text), 'dropped');
  -- out of credits: the line pauses, staff are told once, waiting automatic texts fall back
  insert into zil.text_outbox (to_phone, body, signer, about_kind, about_id, template) values ('+14165550142', 'First of two for the test', 'The team', 'customer', cid, 'customer_proof_ready') returning id into v_text;
  insert into zil.text_outbox (to_phone, body, signer, about_kind, about_id, template) values ('+14165550142', 'Second of two for the test', 'The team', 'customer', cid, 'customer_proof_ready') returning id into v_id;
  perform app.text_result(v_text, 'failed', null, 'Insufficient credits on the workspace');
  perform test.ok('the line is paused and Admin has an alert', exists (select 1 from zil.text_pause where until > now()) and exists (select 1 from app.alert where staff_id = adm and code = 'text_line_paused'));
  perform test.eq('nothing is taken while paused', jsonb_array_length(app.texts_take(10)), 0);
  perform test.eq('the waiting text failed over', (select status from zil.text_outbox where id = v_id), 'failed');
  delete from zil.text_pause where true;

  -- ---------------------------------------------------------------- phone alerts
  insert into zil.push_device (customer_id, platform, token, device) values (cid, 'ios', 'tok-r48-' || cid, 'Test phone');
  perform app.customer_notify(cid, 'customer', '{"cadence":"instant","quiet_on":"","t_orders_email":"on","t_proofs_email":"on","t_proofs_push":"on","t_quotes_email":"on","t_rewards_email":"on"}');
  delete from zil.push_outbox where device_id in (select id from zil.push_device where customer_id = cid);
  perform app.email_enqueue('customer_order_delivered', v_mail, jsonb_build_object('order_number', o ->> 'number'), 'transactional', 'r48:deliv:2');
  perform test.eq('no phone alert when the topic alert is off', (select count(*) from zil.push_outbox where device_id in (select id from zil.push_device where customer_id = cid)), 0::bigint);
  perform app.email_enqueue('customer_payment_receipt', v_mail, jsonb_build_object('order_number', o ->> 'number', 'total', '$2'), 'transactional', 'r48:rcpt:2');
  perform test.eq('a locked one alerts the phone', (select count(*) from zil.push_outbox where device_id in (select id from zil.push_device where customer_id = cid)), 1::bigint);
  perform app.push_result(jsonb_build_object('results', jsonb_build_array(jsonb_build_object('id', (select max(id) from zil.push_outbox where device_id in (select id from zil.push_device where customer_id = cid)), 'outcome', 'gone'))));
  perform test.ok('the last phone gone: the customer is told', exists (select 1 from zil.email_jobs where template = 'account_alerts_stopped' and to_address = v_mail)
    and exists (select 1 from zil.customer_notice where customer_id = cid and template = 'account_alerts_stopped'));

  -- ---------------------------------------------------------------- terms
  perform test.ok('version 1 asks nothing', app.customer_terms(cid) is null);
  perform test.throws('Sales cannot publish terms', format('select app.door(%L, ''aal2'', ''admin_do'', ''terms_publish'', %L)', sal, '{"audience":"customer","summary":"We changed the refund section."}'), 'administrators');
  perform test.throws('a summary is needed', format('select app.door(%L, ''aal2'', ''admin_do'', ''terms_publish'', %L)', adm, '{"audience":"customer","summary":"short"}'), 'what changed');
  update zil.customers set email_verified = true, created_at = now() - interval '1 day' where id = cid;
  r := app.door(adm, 'aal2', 'admin_do', 'terms_publish', '{"audience":"customer","summary":"We changed the refund section: reprints come first."}');
  perform test.eq('version 2 is published', r ->> 'version', '2');
  perform test.ok('the customer is emailed', exists (select 1 from zil.email_jobs where template = 'account_terms_updated' and to_address = v_mail));
  perform test.eq('the pop-up shows version 2', app.customer_terms(cid) ->> 'version', '2');
  perform test.ok('one click agrees', app.customer_terms(cid, '{"audience":"customer","version":2}') is null);
  perform test.ok('and it is logged', exists (select 1 from app.audit_log where action = 'terms_accept' and detail ->> 'version' = '2'));
  perform test.eq('Admin sees the count', (select (x ->> 'accepted')::integer from jsonb_array_elements(app.door(adm, 'aal2', 'admin_read', 'terms', '{}')) x where x ->> 'audience' = 'customer' and x ->> 'version' = '2'), 1);
  perform app.door(adm, 'aal2', 'admin_do', 'terms_publish', '{"audience":"staff","summary":"Staff rules: work chats are now part of onboarding."}');
  perform test.eq('staff see theirs', app.staff_terms(sal) ->> 'version', '2');
  perform test.ok('and agree', app.staff_terms(sal, '{"version":2}') is null);

  -- ---------------------------------------------------------------- staff access
  perform test.eq('a signed-in request marks the person seen', (app.staff_state(sal, 'sid-r48') ->> 'suspended'), 'false');
  perform test.ok('last seen is set', (select last_seen_at is not null from app.staff where id = sal));
  update app.staff set last_seen_at = now() - interval '6 days', created_at = now() - interval '30 days' where id in (sal, adm);
  update app.staff set last_seen_at = now() where id not in (sal, adm);
  perform app.staff_idle_job();
  perform test.ok('5 days away: Sales is suspended, the Admin never', (select suspended_at is not null from app.staff where id = sal) and (select suspended_at is null from app.staff where id = adm));
  perform test.ok('they are emailed and Admin has an alert', exists (select 1 from zil.email_jobs where template = 'staff_suspended' and to_address = (select email from app.staff where id = sal))
    and exists (select 1 from app.alert where staff_id = adm and code = 'staff_suspended'));
  perform test.throws('the door is closed to a suspended person', format('select app.door(%L, ''aal2'', ''staff_read'', ''whoami'', ''{}'')', sal), 'do not have access');
  perform test.throws('nor what they do from the hub', format('select app.internal_action(%L, %L)', '{"action":"todo.close","target":{"id":"x"}}', sal), 'do not have access');
  perform test.throws('nor in bug reports', format('select app.bug_reports_read(%L)', sal), 'Bug reports are for staff');
  perform test.eq('the session says suspended', app.staff_state(sal, 'sid-r48') ->> 'suspended', 'true');
  perform test.throws('a reason is needed to come back', format('select app.staff_restore_request(%L, '''')', sal), 'why you were away');
  perform app.staff_restore_request(sal, 'I was on leave last week.'); perform app.staff_restore_request(sal, 'I was on leave last week.');
  perform test.eq('one To do for Admin', (select count(*) from app.todo where source = 'restore:' || sal and done_at is null), 1::bigint);
  perform test.throws('Support cannot restore', format('select app.door(%L, ''aal2'', ''admin_do'', ''staff_access_do'', %L)', sup, jsonb_build_object('what', 'restore', 'id', sal)), 'administrators');
  perform app.door(adm, 'aal2', 'admin_do', 'staff_access_do', jsonb_build_object('what', 'restore', 'id', sal));
  perform test.ok('restored: the door opens, the To do is done, they are emailed', (app.door(sal, 'aal2', 'staff_read', 'whoami', '{}') ->> 'role') = 'sales'
    and not exists (select 1 from app.todo where source = 'restore:' || sal and done_at is null) and exists (select 1 from zil.email_jobs where template = 'staff_restored'));

  -- the staff agreement, before the academy and the work chats
  perform test.ok('not signed at first', not app.staff_agreement_signed(sal));
  perform test.ok('an employee does not get the non-compete part', position('Non-competition' in app.staff_agreement_view(sal) ->> 'body') = 0);
  perform app.door(adm, 'aal2', 'admin_do', 'staff_access_do', jsonb_build_object('what', 'contractor', 'id', sup, 'contractor', 'on'));
  perform test.ok('a contractor does', position('Non-competition' in app.staff_agreement_view(sup) ->> 'body') > 0);
  perform test.throws('the name must match', format('select app.staff_agreement_sign(%L, ''Someone Else'')', sal), 'full name');
  perform app.staff_agreement_sign(sal, 'sal  port'); perform app.staff_agreement_sign(sal, 'Sal Port');
  perform test.ok('signed once, with a copy by email', app.staff_agreement_signed(sal) and (select count(*) = 1 from zil.staff_agreement where staff_id = sal)
    and exists (select 1 from zil.email_jobs where template = 'staff_agreement_signed' and to_address = (select email from app.staff where id = sal)));
  -- academy reminders on the listed days
  update app.staff set created_at = now() - interval '2 days' where id = sup;
  perform app.academy_nudge_job(); perform app.academy_nudge_job();
  perform test.eq('one reminder on day 2, agreement first', (select count(*) from zil.email_jobs where template = 'staff_academy_reminder' and to_address = (select email from app.staff where id = sup) and (vars ->> 'agreement')::boolean), 1::bigint);
  -- work chats
  update zil.settings set value = '{"groups":[{"key":"team","name":"Zillions team","link":"https://chat.whatsapp.com/AbCdEf123","roles":["sales","support"]},{"key":"money","name":"Finance","link":"https://chat.whatsapp.com/Zz99","roles":["finance"]}]}'::jsonb where key = 'work_chats';
  r := app.staff_work_chats(sup);
  perform test.ok('no link before the agreement is signed', jsonb_array_length(r -> 'groups') = 1 and r #>> '{groups,0,link}' is null);
  r := app.staff_work_chats(sal);
  perform test.ok('the link and the member tag after it', r #>> '{groups,0,link}' = 'https://chat.whatsapp.com/AbCdEf123' and r ->> 'tag' = 'Sal Port (Zillions Sales)');
  perform test.throws('join before the tag', format('select app.door(%L, ''aal2'', ''staff_do'', ''chat_confirm'', ''{"key":"team","what":"tagged"}'')', sal), 'Join the group first');
  perform test.throws('only their own groups', format('select app.door(%L, ''aal2'', ''staff_do'', ''chat_confirm'', ''{"key":"money","what":"joined"}'')', sal), 'not on your list');
  perform app.door(sal, 'aal2', 'staff_do', 'chat_confirm', '{"key":"team","what":"joined"}'); perform app.door(sal, 'aal2', 'staff_do', 'chat_confirm', '{"key":"team","what":"tagged"}');
  r := app.door(adm, 'aal2', 'admin_read', 'staff_access', '{}');
  perform test.ok('Admin sees who finished', (select (x ->> 'chats_done')::boolean and (x ->> 'agreement_signed')::boolean from jsonb_array_elements(r -> 'rows') x where x ->> 'id' = sal::text));

  -- ---------------------------------------------------------------- lead sources and repeats
  insert into app.visitor_signal (visitor, kind, path, referrer, utm) values ('vis-r48', 'view', '/for-print-shops', 'https://www.google.com/', '{}'::jsonb);
  r := app.lead_create('{"kind":"contact","name":"Lee Source","email":"lee.source@example.test","message":"Hello there team","visitor":"vis-r48"}');
  v_id := (r ->> 'id')::uuid;
  perform test.eq('a lead carries its source', (select source_label from app.lead where id = v_id), 'Google search');
  perform test.eq('and its landing page', (select source_detail ->> 'landing' from app.lead where id = v_id), '/for-print-shops');
  perform test.eq('a tagged link names the listing', app.source_label('{"utm_source":"listing","utm_campaign":"abc12345"}', null), 'Listing');
  perform test.eq('paid search is named', app.source_label('{"source":"google","medium":"cpc"}', null), 'Google ads');
  perform test.eq('no source is Direct', app.source_label('{}', null), 'Direct');
  r := app.lead_create('{"kind":"quote","name":"Lee Source","email":"lee.source@example.test","phone":"4165550177","detail":{"product_type":"Hoodie","quantity":30}}');
  v_id2 := (r ->> 'id')::uuid;
  perform test.eq('a repeat of an open lead is marked', (select repeat_of from app.lead where id = v_id2), v_id);
  perform test.eq('the first lead lists its repeat', jsonb_array_length(app.lead_json((select l from app.lead l where l.id = v_id)) -> 'repeats'), 1);
  perform app.door(sal, 'aal2', 'staff_do', 'lead_note', jsonb_build_object('id', v_id2, 'note', 'Called, wants 30 hoodies'));
  perform app.door(sal, 'aal2', 'staff_do', 'lead_merge', jsonb_build_object('id', v_id2));
  perform test.ok('merged: notes moved, phone filled, the repeat is closed', (select count(*) = 2 from zil.lead_notes where lead_id = v_id) and (select phone = '+14165550177' from app.lead where id = v_id)
    and (select status = 'merged' from app.lead where id = v_id2));
  perform test.throws('not twice', format('select app.door(%L, ''aal2'', ''staff_do'', ''lead_merge'', %L)', sal, jsonb_build_object('id', v_id, 'into', v_id2)), 'merged already');

  -- ---------------------------------------------------------------- listings and the content calendar
  perform test.throws('an area is needed', format('select app.door(%L, ''aal2'', ''staff_do'', ''listing_act'', ''{"what":"draft","kind":"print_shop","channel":"kijiji","area":""}'')', sal), 'city or area');
  r := app.door(sal, 'aal2', 'staff_do', 'listing_act', '{"what":"draft","kind":"print_shop","channel":"kijiji","area":"Hamilton"}');
  v_id := (r ->> 'id')::uuid;
  perform test.ok('the draft carries a tracked link', (select body like '%utm_source=listing%utm_campaign=' || code || '%' from zil.listings where id = v_id));
  perform test.throws('the link stays in the text', format('select app.door(%L, ''aal2'', ''staff_do'', ''listing_act'', %L)', sal, jsonb_build_object('what', 'save', 'id', v_id, 'title', 'Print shops wanted', 'body', 'No link here at all, sorry.')), 'Keep the link');
  perform app.door(sal, 'aal2', 'staff_do', 'listing_act', jsonb_build_object('what', 'posted', 'id', v_id, 'posted_url', 'https://www.kijiji.ca/v-test/1'));
  insert into app.visitor_signal (visitor, kind, path, utm) values ('vis-r48b', 'view', '/for-print-shops', jsonb_build_object('utm_source', 'listing', 'utm_campaign', (select code from zil.listings where id = v_id)));
  perform app.lead_create('{"kind":"supplier","name":"Pat Press","email":"pat.press@example.test","visitor":"vis-r48b","detail":{"business_name":"Press Co","location":"Hamilton"}}');
  r := app.door(sal, 'aal2', 'staff_read', 'listings', '{}');
  perform test.eq('the listing counts the lead it brought', (select (x ->> 'leads')::integer from jsonb_array_elements(r -> 'rows') x where x ->> 'id' = v_id::text), 1);

  v_n := app.social_plan_make('2026-12-01');
  perform test.ok('the monthly plan has posts on every channel', v_n > 20 and (select count(distinct channel) = 4 from app.social_plan_post where month = '2026-12-01'));
  perform test.eq('every post starts as a draft', (select count(*) from app.social_plan_post where month = '2026-12-01' and status <> 'draft'), 0::bigint);
  perform test.eq('making it again adds nothing', app.social_plan_make('2026-12-01'), 0);
  select id into v_id from app.social_plan_post where month = '2026-12-01' order by day, channel limit 1;
  perform test.throws('nothing goes out unapproved', format('select app.door(%L, ''aal2'', ''staff_do'', ''social_act'', %L)', sal, jsonb_build_object('what', 'posted', 'id', v_id)), 'Approve');
  perform test.throws('a rejection says why', format('select app.door(%L, ''aal2'', ''staff_do'', ''social_act'', %L)', sal, jsonb_build_object('what', 'reject', 'id', v_id, 'note', '')), 'Say why');
  perform app.door(sal, 'aal2', 'staff_do', 'social_act', jsonb_build_object('what', 'approve', 'id', v_id, 'caption', 'Edited caption for the first post of the month.'));
  perform app.door(sal, 'aal2', 'staff_do', 'social_act', jsonb_build_object('what', 'posted', 'id', v_id));
  perform test.ok('approved, edited, then posted', (select status = 'posted' and caption like 'Edited caption%' and decided_by = sal from app.social_plan_post where id = v_id));
  delete from app.social_plan_post where month = '2027-01-01';
  perform test.eq('the job waits for the plan day', app.social_job('2026-12-05') ->> 'made', '0');
  perform test.ok('then writes next month', (app.social_job('2026-12-21') ->> 'made')::integer > 20);
  perform test.ok('and tells staff', exists (select 1 from zil.email_jobs where template = 'staff_social_plan_ready'));
  -- 0087: the kit's actions through the same door name
  select id into v_id from app.social_plan_post where month = '2027-01-01' and status = 'draft' order by day, channel limit 1;
  perform app.door(sal, 'aal2', 'staff_do', 'social_act', jsonb_build_object('do', 'regenerate', 'id', v_id));
  perform test.ok('writing again keeps it a draft with a format and a time', (select status = 'draft' and format is not null and post_time is not null from app.social_plan_post where id = v_id));
  perform app.door(sal, 'aal2', 'staff_do', 'social_act', jsonb_build_object('what', 'reject', 'id', v_id, 'note', 'Not this week'));
  perform test.eq('a rejection keeps its reason', (select status || ': ' || note from app.social_plan_post where id = v_id), 'rejected: Not this week');
  perform test.ok('the reader shows the reason', exists (select 1 from jsonb_array_elements(app.door(sal, 'aal2', 'staff_read', 'social', '{"month": "2027-01-01"}') -> 'rows') x where x ->> 'note' = 'Not this week'));
  perform test.throws('a kit refusal reads as written', format('select app.door(%L, ''aal2'', ''staff_do'', ''social_act'', %L)', sal, jsonb_build_object('do', 'save', 'id', v_id, 'caption', 'short')), 'Write the caption');
  perform app.door(sal, 'aal2', 'staff_do', 'social_act', jsonb_build_object('do', 'approve_all', 'id', v_id));
  perform test.eq('approve all leaves no draft', (select count(*)::int from app.social_plan_post where month = '2027-01-01' and status = 'draft'), 0);
  perform test.ok('TikTok posts are videos', (select bool_and(format = 'video') from app.social_plan_post where channel = 'tiktok'));

  -- ---------------------------------------------------------------- evidence for a charge
  insert into zil.print_shops (slug, name, status, contact_name, email, province, address, capabilities, service_provinces, agreement_signed_at)
  values ('r48-press', 'R48 Press', 'active', 'Pat Press', 'owner.r48@example.test', 'ON', '{"line1":"2 Press Rd","city":"Hamilton","postal_code":"V6B 1A1"}'::jsonb, '{dtg}', '{ON}', now()) returning id into v_shop;
  insert into zil.shop_charges (shop_id, reason, amount_cents) values (v_shop, 'Misprint on a job, reprint blanks', 4200) returning id into v_charge;
  perform test.eq('a charge with no photo is blocked', (select evidence_state from zil.shop_charges where id = v_charge), 'blocked');
  perform test.ok('staff get a To do and an email', exists (select 1 from app.todo where source = 'fee_evidence:' || v_charge and done_at is null) and exists (select 1 from zil.email_jobs where template = 'staff_fee_evidence_needed'));
  perform test.eq('a blocked charge is not taken from a payout', app.shop_charges_take(v_shop, null, 10000), 0::bigint);
  perform test.throws('Sales cannot read charges', format('select app.door(%L, ''aal2'', ''staff_read'', ''evidence'', ''{}'')', sal), 'Finance, Support and Admin');
  perform test.throws('only an Admin overrides', format('select app.door(%L, ''aal2'', ''staff_do'', ''fee_evidence_act'', %L)', fin, jsonb_build_object('what', 'override', 'id', v_charge, 'note', 'The shop agreed by phone.')), 'Only an Admin');
  perform app.door(fin, 'aal2', 'staff_do', 'fee_evidence_act', jsonb_build_object('what', 'note', 'id', v_charge, 'note', 'The shop agreed by phone on Tuesday.'));
  perform test.eq('a note alone does not unblock', (select evidence_state from zil.shop_charges where id = v_charge), 'blocked');
  perform test.throws('an override needs a reason', format('select app.door(%L, ''aal2'', ''staff_do'', ''fee_evidence_act'', %L)', adm, jsonb_build_object('what', 'override', 'id', v_charge, 'note', '')), 'reason');
  perform app.door(adm, 'aal2', 'staff_do', 'fee_evidence_act', jsonb_build_object('what', 'override', 'id', v_charge, 'note', 'The shop owner confirmed the misprint in writing.'));
  perform test.ok('overridden with a reason: the To do closes and it can be taken', (select evidence_state = 'override' and override_by = adm from zil.shop_charges where id = v_charge)
    and not exists (select 1 from app.todo where source = 'fee_evidence:' || v_charge and done_at is null) and app.shop_charges_take(v_shop, null, 10000) = 4200);
  -- a charge from a problem report with photos proves itself
  insert into zil.order_claims (number, order_id, customer_id, kind, note, pieces, status) values ('PR-R48-1', oid, cid, 'misprint', 'The print is off centre on every piece.', 3, 'open') returning id into v_claim;
  insert into zil.claim_photos (claim_id, storage_key, content_type) values (v_claim, 'claims/2026/11/' || gen_random_uuid() || '.jpg', 'image/jpeg');
  insert into zil.shop_charges (shop_id, claim_id, reason, amount_cents) values (v_shop, v_claim, 'Reprint blanks for PR-R48-1', 3000) returning id into v_charge;
  perform test.ok('photos on the report are attached by themselves', (select evidence_state = 'ok' from zil.shop_charges where id = v_charge)
    and exists (select 1 from zil.fee_evidence where charge_id = v_charge and kind = 'claim_photo' and auto));

  -- ---------------------------------------------------------------- the dispute kit
  update zil.orders set stripe_payment_intent = 'pi_r48_test', status = 'paid', paid_cents = total_cents, paid_at = now() where id = oid;
  perform app.dispute_event(jsonb_build_object('dispute_id', 'dp_r48_1', 'intent_id', 'pi_r48_test', 'status', 'needs_response', 'amount', 67800, 'reason', 'product_not_received', 'evidence_due_at', now() + interval '3 days'));
  r := app.door(fin, 'aal2', 'staff_read', 'dispute_kit', '{"id":"dp_r48_1"}');
  perform test.ok('the kit holds the order, its items, its timeline and the emails sent', r #>> '{order,number}' = o ->> 'number' and jsonb_array_length(r -> 'items') = 1
    and jsonb_array_length(r -> 'emails') >= 1 and r #>> '{order,customer_email}' = v_mail);
  perform app.disputes_tick(); perform app.disputes_tick();
  perform test.eq('one deadline To do for Finance', (select count(*) from app.todo where source like 'dispute:dp_r48_1:%' and done_at is null), 1::bigint);
  perform test.ok('and an email', exists (select 1 from zil.email_jobs where template = 'staff_dispute_due'));
  perform app.dispute_event(jsonb_build_object('dispute_id', 'dp_r48_1', 'intent_id', 'pi_r48_test', 'status', 'won', 'amount', 67800));
  perform app.disputes_tick();
  perform test.eq('an answered dispute closes its To do', (select count(*) from app.todo where source like 'dispute:dp_r48_1:%' and done_at is null), 0::bigint);

  -- ---------------------------------------------------------------- data checks
  perform test.ok('postal codes match their province', app.postal_ok('M5V 2T6', 'ON') and app.postal_ok('v6b1a1', 'BC') and not app.postal_ok('V6B 1A1', 'ON') and not app.postal_ok('12345', 'ON'));
  r := app.data_checks('shop', v_shop);
  perform test.ok('a shop: payout details block, the postal code warns', exists (select 1 from jsonb_array_elements(r) e where e ->> 'code' = 'shop_payout' and e ->> 'level' = 'blocking')
    and exists (select 1 from jsonb_array_elements(r) e where e ->> 'code' = 'shop_postal' and e ->> 'level' = 'warning'));
  insert into zil.customers (email, name, email_verified) values ('owner.r48@example.test', 'Pat Press', true) returning id into v_id;
  insert into zil.print_shop_members (shop_id, email, role) values (v_shop, 'owner.r48@example.test', 'owner');
  r := app.customer_data_checks(v_id);
  perform test.ok('the owner sees the shop''s checks in the pop-up', exists (select 1 from jsonb_array_elements(r) e where e ->> 'code' = 'shop_postal' and e ->> 'kind' = 'shop'));
  perform test.throws('a wrong postal code is refused in place', format('select app.customer_data_fix(%L, ''{"code":"shop_postal","value":"V6B 1A1"}'')', v_id), 'not in your province');
  perform app.customer_data_fix(v_id, '{"code":"shop_postal","value":"l8p 1a1"}');
  perform test.ok('fixed in place', (select address ->> 'postal_code' = 'L8P 1A1' from zil.print_shops where id = v_shop) and not exists (select 1 from jsonb_array_elements(app.customer_data_checks(v_id)) e where e ->> 'code' = 'shop_postal'));
  perform test.throws('a blocking check cannot be set aside', format('select app.customer_data_fix(%L, ''{"what":"later","code":"shop_payout"}'')', v_id), 'cannot be set aside');
  perform app.customer_data_fix(v_id, '{"what":"later","code":"shop_phone","value":""}');
  perform test.ok('a warning can, for 30 days', not exists (select 1 from jsonb_array_elements(app.customer_data_checks(v_id)) e where e ->> 'code' = 'shop_phone'));
  perform test.throws('a member who is not the owner cannot fix the shop', format('select app.customer_data_fix(%L, ''{"code":"shop_phone","value":"4165550188"}'')', cid), 'shop owner');
  r := app.door(sup, 'aal2', 'staff_read', 'data_checks', '{}');
  perform test.ok('staff see the shop on the list', exists (select 1 from jsonb_array_elements(r -> 'shops') x where x ->> 'id' = v_shop::text));
  perform app.door(sup, 'aal2', 'staff_do', 'data_check_remind', jsonb_build_object('id', v_shop));
  perform test.ok('the reminder names what to fix, and the set-aside warning returns', exists (select 1 from zil.email_jobs where template = 'shop_data_check' and to_address = 'owner.r48@example.test' and jsonb_array_length(vars -> 'items') >= 2)
    and exists (select 1 from jsonb_array_elements(app.customer_data_checks(v_id)) e where e ->> 'code' = 'shop_phone'));
  perform test.throws('one reminder a day', format('select app.door(%L, ''aal2'', ''staff_do'', ''data_check_remind'', %L)', sup, jsonb_build_object('id', v_shop)), 'last day');
  update zil.orders set shipping_address = shipping_address || '{"postal_code":"V6B 1A1"}'::jsonb where id = oid;
  perform test.ok('an order with a postal code from another province is blocking', exists (select 1 from jsonb_array_elements(app.data_checks('order', oid)) e where e ->> 'code' = 'order_postal' and e ->> 'level' = 'blocking'));
  r := app.customer_notify(v_id, 'shop');
  perform test.eq('a shop owner has shop choices too', jsonb_array_length(r -> 'topics'), 5);

  -- ---------------------------------------------------------------- rewards: the birthday credit and kits
  update zil.customers set birthday = make_date(1990, extract(month from (now() at time zone 'America/Toronto'))::integer, extract(day from (now() at time zone 'America/Toronto'))::integer) where id = cid;
  perform app.rewards_job(); perform app.rewards_job();
  perform test.eq('one $25 birthday code', (select count(*) from zil.promo_codes where source = 'birthday' and gift_customer_id = cid and amount_cents = 2500 and email = v_mail), 1::bigint);
  perform test.ok('the birthday email names it', exists (select 1 from zil.email_jobs where template = 'customer_rewards_birthday' and to_address = v_mail and vars ->> 'credit' is not null and vars ->> 'code' like 'RW%'));
  update zil.promo_codes set expires_at = now() - interval '1 minute' where source = 'birthday' and gift_customer_id = cid;
  v_bal := app.rewards_balance(cid);
  perform app.rewards_job();
  perform test.eq('an unused birthday credit gives no points back', app.rewards_balance(cid), v_bal);
  perform app.rewards_award(cid, 3000, 'Test points', 'r48:test:' || cid);
  v_bal := app.rewards_balance(cid);
  perform test.throws('a kit needs an address in Canada', format('select app.customer_reward_kit(%L, ''{"kit":"tee_kit","line1":"1 Port St","city":"Toronto","province":"ON","postal_code":"90210"}'')', cid), 'postal code');
  perform test.throws('not more points than the balance', format('select app.customer_reward_kit(%L, ''{"kit":"hoodie_kit","line1":"1 Port St","city":"Toronto","province":"ON","postal_code":"M5V 2T6"}'')', cid), 'points');
  perform app.customer_reward_kit(cid, '{"kit":"tee_kit","size":"L","line1":"1 Port St","city":"Toronto","province":"ON","postal_code":"M5V 2T6"}');
  perform test.ok('one button: points off, a To do for Production, an email', app.rewards_balance(cid) = v_bal - 2500 and exists (select 1 from app.todo where source like 'kit:%' and role = 'production' and detail like '%Size L%')
    and exists (select 1 from zil.email_jobs where template = 'customer_rewards_kit' and to_address = v_mail));
end $$;
