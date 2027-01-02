-- 0252 (expenses-receipts): the receipt, who paid, the bills that come back. Money worked out by hand first.
select test.suite('expenses');
select test.mk_staff('Eda Money', 'finance'), test.mk_staff('Ben Buyer', 'production'), test.mk_staff('Sal Sales', 'sales');
create function pg_temp.fin(p_do text, p jsonb, p_who text default 'Eda Money', p_tier text default 'staff_do') returns jsonb language sql as $$ select app.door(test.id('staff:' || p_who), 'aal2', p_tier, p_do, p) $$;
create function pg_temp.bal(p_party uuid) returns bigint language sql as $$ select coalesce(sum(credit_cents - debit_cents), 0)::bigint from zil.journal_lines where account_code = '2100' and party_id = p_party $$;
create temp table m0 as select date_trunc('month', app.today())::date m, (date_trunc('month', app.today()) - interval '1 month')::date prev, test.id('staff:Ben Buyer') ben;
-- statements made final by another test would close the month
create temp table keep_ex as select * from zil.company_statements; update zil.company_statements set status = 'draft' where status <> 'draft';

-- 1. paid by a person: 56.50 with 6.50 HST, and 20.00. Owed to them, not out of the bank
select test.throws('not for Production', $$ select pg_temp.fin('expense_repay', '{}', 'Ben Buyer') $$, 'This is for Finance and Admin.');
create temp table e as select (pg_temp.fin('expense_add', jsonb_build_object('spent_on', app.today(), 'category', 'samples', 'amount', '56.50', 'tax', '6.50', 'vendor', 'Paper place', 'paid_by', ben)) ->> 'id')::uuid a,
  (pg_temp.fin('expense_add', jsonb_build_object('spent_on', app.today(), 'category', 'samples', 'amount', '20', 'vendor', 'Tape place', 'paid_by', ben)) ->> 'id')::uuid b,
  (pg_temp.fin('expense_add', jsonb_build_object('spent_on', app.today(), 'category', 'samples', 'amount', '9', 'vendor', 'Company card')) ->> 'id')::uuid c from m0;
select app.ledger_sweep();
select test.eq('76.50 is owed to the person in the books', pg_temp.bal((select ben from m0)), 7650::bigint);
select test.eq('an expense of the company leaves the bank', (select string_agg(account_code || '=' || (debit_cents - credit_cents), ' ' order by account_code) from zil.journal_lines l join zil.journal j on j.id = l.journal_id join e on j.source_key = 'exp:' || e.c), '1010=-900 6500=900');
select test.ok('and it is on the list of what is owed', exists (select 1 from jsonb_array_elements(app.ledger_report('{"view": "payouts"}') -> 'rows') r, m0 where r ->> 'code' = '2100' and r ->> 'party_id' = ben::text and r ->> 'cents' = '7650' and r ->> 'name' = 'Ben Buyer'));
select test.throws('who paid must be staff', $$ select pg_temp.fin('expense_add', jsonb_build_object('spent_on', app.today(), 'category', 'samples', 'amount', '5', 'vendor', 'Any place', 'paid_by', test.id('nobody'))) $$, 'Choose who paid.');
create function pg_temp.back(p jsonb) returns jsonb language sql as $$ select pg_temp.fin('expense_repay', jsonb_build_object('staff', test.id('staff:Ben Buyer'), 'reference', 'EXBACK1', 'amount', '76.50', 'sent', 'on') || p) $$;
select test.throws('another amount than what is owed', $$ select pg_temp.back('{"amount": "70"}') $$, '$76.50 is owed to Ben Buyer now.');
select test.throws('recorded after it was sent', $$ select pg_temp.back('{"sent": ""}') $$, 'Send it from the bank first.');
select pg_temp.back('{}'); select app.ledger_sweep();
select test.eq('paid back: the books owe nothing', pg_temp.bal((select ben from m0)), 0::bigint);
select test.eq('Accounting names the person who is owed', app.ledger_party('2100', (select ben from m0)), 'Ben Buyer');
select test.throws('a second press', $$ select pg_temp.back('{}') $$, 'That e-Transfer is already recorded on the pay back to Ben Buyer.');
select test.throws('nor with another reference', $$ select pg_temp.back('{"reference": "EXBACK2"}') $$, 'Nothing is owed to Ben Buyer now.');
select test.throws('what was paid back is not removed', $$ select pg_temp.fin('expense_remove', jsonb_build_object('id', e.a)) from e $$, 'This was paid back already.');
select pg_temp.fin('expense_repay', jsonb_build_object('do', 'undo', 'id', (select repay_id from zil.expenses join e on id = e.a))); select app.ledger_sweep();
select test.eq('a pay back that was not sent is taken off, in the books too', pg_temp.bal((select ben from m0)), 7650::bigint);
select pg_temp.back('{}') is not null; select pg_temp.fin('expense_repay', jsonb_build_object('do', 'undo', 'id', (select repay_id from zil.expenses join e on id = e.a))); select app.ledger_sweep();
select pg_temp.fin('expense_remove', jsonb_build_object('id', e.b)) from e;
select test.eq('an expense that is removed is not owed any more', pg_temp.bal((select ben from m0)), 5650::bigint);

-- 2. the receipt
select test.throws('only our own file names', $$ select pg_temp.fin('expense_receipt_set', jsonb_build_object('id', e.a, 'key', '../../etc/passwd', 'content_type', 'application/pdf')) from e $$);
select pg_temp.fin('expense_receipt_set', jsonb_build_object('id', e.a, 'key', 'receipts/2027/01/' || test.id('r1') || '.pdf', 'content_type', 'application/pdf')) from e;
select test.eq('it opens for Finance', (select pg_temp.fin('expense_receipt', jsonb_build_object('id', e.a), 'Eda Money', 'staff_read') ->> 'filename' from e), 'receipt-' || app.today() || '-paper-place.pdf');
select test.throws('and for nobody else', $$ select pg_temp.fin('expense_receipt', jsonb_build_object('id', e.a), 'Sal Sales', 'staff_read') from e $$, 'This is for Finance and Admin.');
select test.eq('a new one gives the old file''s key back', (select pg_temp.fin('expense_receipt_set', jsonb_build_object('id', e.a, 'key', 'receipts/2027/01/' || test.id('r2') || '.png', 'content_type', 'image/png')) ->> 'old' from e), 'receipts/2027/01/' || test.id('r1') || '.pdf');

-- 3. a bill that comes back
select test.eq('the 31st in a short month, and the 31st again after it', (select app.expense_repeat_next(r)::text || ' ' || app.expense_repeat_next(jsonb_populate_record(r, '{"next_on": "2027-02-28"}'))::text || ' ' || app.expense_repeat_next(jsonb_populate_record(r, '{"every": "year", "day": 29, "next_on": "2028-02-29"}'))::text
  from jsonb_populate_record(null::zil.expense_repeats, '{"every": "month", "day": 31, "next_on": "2027-01-31"}') r), '2027-02-28 2027-03-31 2029-02-28');
create function pg_temp.rep(p jsonb) returns jsonb language sql as $$ select pg_temp.fin('expense_repeat_act', p) $$;
select test.throws('a bill needs its amount', $$ select pg_temp.rep('{"do": "new", "vendor": "Font shop"}') $$, 'Give the amount in dollars');
select pg_temp.rep(jsonb_build_object('do', 'new', 'vendor', 'Font shop', 'category', 'software', 'amount', '11.30', 'tax', '1.30', 'next_on', prev)) from m0;
select pg_temp.rep(jsonb_build_object('do', 'new', 'vendor', 'Font shop', 'category', 'software', 'amount', '11.30', 'tax', '1.30', 'next_on', prev)) from m0;
create temp table r as select id, next_on from zil.expense_repeats where vendor = 'Font shop';
select test.eq('pressed twice, on the list once', (select count(*) from r), 1::bigint);
-- a receipt of last month is missing too
update zil.expenses set spent_on = (select prev + 2 from m0) where id = (select c from e);
update zil.settings set value = value || '{"statement_day": 1}' where key = 'money';
select app.expenses_missing_todo(); select app.expenses_missing_todo();
select test.ok('one To do for Finance with both', (select count(*) = 1 and bool_and(title = 'Expenses of ' || to_char(prev, 'FMMonth') || ': 1 bill to add and ' || (app.expenses_missing(prev) ->> 'receipts') || case app.expenses_missing(prev) ->> 'receipts' when '1' then ' receipt is missing' else ' receipts are missing' end and role = 'finance' and url = '/staff/money?month=' || prev || '#expenses')
  from app.todo, m0 where source = 'expenses_missing:' || prev and done_at is null));
select pg_temp.rep(jsonb_build_object('do', 'add', 'id', id, 'next_on', next_on, 'amount', '22.60')) from r; select pg_temp.rep(jsonb_build_object('do', 'add', 'id', id, 'next_on', next_on)) from r;
select test.eq('one press adds it once, its HST follows the amount', (select string_agg(x.amount_cents || ' ' || x.tax_cents || ' ' || (x.spent_on = r.next_on), ',') from zil.expenses x join r on x.repeat_id = r.id), '2260 260 true');
select test.eq('and the next is a month later', (select x.next_on from zil.expense_repeats x join r using (id)), (select m from m0));
update zil.expenses set no_receipt = true where spent_on >= (select prev from m0) and spent_on < (select m from m0) and receipt_key is null and id not in (select c from e);
select pg_temp.fin('expense_receipt_set', jsonb_build_object('id', e.c, 'do', 'none')) from e;
select test.ok('the To do closes when nothing is missing', (select done_at is not null from app.todo, m0 where source = 'expenses_missing:' || prev));
select test.throws('not before its day', $$ select pg_temp.rep(jsonb_build_object('do', 'add', 'id', (pg_temp.rep(jsonb_build_object('do', 'new', 'vendor', 'Later shop', 'category', 'software', 'amount', '5', 'next_on', app.today() + 9)) ->> 'x'), 'next_on', app.today() + 9)) $$, 'That bill was not found.');
select pg_temp.rep(jsonb_build_object('do', 'skip', 'id', id, 'next_on', m)) from r, m0; select pg_temp.rep(jsonb_build_object('do', 'stop', 'id', id)) from r;
select test.throws('a stopped bill adds nothing', $$ select pg_temp.rep(jsonb_build_object('do', 'add', 'id', id, 'next_on', (select next_on from zil.expense_repeats x where x.id = r.id))) from r $$, 'This bill is stopped.');
select test.eq('the page has it all', (select concat_ws(' ', v -> 'owed_people' -> 0 ->> 'name', v -> 'owed_people' -> 0 ->> 'cents', (select count(*) from jsonb_array_elements(v -> 'repeats') x where x ->> 'vendor' = 'Font shop'), (select string_agg(concat_ws(' ', x ->> 'paid_by', x ->> 'receipt', x ->> 'tax_cents'), ',') from jsonb_array_elements(v -> 'expenses') x where x ->> 'vendor' = 'Paper place'))
  from (select pg_temp.fin('money', jsonb_build_object('month', (select m from m0)), 'Eda Money', 'staff_read') v) q), 'Ben Buyer 5650 1 Ben Buyer true 650');
update zil.company_statements s set status = k.status from keep_ex k where k.month = s.month and k.status <> s.status;
-- a bill of a month that is final goes in today, and its note says which month it was for
insert into zil.company_statements (month, status, lines) select prev, 'final', '[]' from m0 on conflict (month) do update set status = 'final';
select pg_temp.rep(jsonb_build_object('do', 'new', 'vendor', 'Late bill', 'category', 'software', 'amount', '10', 'note', 'Plan B', 'next_on', prev)) from m0;
select pg_temp.rep(jsonb_build_object('do', 'add', 'id', x.id, 'next_on', x.next_on)) from zil.expense_repeats x where vendor = 'Late bill';
select test.eq('added today with its month', (select (spent_on = app.today()) || ' ' || note from zil.expenses where vendor = 'Late bill'), (select 'true Bill of ' || to_char(prev, 'FMMonth YYYY') || '. Plan B' from m0));
select test.eq('and the next is a month later', (select next_on from zil.expense_repeats where vendor = 'Late bill'), (select m from m0));
