-- R4: the company monthly statement (money in and out by ledger account, from the orders, refunds, blanks purchase
-- orders, print shop payouts, partner commissions and the expenses Finance records), drafted on the set day for the month
-- before with a To-do and an email for Admin, finalised by Admin (a final month takes no more expenses), as CSV and PDF;
-- reconciliation checks that tie the orders to their payments; cancellation refund tiers as settings; and public
-- referral partner applications (a lead Finance turns into a partner). From the reference platform's company statement
-- (its 0021, 0037, 0058, 0059, 0079) as the sibling platform built it, adapted to Zillions.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into zil.settings (key, value, label) values
  ('money', jsonb_build_object('statement_day', 1),
   'Company statement: the day of the month the statement of the month before is drafted for Admin (1 to 28)'),
  -- your default, confirm: all back before production starts, half once it has started, nothing once shipped
  ('refunds', jsonb_build_object('before_production_pct', 100, 'in_production_pct', 50, 'after_shipping_pct', 0),
   'Cancellation refunds: the share of the amount paid that is suggested back when an order is cancelled before production, during production, and after shipping (a printing fault is always a reprint or a full refund)');

-- ---------------------------------------------------------------- chart of accounts, expenses and the statement
create table zil.gl_accounts (code text primary key check (code ~ '^[0-9]{4}$'), name text not null check (length(name) between 3 and 80));
insert into zil.gl_accounts values
  ('2200', 'Sales tax collected (GST, HST, PST)'), ('4000', 'Sales of Zillions orders'), ('4010', 'Sales of print shop store orders'), ('4900', 'Refunds to customers'),
  ('5000', 'Blank garments (purchase orders)'), ('5100', 'Print shop payouts'), ('5200', 'Shipping and courier'), ('6000', 'Advertising and marketing'),
  ('6010', 'Referral partner commissions'), ('6100', 'Staff wages'), ('6200', 'Software and services'), ('6300', 'Rent and office'), ('6400', 'Bank and payment fees'),
  ('6500', 'Samples and supplies'), ('6900', 'Other expenses');
create table zil.expense_categories (slug text primary key check (slug ~ '^[a-z_]{2,30}$'), label text not null, gl_code text not null references zil.gl_accounts (code), sort integer not null default 0);
create index expense_categories_gl on zil.expense_categories (gl_code);
insert into zil.expense_categories values
  ('shipping', 'Shipping labels and courier', '5200', 1), ('advertising', 'Advertising', '6000', 2), ('wages', 'Wages', '6100', 3), ('software', 'Software and services', '6200', 4),
  ('rent', 'Rent and office', '6300', 5), ('bank', 'Bank and payment fees', '6400', 6), ('samples', 'Samples and supplies', '6500', 7), ('other', 'Other', '6900', 8);
create table zil.expenses (
  id           uuid primary key default gen_random_uuid(),
  spent_on     date not null,
  category     text not null references zil.expense_categories (slug),
  amount_cents bigint not null check (amount_cents > 0 and amount_cents <= 100000000),
  vendor       text not null check (length(vendor) between 2 and 120),
  note         text check (note is null or length(note) <= 300),
  created_by   uuid references app.staff (id) on delete set null,
  created_at   timestamptz not null default now()
);
create index expenses_spent on zil.expenses (spent_on desc);
create index expenses_category on zil.expenses (category);
create index expenses_by on zil.expenses (created_by);
create table zil.company_statements (
  month        date primary key check (extract(day from month) = 1),
  lines        jsonb not null,
  status       text not null default 'draft' check (status in ('draft', 'final')),
  built_at     timestamptz not null default now(),
  finalised_at timestamptz,
  finalised_by uuid references app.staff (id) on delete set null
);
create index company_statements_by on zil.company_statements (finalised_by);
do $$
declare t text;
begin
  foreach t in array array['gl_accounts', 'expense_categories', 'expenses', 'company_statements'] loop
    execute format('alter table zil.%I enable row level security', t);
    execute format('revoke all on zil.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;

create function app.money_role_ok() returns boolean
language sql stable security definer set search_path = '' as $$
  select current_setting('app.staff_role', true) in ('admin', 'finance')
      or exists (select 1 from app.staff where id::text = current_setting('app.staff_id', true) and owner) $$;

create function app.expense_add(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_on date := nullif(p ->> 'spent_on', '')::date; v_cents bigint; v_id uuid;
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  if v_on is null or v_on > (now() at time zone 'America/Toronto')::date then raise exception 'Give the date it was paid (not in the future).' using errcode = '22023'; end if;
  if exists (select 1 from zil.company_statements where month = date_trunc('month', v_on)::date and status = 'final') then raise exception 'That month''s statement is final. Add it to this month with a note.' using errcode = '22023'; end if;
  if coalesce(p ->> 'amount', '') !~ '^[0-9]{1,7}([.][0-9]{1,2})?$' or (p ->> 'amount')::numeric <= 0 then raise exception 'Give the amount in dollars, like 49.95.' using errcode = '22023'; end if;
  v_cents := round((p ->> 'amount')::numeric * 100)::bigint;
  if not exists (select 1 from zil.expense_categories where slug = p ->> 'category') then raise exception 'Choose a category.' using errcode = '22023'; end if;
  if length(btrim(coalesce(p ->> 'vendor', ''))) < 2 then raise exception 'Write who was paid.' using errcode = '22023'; end if;
  insert into zil.expenses (spent_on, category, amount_cents, vendor, note, created_by)
  values (v_on, p ->> 'category', v_cents, left(btrim(p ->> 'vendor'), 120), left(nullif(btrim(p ->> 'note'), ''), 300), nullif(current_setting('app.staff_id', true), '')::uuid)
  returning id into v_id;
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

create function app.expense_remove(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare e zil.expenses;
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  select * into e from zil.expenses where id = (p ->> 'id')::uuid;
  if e.id is null then raise exception 'That expense was not found.' using errcode = '22023'; end if;
  if exists (select 1 from zil.company_statements where month = date_trunc('month', e.spent_on)::date and status = 'final') then raise exception 'That month''s statement is final.' using errcode = '22023'; end if;
  delete from zil.expenses where id = e.id;
  insert into app.audit_log (actor, action, subject, detail) values (current_setting('app.staff_id', true), 'expense.remove', e.id::text, to_jsonb(e));
  return jsonb_build_object('ok', true);
end $$;

-- The lines of one month (Toronto time), each with its ledger account. Money in: what customers paid (Zillions orders
-- and store orders apart) and the sales tax inside it; money out: refunds, blanks purchase orders sent, print shop
-- payouts sent, partner commissions paid, and the expenses by category. Cash for the month, not profit.
create function app.statement_lines(p_month date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with w as (select tstzrange(p_month::timestamp at time zone 'America/Toronto', (p_month + interval '1 month')::timestamp at time zone 'America/Toronto') r,
                    p_month f, (p_month + interval '1 month')::date t),
  paid as (select y.kind, y.amount_cents, o.tax_cents, o.total_cents, coalesce(tn.is_zillions, true) as zil from zil.payments y join zil.orders o on o.id = y.order_id
             left join zil.tenants tn on tn.id = o.tenant_id, w where y.at <@ w.r)
  select jsonb_build_object('month', p_month, 'lines', coalesce(jsonb_agg(x order by x ->> 'gl'), '[]'::jsonb),
    'in_cents', coalesce(sum((x ->> 'cents')::bigint) filter (where x ->> 'side' = 'in'), 0), 'out_cents', coalesce(sum((x ->> 'cents')::bigint) filter (where x ->> 'side' = 'out'), 0),
    'tax_cents', coalesce(sum((x ->> 'cents')::bigint) filter (where x ->> 'side' = 'tax'), 0)) from (
    select jsonb_build_object('gl', '4000', 'label', 'Paid for Zillions orders', 'side', 'in', 'cents', coalesce(sum(amount_cents), 0), 'count', count(*)) x from paid where kind = 'payment' and zil
    union all select jsonb_build_object('gl', '4010', 'label', 'Paid for print shop store orders', 'side', 'in', 'cents', coalesce(sum(amount_cents), 0), 'count', count(*)) from paid where kind = 'payment' and not zil
    union all select jsonb_build_object('gl', '2200', 'label', 'Sales tax inside the payments (owed to the tax offices)', 'side', 'tax', 'cents',
      coalesce(sum(round(amount_cents::numeric * tax_cents / nullif(total_cents, 0))), 0)::bigint, 'count', count(*)) from paid where kind = 'payment'
    union all select jsonb_build_object('gl', '4900', 'label', 'Refunds to customers', 'side', 'out', 'cents', coalesce(sum(amount_cents), 0), 'count', count(*)) from paid where kind = 'refund'
    union all select jsonb_build_object('gl', '5000', 'label', 'Blank garments ordered from providers', 'side', 'out', 'cents', coalesce(sum(po.total_cents), 0), 'count', count(*))
      from zil.blank_purchase_orders po, w where po.sent_at <@ w.r and po.status <> 'cancelled'
    union all select jsonb_build_object('gl', '5100', 'label', 'Print shop payouts sent', 'side', 'out', 'cents', coalesce(sum(p.amount_cents - p.reversed_cents), 0), 'count', count(*))
      from app.payout p, w where p.status = 'sent' and p.sent_at <@ w.r
    union all select jsonb_build_object('gl', '6010', 'label', 'Referral partner commissions paid', 'side', 'out', 'cents', coalesce(sum(c.amount_cents), 0), 'count', count(*))
      from zil.partner_commissions c, w where c.status = 'paid' and c.paid_at <@ w.r
    union all select jsonb_build_object('gl', g.gl_code, 'label', g.label, 'side', 'out', 'cents', sum(e.amount_cents), 'count', count(*))
      from zil.expenses e join zil.expense_categories g on g.slug = e.category, w where e.spent_on >= w.f and e.spent_on < w.t group by g.gl_code, g.label) q $$;

-- Ties to check: each paid order's paid and refunded amounts equal its payments; no payment the provider sent us is
-- left without its order; no shop payout is stuck as failed. Each line names what to open.
create function app.reconcile(p_month date) returns jsonb
language sql stable security definer set search_path = '' as $$
  with w as (select tstzrange(p_month::timestamp at time zone 'America/Toronto', (p_month + interval '1 month')::timestamp at time zone 'America/Toronto') r)
  select jsonb_build_object(
    'orders_checked', (select count(*) from zil.orders o, w where o.paid_at <@ w.r),
    'order_mismatches', (select coalesce(jsonb_agg(jsonb_build_object('number', o.number, 'id', o.id, 'paid_cents', o.paid_cents, 'payments_cents', x.pay, 'refunded_cents', o.refunded_cents, 'refunds_cents', x.ref) order by o.number), '[]'::jsonb)
       from zil.orders o cross join w
       cross join lateral (select coalesce(sum(amount_cents) filter (where kind = 'payment'), 0) pay, coalesce(sum(amount_cents) filter (where kind = 'refund'), 0) ref from zil.payments y where y.order_id = o.id) x
      where o.paid_at <@ w.r and (o.paid_cents <> x.pay or o.refunded_cents <> x.ref)),
    'unlinked_payments', (select count(*) from app.payment_unlinked),
    'failed_payouts', (select count(*) from app.payout where status = 'failed')) $$;

create function app.statement_build(p_month date) returns void
language sql security definer set search_path = '' as $$
  insert into zil.company_statements (month, lines) values (p_month, app.statement_lines(p_month))
  on conflict (month) do update set lines = excluded.lines, built_at = now() where zil.company_statements.status = 'draft' $$;

-- The daily job: on the set day, last month's draft, a To-do and an email for Admin to check and finalise it.
create function app.statement_draft_job() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'America/Toronto')::date; v_month date := (date_trunc('month', (now() at time zone 'America/Toronto')) - interval '1 month')::date;
  v_day integer := least(greatest(coalesce((app.setting('money') ->> 'statement_day')::integer, 1), 1), 28); r jsonb;
begin
  if extract(day from v_today) < v_day or exists (select 1 from zil.company_statements where month = v_month) then return jsonb_build_object('built', false); end if;
  perform app.statement_build(v_month);
  r := app.reconcile(v_month);
  if not exists (select 1 from app.todo where source = 'statement:' || v_month and done_at is null) then
    insert into app.todo (title, priority, source, kind, role, detail, url, due)
    values ('Check and finalise the company statement for ' || to_char(v_month, 'FMMonth YYYY'), 2, 'statement:' || v_month, 'money', 'admin',
      case when jsonb_array_length(r -> 'order_mismatches') > 0 then jsonb_array_length(r -> 'order_mismatches') || ' orders do not tie to their payments: check them first.' else 'Every paid order ties to its payments.' end,
      '/staff/money?month=' || v_month, v_today + 3);
  end if;
  perform app.email_staff('staff_company_statement_ready', jsonb_build_object('month', to_char(v_month, 'FMMonth YYYY'), 'month_iso', v_month::text,
    'mismatches', jsonb_array_length(r -> 'order_mismatches')), 'company_statement:' || v_month);
  return jsonb_build_object('built', true, 'month', v_month);
end $$;

create function app.money_view(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_month date := coalesce(nullif(p ->> 'month', '')::date, date_trunc('month', now() at time zone 'America/Toronto')::date); st zil.company_statements;
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  v_month := date_trunc('month', v_month)::date;
  select * into st from zil.company_statements where month = v_month;
  return jsonb_build_object('month', v_month, 'status', coalesce(st.status, 'live'), 'statement', coalesce(st.lines, app.statement_lines(v_month)), 'finalised_at', st.finalised_at,
    'reconcile', app.reconcile(v_month),
    'expenses', (select coalesce(jsonb_agg(jsonb_build_object('id', e.id, 'spent_on', e.spent_on, 'category', g.label, 'gl', g.gl_code, 'amount_cents', e.amount_cents, 'vendor', e.vendor, 'note', e.note)
                   order by e.spent_on desc, e.created_at desc), '[]'::jsonb)
                 from zil.expenses e join zil.expense_categories g on g.slug = e.category where e.spent_on >= v_month and e.spent_on < v_month + interval '1 month'),
    'categories', (select jsonb_agg(jsonb_build_object('slug', slug, 'label', label, 'gl', gl_code) order by sort) from zil.expense_categories),
    'accounts', (select jsonb_agg(jsonb_build_object('code', code, 'name', name) order by code) from zil.gl_accounts),
    'months', (select coalesce(jsonb_agg(jsonb_build_object('month', month, 'status', status) order by month desc), '[]'::jsonb) from zil.company_statements));
end $$;

create function app.statement_finalise(p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_month date := date_trunc('month', nullif(p ->> 'month', '')::date)::date;
begin
  if v_month is null or v_month >= date_trunc('month', now() at time zone 'America/Toronto')::date then raise exception 'Finalise a month that has ended.' using errcode = '22023'; end if;
  perform app.statement_build(v_month);
  update zil.company_statements set status = 'final', finalised_at = now(), finalised_by = nullif(current_setting('app.staff_id', true), '')::uuid where month = v_month and status = 'draft';
  if not found then raise exception 'That month is already final.' using errcode = '22023'; end if;
  update app.todo set done_at = now() where source = 'statement:' || v_month and done_at is null;
  insert into app.audit_log (actor, action, subject, detail) values (current_setting('app.staff_id', true), 'statement.finalise', v_month::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- cancellation refund tiers
-- What the settings suggest giving back if this order is cancelled now (staff decide; a printing fault is a claim).
create function app.refund_suggestion(p_order uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('stage', st, 'pct', pct, 'cents', greatest(round((o.paid_cents - o.refunded_cents) * pct / 100.0)::bigint, 0))
  from zil.orders o,
  lateral (select case when o.status in ('shipped', 'delivered') then 'after_shipping' when o.status = 'in_production' then 'in_production' else 'before_production' end st) s,
  lateral (select coalesce((app.setting('refunds') ->> (s.st || '_pct'))::numeric, case s.st when 'before_production' then 100 when 'in_production' then 50 else 0 end) pct) t
  where o.id = p_order $$;

select pg_temp.patch_fn('app.order_detail(uuid)'::regprocedure, $o$'payments',$o$, $n$'refund_suggestion', app.refund_suggestion(o.id), 'payments',$n$);

-- ---------------------------------------------------------------- referral partner applications (the public form)
alter table app.lead drop constraint if exists lead_kind_check;
alter table app.lead add constraint lead_kind_check check (kind in ('quote', 'contact', 'supplier', 'game', 'checkout', 'partner'));
select pg_temp.patch_fn('app.lead_create(jsonb)'::regprocedure,
  $o$  elsif v_kind = 'supplier' then$o$,
  $n$  elsif v_kind = 'partner' then
    if nullif(trim(p #>> '{detail,audience}'), '') is null then v_missing := array_append(v_missing, 'who you would send to us'); end if;
  elsif v_kind = 'supplier' then$n$);
select pg_temp.patch_fn('app.lead_create(jsonb)'::regprocedure,
  $o$                  when 'supplier' then 'Print shop application: ' || coalesce(p #>> '{detail,business_name}', '')$o$,
  $n$                  when 'supplier' then 'Print shop application: ' || coalesce(p #>> '{detail,business_name}', '')
                  when 'partner' then 'Partner application: ' || coalesce(nullif(p #>> '{detail,organisation}', ''), v_name)$n$);
select pg_temp.patch_fn('app.lead_create(jsonb)'::regprocedure,
  $o$when 'supplier' then 'print shop application' when 'game'$o$,
  $n$when 'supplier' then 'print shop application' when 'partner' then 'partner application' when 'game'$n$);

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    else raise exception 'That action is not available.'$o$,
  $n$    when 'staff_read:money' then return app.money_view(p);
    when 'staff_do:expense_add' then return app.expense_add(p);
    when 'staff_do:expense_remove' then return app.expense_remove(p);
    when 'admin_do:statement_finalise' then return app.statement_finalise(p);
    when 'staff_read:partner_applications' then
      if v_role not in ('admin', 'finance', 'sales') and not v_owner then raise exception 'This is for Finance and Sales.' using errcode = '42501'; end if;
      return (select coalesce(jsonb_agg(jsonb_build_object('id', l.id, 'name', l.name, 'email', l.email, 'organisation', l.detail ->> 'organisation', 'audience', l.detail ->> 'audience',
        'status', l.status, 'created_at', l.created_at) order by l.created_at desc), '[]'::jsonb) from app.lead l where l.kind = 'partner' and l.status not in ('won', 'lost', 'spam'));
    else raise exception 'That action is not available.'$n$);

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.prokind = 'f' and p.proname = any (array['money_role_ok', 'expense_add', 'expense_remove', 'statement_lines', 'reconcile', 'statement_build',
              'statement_draft_job', 'money_view', 'statement_finalise', 'refund_suggestion']) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

update app.schema_marker set version = 40, applied_at = now();
