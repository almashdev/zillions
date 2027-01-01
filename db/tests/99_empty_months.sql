select test.suite('99 empty months');
-- a month of nothing but zeros asks nobody; the first figure in it does
do $$
declare v_old date := '2019-03-01'; v_src text := 'statement:2019-03-01';
begin
  insert into zil.company_statements (month, lines) values (v_old, app.statement_lines(v_old));
  insert into app.todo (title, source, kind, role) values ('Check and finalise the company statement for March 2019', v_src, 'money', 'admin');
  perform app.statement_draft_job();
  perform test.eq('an empty month lets its To do go', (select count(*) from app.todo where source = v_src and done_at is null), 0::bigint);
  perform test.eq('and stays a draft, so a late bill still fits', (select status from zil.company_statements where month = v_old), 'draft');
  insert into app.payment_unlinked (intent_id, amount_cents, status) values ('int_empty_month', 500, 'SUCCEEDED');
  perform app.statement_draft_job();
  perform test.eq('money that waits for its order brings the To do', (select count(*) from app.todo where source = v_src and done_at is null), 1::bigint);
  delete from app.payment_unlinked where intent_id = 'int_empty_month'; perform app.statement_draft_job();
  insert into zil.expenses (spent_on, category, amount_cents, vendor) values (v_old + 4, (select slug from zil.expense_categories limit 1), 500, 'Tool Co');
  perform app.statement_draft_job(); perform app.statement_draft_job();
  perform test.eq('the first figure brings one To do', (select count(*) from app.todo where source = v_src and done_at is null), 1::bigint);
  perform test.eq('and one email', (select count(*) from zil.email_jobs where dedupe_key = 'company_statement:' || v_old), 1::bigint);
  update app.todo set done_at = now() where source = v_src; perform app.statement_draft_job();
  perform test.eq('one that a person closed stays closed', (select count(*) from app.todo where source = v_src and done_at is null), 0::bigint);
  delete from zil.expenses where spent_on = v_old + 4; delete from app.todo where source like v_src || '%'; delete from zil.company_statements where month = v_old; delete from zil.email_jobs where dedupe_key = 'company_statement:' || v_old;
end $$;
