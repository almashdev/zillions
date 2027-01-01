-- 0214 A company statement asks for a person only when it has figures (REQ-120). Zillions had no order yet, and two statements
-- of nothing but zeros waited for an Admin for weeks. A month without a figure stays a draft, with no To do and no email, so a late bill
-- can still be added to it. When a figure arrives, the To do and the email come then.
-- Test: db/tests/99_empty_months.sql.
create or replace function app.statement_draft_job() returns jsonb
language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_today date := app.today(); v_last date := (date_trunc('month', app.today()) - interval '1 month')::date;
  v_day integer := least(greatest(coalesce((app.setting('money') ->> 'statement_day')::integer, 1), 1), 28); v_built boolean := false; v_month date; v_lines jsonb; r jsonb; v_wrong integer;
begin
  if extract(day from v_today) >= v_day and not exists (select 1 from zil.company_statements where month = v_last) then
    perform app.statement_build(v_last); v_built := true;
  end if;
  for v_month in select month from zil.company_statements where status = 'draft' and month <= v_last order by month loop
    perform app.statement_build(v_month);
    select lines into v_lines from zil.company_statements where month = v_month;
    r := app.reconcile(v_month); v_wrong := jsonb_array_length(r -> 'order_mismatches');
    if v_wrong = 0 and jsonb_array_length(r -> 'payout_unmatched') = 0 and not exists (select 1 from app.payment_unlinked where resolution is null) -- money that is not in the lines yet
       and not jsonb_path_exists(v_lines, '$.lines[*].cents ? (@ != 0)') then
      update app.todo set done_at = now(), source = source || ':empty' where source = 'statement:' || v_month and done_at is null;
      continue;
    end if;
    continue when exists (select 1 from app.todo where source = 'statement:' || v_month); -- also one a person closed: it asks once
    insert into app.todo (title, priority, source, kind, role, detail, url, due)
    values ('Check and finalise the company statement for ' || to_char(v_month, 'FMMonth YYYY'), 2, 'statement:' || v_month, 'money', 'admin',
      case when v_wrong > 0 then v_wrong || ' orders do not tie to their payments: check them first.' else 'Every paid order ties to its payments.' end, '/staff/money?month=' || v_month, v_today + 3);
    perform app.email_staff('staff_company_statement_ready', jsonb_build_object('month', to_char(v_month, 'FMMonth YYYY'), 'month_iso', v_month::text, 'mismatches', v_wrong), 'company_statement:' || v_month);
  end loop;
  return jsonb_build_object('built', v_built, 'month', v_last);
end $$;

update app.schema_marker set version = 214, applied_at = now();
