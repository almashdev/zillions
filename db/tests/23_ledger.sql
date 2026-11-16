select test.suite('23 ledger');
do $$
declare
  pid uuid := (select id from zil.products where sanmar_style = 'DT6000');
  adm uuid := test.mk_staff('Ada Ledger', 'admin'); fin uuid := test.mk_staff('Fin Ledger', 'finance'); sal uuid := test.mk_staff('Sal Ledger', 'sales');
  o jsonb; oid uuid; o2 jsonb; oid2 uuid; v jsonb; r jsonb; shop uuid; v_pay uuid; v_today date := (now() at time zone 'America/Toronto')::date;
  v_last date := (date_trunc('month', now() at time zone 'America/Toronto') - interval '1 month')::date; v_items jsonb; v_id bigint; v_exp uuid; v_inv uuid; v_n bigint; inv uuid; ptn uuid;
begin
  v_items := jsonb_build_array(jsonb_build_object('product_id', pid, 'color', 'Grey', 'sizes', '{"M":4}'::jsonb, 'quantity', 4, 'print_method', 'dtg', 'locations', '["front"]'::jsonb,
      'garment_unit_cents', 800, 'decoration_unit_cents', 700, 'unit_cents', 1500, 'setup_cents', 0, 'line_total_cents', 6000));
  o := app.order_create(jsonb_build_object('name', 'Lee Ledger', 'email', 'lee@example.test', 'speed_tier', 'standard', 'items', v_items,
    'shipping_address', '{"line1":"1 Book St","city":"Toronto","province":"ON","postal_code":"M5V 2T6"}'::jsonb));
  oid := (o ->> 'id')::uuid;
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_books_1', 'type', 'checkout.session.completed', 'reference', oid, 'payment_intent', 'pi_books_1', 'amount_cents', (o ->> 'total_cents')::bigint));
  -- a BC order: GST to 2200, PST (collected there) to 2210
  update zil.tax_rules set collect_pst = true where province = 'BC';
  o2 := app.order_create(jsonb_build_object('name', 'Bea Ledger', 'email', 'bea@example.test', 'speed_tier', 'standard', 'items', v_items,
    'shipping_address', '{"line1":"2 Book St","city":"Victoria","province":"BC","postal_code":"V8W 1A1"}'::jsonb));
  oid2 := (o2 ->> 'id')::uuid;
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_books_2', 'type', 'checkout.session.completed', 'reference', oid2, 'payment_intent', 'pi_books_2', 'amount_cents', (o2 ->> 'total_cents')::bigint));

  -- the sweep posts each event once, balanced
  r := app.ledger_sweep();
  perform test.ok('the sweep posts the payments', (r ->> 'posted')::integer >= 2 and (r ->> 'failed')::integer = 0);
  perform test.eq('a second sweep posts nothing again', (app.ledger_sweep() ->> 'posted')::integer, 0);
  v_pay := (select id from zil.payments where order_id = oid and kind = 'payment');
  perform test.eq('the card balance takes the whole payment', (select l.debit_cents from zil.journal_lines l join zil.journal j on j.id = l.journal_id where j.source_key = 'pay:' || v_pay and l.account_code = '1000'), (o ->> 'total_cents')::bigint);
  perform test.eq('the HST inside it is on 2200', (select l.credit_cents from zil.journal_lines l join zil.journal j on j.id = l.journal_id where j.source_key = 'pay:' || v_pay and l.account_code = '2200'), (o ->> 'tax_cents')::bigint);
  perform test.eq('the rest is a Zillions sale on 4000', (select l.credit_cents from zil.journal_lines l join zil.journal j on j.id = l.journal_id where j.source_key = 'pay:' || v_pay and l.account_code = '4000'),
    (o ->> 'total_cents')::bigint - (o ->> 'tax_cents')::bigint);
  perform test.ok('BC PST goes to 2210 and GST to 2200', exists (select 1 from zil.journal_lines l join zil.journal j on j.id = l.journal_id join zil.payments y on 'pay:' || y.id = j.source_key
      where y.order_id = oid2 and l.account_code = '2210' and l.credit_cents > 0)
    and (select sum(l.credit_cents) from zil.journal_lines l join zil.journal j on j.id = l.journal_id join zil.payments y on 'pay:' || y.id = j.source_key where y.order_id = oid2 and l.account_code in ('2200', '2210')) = (o2 ->> 'tax_cents')::bigint);
  perform test.eq('every entry balances', (select count(*) from (select journal_id from zil.journal_lines group by 1 having sum(debit_cents) <> sum(credit_cents)) x), 0::bigint);

  -- the books are written once
  perform test.throws('an unbalanced entry is refused', $q$select app.ledger_post('test:bad', 'manual', current_date, null, 'Bad entry', '[{"a":"1010","cents":100},{"a":"4000","cents":-90}]')$q$, 'does not balance');
  perform test.throws('an entry cannot be changed', format('update zil.journal set memo = %L where source_key = %L', 'Changed', 'pay:' || v_pay), 'cannot be changed');
  perform test.throws('nor a line', format('update zil.journal_lines set debit_cents = 1 where journal_id = (select id from zil.journal where source_key = %L) and debit_cents > 0', 'pay:' || v_pay), 'cannot be changed');
  perform test.throws('nor removed', format('delete from zil.journal_lines where journal_id = (select id from zil.journal where source_key = %L)', 'pay:' || v_pay), 'cannot be changed');

  -- a refund gives back sales and tax in proportion
  perform app.stripe_event_apply(jsonb_build_object('id', 'evt_books_r', 'type', 'charge.refunded', 'payment_intent', 'pi_books_1', 'amount_cents', 1130));
  perform app.ledger_sweep();
  perform test.ok('a refund posts 4900 and 2200 against the card balance', (select bool_and(true) from zil.journal j where j.kind = 'refund' and j.ref = (o ->> 'number'))
    and (select sum(l.debit_cents) filter (where l.account_code in ('4900', '2200')) = 1130 and sum(l.credit_cents) filter (where l.account_code = '1000') = 1130
           from zil.journal_lines l join zil.journal j on j.id = l.journal_id where j.kind = 'refund' and j.ref = (o ->> 'number')));

  -- print shop payouts: owed, then sent
  insert into zil.print_shops (slug, name, email, status, capabilities, address, province, agreement_signed_at)
  values ('books-press', 'Books Press', 'press@example.test', 'active', array['dtg'], '{"line1":"9 Ink Rd","city":"Toronto","province":"ON","postal_code":"M5V 1A1"}', 'ON', now()) returning id into shop;
  perform app.payout_queue(jsonb_build_object('party_id', shop, 'reference', 'JOB-L1', 'amount_cents', 2500));
  perform app.ledger_sweep();
  v := app.door(fin, 'aal2', 'staff_read', 'accounting', '{"view":"payouts"}');
  perform test.ok('the shop is owed its payout', exists (select 1 from jsonb_array_elements(v -> 'rows') x where x ->> 'name' = 'Books Press' and (x ->> 'cents')::bigint = 2500));
  update app.payout set status = 'sent', transfer_id = 'tr_ledger_1', sent_at = now() where party_id = shop;
  perform app.ledger_sweep();
  v := app.door(fin, 'aal2', 'staff_read', 'accounting', '{"view":"payouts"}');
  perform test.ok('once sent nothing is owed', not exists (select 1 from jsonb_array_elements(v -> 'rows') x where x ->> 'name' = 'Books Press'));

  -- the payout file: fees on 6400, net to the bank
  insert into zil.payout_files (name) values ('test file') returning id into v_exp;
  insert into zil.payout_lines (balance_txn, file_id, payout_ref, paid_out_on, category, gross_cents, fee_cents, net_cents, intent_ref)
  values ('txn_ledger_1', v_exp, 'po_ledger_1', v_today, 'charge', 4000, 146, 3854, 'pi_books_1');
  perform app.ledger_sweep();
  perform test.eq('the card fee is on 6400', (select l.debit_cents from zil.journal_lines l join zil.journal j on j.id = l.journal_id where j.source_key = 'pfile:txn_ledger_1' and l.account_code = '6400'), 146::bigint);
  perform test.eq('the net reached the bank', (select l.debit_cents from zil.journal_lines l join zil.journal j on j.id = l.journal_id where j.source_key = 'pfile:txn_ledger_1' and l.account_code = '1010'), 3854::bigint);

  -- an expense with GST/HST inside: the ITC is on 1300 and on line 106; removing it reverses the entry
  r := app.door(fin, 'aal2', 'staff_do', 'expense_add', jsonb_build_object('spent_on', v_today, 'category', 'software', 'amount', '113', 'tax', '13', 'vendor', 'Tool Co'));
  perform test.throws('the tax is less than the amount', format('select app.door(%L, ''aal2'', ''staff_do'', ''expense_add'', %L)', fin, jsonb_build_object('spent_on', v_today, 'category', 'software', 'amount', '10', 'tax', '10', 'vendor', 'Tool Co')), 'less than the amount');
  perform app.ledger_sweep();
  perform test.eq('the ITC is on 1300', (select l.debit_cents from zil.journal_lines l join zil.journal j on j.id = l.journal_id where j.source_key = 'exp:' || (r ->> 'id') and l.account_code = '1300'), 1300::bigint);
  v := app.door(fin, 'aal2', 'staff_read', 'accounting', jsonb_build_object('view', 'tax', 'from', date_trunc('month', v_today)::date, 'to', v_today));
  perform test.ok('line 106 claims the ITC', (select (x ->> 'cents')::bigint >= 1300 from jsonb_array_elements(v -> 'lines') x where x ->> 'line' = '106'));
  perform test.ok('line 109 is 105 less 108', (select (a.x ->> 'cents')::bigint = (b.x ->> 'cents')::bigint - (c.x ->> 'cents')::bigint
    from jsonb_array_elements(v -> 'lines') a(x), jsonb_array_elements(v -> 'lines') b(x), jsonb_array_elements(v -> 'lines') c(x) where a.x ->> 'line' = '109' and b.x ->> 'line' = '105' and c.x ->> 'line' = '108'));
  perform test.ok('line 103 has the tax collected', (select (x ->> 'cents')::bigint >= (o ->> 'tax_cents')::bigint from jsonb_array_elements(v -> 'lines') x where x ->> 'line' = '103'));
  perform app.door(fin, 'aal2', 'staff_do', 'expense_remove', jsonb_build_object('id', r ->> 'id'));
  perform test.ok('a removed expense is reversed', exists (select 1 from zil.journal where source_key = 'exp_rm:' || (r ->> 'id')));

  -- referral rewards and investors
  insert into zil.partners (code, name, email, commission_pct, portal_sha256) values ('ledger-ptn', 'Pat Partner', 'pat@example.test', 10, encode(sha256('books-partner'::bytea), 'hex')) returning id into ptn;
  insert into zil.partner_commissions (partner_id, order_id, base_cents, pct, amount_cents, status, approved_at) values (ptn, oid, 6000, 10, 600, 'approved', now());
  insert into zil.investors (name, email, portal_sha256) values ('Ivy Ledger', 'ivy@example.test', encode(sha256('ledger-investor'::bytea), 'hex')) returning id into v_inv;
  insert into zil.investments (investor_id, amount_cents, yearly_bps, lockup_months, payment_day, status, invested_on, lockup_end)
  values (v_inv, 1000000, 1500, 0, 15, 'active', v_last, v_last) returning id into inv;
  insert into zil.investor_returns (investment_id, month, opening_cents, days_earning, days_in_month, return_cents, mode, payment_date)
  values (inv, v_last, 1000000, 30, 30, 12500, 'pay', v_today);
  perform app.ledger_sweep();
  v := app.door(fin, 'aal2', 'staff_read', 'accounting', '{"view":"payouts"}');
  perform test.ok('the partner commission is owed', exists (select 1 from jsonb_array_elements(v -> 'rows') x where x ->> 'code' = '2300' and x ->> 'name' = 'Pat Partner' and (x ->> 'cents')::bigint = 600));
  perform test.ok('the investor Return is owed', exists (select 1 from jsonb_array_elements(v -> 'rows') x where x ->> 'code' = '2510' and (x ->> 'cents')::bigint = 12500));
  perform test.eq('the invested money is on 2500', (select sum(credit_cents - debit_cents) from zil.journal_lines where account_code = '2500' and party_id = inv), 1000000::numeric);

  -- reports balance
  v := app.door(fin, 'aal2', 'staff_read', 'accounting', '{"view":"tb"}');
  perform test.ok('the trial balance balances', (select sum((x ->> 'debit_cents')::bigint) = sum((x ->> 'credit_cents')::bigint) from jsonb_array_elements(v -> 'rows') x));
  v := app.door(fin, 'aal2', 'staff_read', 'accounting', '{"view":"bs"}');
  perform test.eq('assets equal liabilities and equity', (v ->> 'assets_cents')::bigint, (v ->> 'liabilities_cents')::bigint + (v ->> 'equity_cents')::bigint);
  v := app.door(fin, 'aal2', 'staff_read', 'accounting', jsonb_build_object('view', 'gl', 'account', '6400', 'from', v_last, 'to', v_today));
  perform test.ok('the general ledger filters by account', jsonb_array_length(v -> 'rows') > 0 and not exists (select 1 from jsonb_array_elements(v -> 'rows') x where x ->> 'code' <> '6400'));
  perform test.throws('Sales cannot read the books', format('select app.door(%L, ''aal2'', ''staff_read'', ''accounting'', ''{}'')', sal), 'Finance and Admin');
  perform test.throws('dates are checked', format('select app.door(%L, ''aal2'', ''staff_read'', ''accounting'', ''{"view":"pl","from":"2026-13-40"}'')', fin), 'YYYY-MM-DD');

  -- manual entries, reversal, audit
  perform test.throws('debits must equal credits', format('select app.door(%L, ''aal2'', ''staff_do'', ''ledger_entry'', %L)', fin, jsonb_build_object('memo', 'Bank fee', 'account_1', '6400', 'debit_1', '5', 'account_2', '1010', 'credit_2', '4')), 'must be equal');
  perform test.throws('an account is needed', format('select app.door(%L, ''aal2'', ''staff_do'', ''ledger_entry'', %L)', fin, jsonb_build_object('memo', 'Bank fee', 'account_1', '9999', 'debit_1', '5', 'account_2', '1010', 'credit_2', '5')), 'choose an account');
  perform test.throws('Sales cannot post', format('select app.door(%L, ''aal2'', ''staff_do'', ''ledger_entry'', %L)', sal, jsonb_build_object('memo', 'Bank fee', 'account_1', '6400', 'debit_1', '5', 'account_2', '1010', 'credit_2', '5')), 'Finance and Admin');
  v_id := (app.door(fin, 'aal2', 'staff_do', 'ledger_entry', jsonb_build_object('memo', 'Bank fee', 'account_1', '6400', 'debit_1', '5', 'account_2', '1010', 'credit_2', '5')) ->> 'id')::bigint;
  perform test.ok('a manual entry is posted and audited', exists (select 1 from zil.journal where id = v_id and kind = 'manual' and created_by = fin) and exists (select 1 from app.audit_log where action = 'ledger.entry' and subject = v_id::text));
  perform app.door(fin, 'aal2', 'staff_do', 'ledger_entry', jsonb_build_object('action', 'reverse', 'id', v_id));
  perform test.eq('its reversal mirrors it', (select sum(l.debit_cents) filter (where account_code = '1010') from zil.journal_lines l join zil.journal j on j.id = l.journal_id where j.source_key = 'reverse:' || v_id), 500::numeric);
  perform test.throws('an entry is reversed once', format('select app.door(%L, ''aal2'', ''staff_do'', ''ledger_entry'', %L)', fin, jsonb_build_object('action', 'reverse', 'id', v_id)), 'already reversed');
  v := app.door(fin, 'aal2', 'staff_read', 'accounting', '{"view":"journal"}');
  perform test.ok('the manual entries list shows it reversed', exists (select 1 from jsonb_array_elements(v -> 'rows') x where (x ->> 'id')::bigint = v_id and (x ->> 'reversed')::boolean));

  -- month close: Finance closes an ended month, a manual entry there is refused, automatic ones move on, Admin reopens
  perform test.throws('the running month cannot be closed', format('select app.door(%L, ''aal2'', ''staff_do'', ''ledger_period'', %L)', fin, jsonb_build_object('month', v_today)), 'has ended');
  perform app.door(fin, 'aal2', 'staff_do', 'ledger_period', jsonb_build_object('month', v_last));
  perform test.throws('a closed month takes no manual entry', format('select app.door(%L, ''aal2'', ''staff_do'', ''ledger_entry'', %L)', fin, jsonb_build_object('memo', 'Late fee', 'posted_on', v_last + 2, 'account_1', '6400', 'debit_1', '5', 'account_2', '1010', 'credit_2', '5')), 'is closed');
  insert into zil.expenses (spent_on, category, amount_cents, vendor) values (v_last + 2, 'other', 700, 'Late Vendor') returning id into v_exp;
  perform app.ledger_sweep();
  perform test.ok('an automatic entry for a closed month lands in the next open month', (select posted_on >= v_last + interval '1 month' and event_on = v_last + 2 from zil.journal where source_key = 'exp:' || v_exp));
  perform test.throws('Finance cannot reopen', format('select app.door(%L, ''aal2'', ''staff_do'', ''ledger_period'', %L)', fin, jsonb_build_object('action', 'reopen', 'month', v_last)), 'administrators');
  perform app.door(adm, 'aal2', 'staff_do', 'ledger_period', jsonb_build_object('action', 'reopen', 'month', v_last));
  perform test.ok('Admin reopens it', exists (select 1 from zil.ledger_periods where month = v_last and closed_at is null));

  -- the monthly statement for Finance
  update zil.settings set value = value || '{"statement_on": true, "statement_day": 1}' where key = 'ledger';
  r := app.ledger_job();
  perform test.ok('the monthly statement goes to Finance', (r ->> 'statements')::integer > 0 and exists (select 1 from zil.ledger_periods where month = v_last and statement_at is not null));
  perform test.eq('and only once', (app.ledger_job() ->> 'statements')::integer, 0);
  update zil.settings set value = value || '{"enabled": false}' where key = 'ledger';
  perform test.ok('off posts nothing', (app.ledger_sweep() ->> 'off')::boolean);
  update zil.settings set value = value || '{"enabled": true}' where key = 'ledger';
end $$;
