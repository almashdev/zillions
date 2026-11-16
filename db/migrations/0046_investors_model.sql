-- R4: Zillions investors, behind one switch (setting investors.enabled, false until Zillions takes investors): the
-- register (an investor and their investments), the investment agreement signed by typed name (kit e-sign), the money
-- received, the monthly Returns (the agreement's formula, paid or reinvested), the yearly statements, the investor's own
-- page by keyed link (investments, Returns, statements, the live model and search traction), and the company model
-- (actuals by month from the ledger accounts, assumptions an Admin saves, the forecast run in src/features/investors/model.ts).
-- From the reference platform's investor register (its 0010, 0210), live model (0420, 0421) and search traction (1507),
-- adapted to Zillions.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into zil.settings (key, value, label) values
  -- your defaults, confirm: off until Zillions takes investors; 15% a year, 6 months of lockup, paid on the 15th, CA$5,000 at least
  ('investors', jsonb_build_object('enabled', false, 'yearly_bps', 1500, 'lockup_months', 6, 'payment_day', 15, 'min_cents', 500000),
   'Investors: the switch (enabled true or false), the yearly percentage in basis points (1500 = 15%), the lockup months with no Return, the day of the next month a Return is paid, and the smallest investment in cents'),
  ('finance_model', jsonb_build_object('inputs', '{}'::jsonb),
   'Company model: the assumptions an Admin saves on Money > Model (blank fields use the actual months or the defaults)');

-- ---------------------------------------------------------------- the register
create table zil.investors (
  id            uuid primary key default gen_random_uuid(),
  name          text not null check (length(name) between 2 and 120),
  email         text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone         text check (phone is null or length(phone) <= 30),
  status        text not null default 'active' check (status in ('active', 'closed')),
  portal_sha256 text not null unique check (portal_sha256 ~ '^[0-9a-f]{64}$'),
  notes         text check (notes is null or length(notes) <= 1000),
  created_by    uuid references app.staff (id) on delete set null,
  created_at    timestamptz not null default now()
);
create unique index investors_email on zil.investors (lower(email));
create index investors_by on zil.investors (created_by);
create sequence zil.investment_number_seq;
create table zil.investments (
  id                 uuid primary key default gen_random_uuid(),
  number             text not null unique default 'INV-' || lpad(nextval('zil.investment_number_seq')::text, 4, '0'),
  investor_id        uuid not null references zil.investors (id) on delete restrict,
  amount_cents       bigint not null check (amount_cents between 1 and 10000000000),
  yearly_bps         integer not null check (yearly_bps between 1 and 10000),
  lockup_months      integer not null check (lockup_months between 0 and 60),
  payment_day        integer not null check (payment_day between 1 and 28),
  reinvest_months    integer check (reinvest_months is null or reinvest_months between 0 and 600),
  status             text not null default 'draft' check (status in ('draft', 'sent', 'signed', 'active', 'ended', 'void')),
  sign_request_id    uuid references app.sign_request (id) on delete set null,
  signed_at          timestamptz,
  invested_on        date,
  lockup_end         date,
  ended_on           date,
  received_reference text check (received_reference is null or length(received_reference) between 3 and 120),
  created_by         uuid references app.staff (id) on delete set null,
  created_at         timestamptz not null default now(),
  check (status not in ('active', 'ended') or (invested_on is not null and lockup_end is not null))
);
create index investments_investor on zil.investments (investor_id, created_at desc);
create index investments_sign on zil.investments (sign_request_id);
create index investments_by on zil.investments (created_by);
create table zil.investor_returns (
  investment_id  uuid not null references zil.investments (id) on delete restrict,
  month          date not null check (extract(day from month) = 1),
  opening_cents  bigint not null,
  days_earning   integer not null check (days_earning between 1 and 31),
  days_in_month  integer not null check (days_in_month between 28 and 31),
  return_cents   bigint not null check (return_cents >= 0),
  mode           text not null check (mode in ('pay', 'reinvest')),
  payment_date   date,
  paid_at        timestamptz,
  paid_reference text check (paid_reference is null or length(paid_reference) between 3 and 120),
  paid_by        uuid references app.staff (id) on delete set null,
  created_at     timestamptz not null default now(),
  primary key (investment_id, month)
);
create index investor_returns_due on zil.investor_returns (payment_date) where mode = 'pay' and paid_at is null;
create index investor_returns_by on zil.investor_returns (paid_by);
-- search traction: one row a month from the Search Console totals, so investors see the trend
create table zil.search_traction (
  month       date primary key check (extract(day from month) = 1),
  clicks      bigint not null default 0,
  impressions bigint not null default 0,
  pages       integer not null default 0,
  stored_at   timestamptz not null default now()
);
do $$
declare t text;
begin
  foreach t in array array['investors', 'investments', 'investor_returns', 'search_traction'] loop
    execute format('alter table zil.%I enable row level security', t);
    execute format('revoke all on zil.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;
revoke all on sequence zil.investment_number_seq from public, anon, authenticated;

-- the investment agreement (kit e-sign): your default text, confirm with a lawyer before the first investor
insert into app.agreement_version (kind, version, title, body, body_sha256)
select 'investment_agreement', 1, 'Investment agreement', b, app.sha256_hex(b) from (select $t$# Investment agreement

This agreement is between Zillions (the company) and {{investor_name}} (the investor). It starts on the day it is signed.

## The investment
- The investor lends the company {{amount}} (the Invested Amount). The Investment Date is the day the company receives the money.
- The company uses the money to run and grow the Zillions business.

## The Return
- For the first {{lockup_months}} months from the Investment Date (the Lockup Period) no Return is earned.
- From the end of the Lockup Period, each calendar month earns one twelfth of {{yearly_pct}} a year on the Invested Amount at the start of the month, pro-rated by days for a part month, rounded to the cent.
- Returns are {{reinvest}}. A paid Return is paid on day {{payment_day}} of the next month. A reinvested Return is added to the Invested Amount on the last day of its month.

## Statements
- The investor's private page shows every Return as it is earned, each payment, and a statement for each year.

## Ending
- After the Lockup Period either side may end this agreement with 60 days' written notice. The company then pays back the Invested Amount and every Return earned and not yet paid.

Investment: {{number}}
Investor: {{investor_name}}
$t$::text) x(b);

-- ---------------------------------------------------------------- rules
create function app.investors_on() returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce((app.setting('investors') ->> 'enabled')::boolean, false) $$;

create function app.investors_need_on() returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.investors_on() then raise exception 'Investors are off. An Admin turns them on in Settings, investors.' using errcode = '22023'; end if;
end $$;

-- One Return Month: round(invested x bps x days / (120000 x days in month)), as src/features/investors/returns.ts
create function app.investor_return_cents(p_opening bigint, p_bps integer, p_days integer, p_dim integer) returns bigint
language sql immutable set search_path = '' as $$ select round(p_opening::numeric * p_bps * p_days / (120000::numeric * p_dim))::bigint $$;

-- Every ended month of every active investment gets its Return once (the daily job; safe to run again).
create function app.investor_accrue(p_upto date default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare i zil.investments; m date; v_last date := coalesce(p_upto, (date_trunc('month', now() at time zone 'America/Toronto') - interval '1 month')::date);
  v_open bigint; v_first date; v_end date; v_days integer; v_dim integer; v_n integer; v_mode text; v_next date; v_count integer := 0;
begin
  for i in select * from zil.investments where status in ('active', 'ended') and lockup_end is not null order by created_at loop
    m := date_trunc('month', i.lockup_end)::date;
    while m <= v_last and (i.ended_on is null or m <= i.ended_on) loop
      if not exists (select 1 from zil.investor_returns where investment_id = i.id and month = m) then
        v_dim := extract(day from (m + interval '1 month - 1 day'))::integer;
        v_first := greatest(m, i.lockup_end);
        v_end := least((m + interval '1 month - 1 day')::date, coalesce(i.ended_on, 'infinity'::date));
        v_days := v_end - v_first + 1;
        if v_days > 0 then
          select i.amount_cents + coalesce(sum(return_cents) filter (where mode = 'reinvest'), 0), count(*) into v_open, v_n from zil.investor_returns where investment_id = i.id and month < m;
          v_mode := case when i.reinvest_months is null or v_n < i.reinvest_months then 'reinvest' else 'pay' end;
          v_next := (m + interval '1 month')::date;
          insert into zil.investor_returns (investment_id, month, opening_cents, days_earning, days_in_month, return_cents, mode, payment_date)
          values (i.id, m, v_open, v_days, v_dim, app.investor_return_cents(v_open, i.yearly_bps, v_days, v_dim), v_mode,
                  case when v_mode = 'pay' then v_next + (least(i.payment_day, extract(day from (v_next + interval '1 month - 1 day'))::integer) - 1) end);
          v_count := v_count + 1;
        end if;
      end if;
      m := (m + interval '1 month')::date;
    end loop;
  end loop;
  return v_count;
end $$;

-- The daily job: Returns for the month that ended, a To-do for Finance for the Returns due to pay in the next 3 days,
-- the month's search traction, and on January 2 each investor's statement for the year before.
create function app.investors_job() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_today date := (now() at time zone 'America/Toronto')::date; v_n integer := 0; v_due bigint; v_count integer; r record;
begin
  insert into zil.search_traction (month, clicks, impressions, pages)
  select date_trunc('month', v_today)::date, coalesce(sum(clicks), 0), coalesce(sum(impressions), 0), count(*) filter (where clicks > 0) from app.gsc_page_totals
  on conflict (month) do update set clicks = excluded.clicks, impressions = excluded.impressions, pages = excluded.pages, stored_at = now();
  if not app.investors_on() then return jsonb_build_object('on', false); end if;
  v_n := app.investor_accrue();
  select coalesce(sum(return_cents), 0), count(*) into v_due, v_count from zil.investor_returns where mode = 'pay' and paid_at is null and return_cents > 0 and payment_date <= v_today + 3;
  if v_count > 0 and not exists (select 1 from app.todo where source = 'investor_returns:' || v_today and done_at is null) then
    insert into app.todo (title, priority, source, kind, role, detail, url, due)
    values ('Pay ' || v_count || ' investor Return' || case when v_count = 1 then '' else 's' end || ' (' || app.money(v_due) || ')', 1, 'investor_returns:' || v_today, 'money', 'finance',
      'Send each by bank transfer, then record it on the investor''s page.', '/staff/investors', v_today + 3);
    perform app.email_staff('staff_investor_returns_due', jsonb_build_object('count', v_count, 'amount', app.money(v_due)), 'investor_returns_due:' || v_today);
  end if;
  if extract(month from v_today) = 1 and extract(day from v_today) = 2 then
    for r in select distinct v.id, v.name, v.email from zil.investors v join zil.investments i on i.investor_id = v.id where i.status in ('active', 'ended') and i.invested_on < make_date(extract(year from v_today)::integer, 1, 1) loop
      perform app.email_enqueue('investor_year_statement', r.email, jsonb_build_object('investor_name', r.name, 'year', extract(year from v_today)::integer - 1), 'transactional',
        'investor_year:' || r.id || ':' || (extract(year from v_today)::integer - 1));
    end loop;
  end if;
  return jsonb_build_object('on', true, 'returns_added', v_n, 'due', v_count);
end $$;

create function app.investment_json(i zil.investments) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', i.id, 'number', i.number, 'amount_cents', i.amount_cents, 'yearly_bps', i.yearly_bps, 'lockup_months', i.lockup_months, 'payment_day', i.payment_day,
    'reinvest_months', i.reinvest_months, 'status', i.status, 'signed_at', i.signed_at, 'invested_on', i.invested_on, 'lockup_end', i.lockup_end, 'ended_on', i.ended_on,
    'invested_now_cents', i.amount_cents + coalesce(x.reinvested, 0), 'earned_cents', coalesce(x.earned, 0), 'paid_cents', coalesce(x.paid, 0), 'owing_cents', coalesce(x.owing, 0),
    'returns', coalesce(x.rows, '[]'::jsonb))
  from (select sum(return_cents) earned, sum(return_cents) filter (where mode = 'reinvest') reinvested, sum(return_cents) filter (where mode = 'pay' and paid_at is not null) paid,
               sum(return_cents) filter (where mode = 'pay' and paid_at is null) owing,
               jsonb_agg(jsonb_build_object('month', month, 'opening_cents', opening_cents, 'days', days_earning, 'days_in_month', days_in_month, 'return_cents', return_cents, 'mode', mode,
                 'payment_date', payment_date, 'paid_at', paid_at) order by month desc) rows
          from zil.investor_returns where investment_id = i.id) x $$;

create function app.investor_json(v zil.investors) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', v.id, 'name', v.name, 'email', v.email, 'phone', v.phone, 'status', v.status, 'notes', v.notes, 'created_at', v.created_at,
    'investments', coalesce((select jsonb_agg(app.investment_json(i) order by i.created_at desc) from zil.investments i where i.investor_id = v.id), '[]'::jsonb)) $$;

create function app.investors_view() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  return jsonb_build_object('on', app.investors_on(), 'settings', app.setting('investors'),
    'investors', (select coalesce(jsonb_agg(app.investor_json(v) order by v.created_at desc), '[]'::jsonb) from zil.investors v),
    'due', (select coalesce(jsonb_agg(jsonb_build_object('investment_id', r.investment_id, 'number', i.number, 'investor', v.name, 'investor_id', v.id, 'month', r.month, 'return_cents', r.return_cents,
               'payment_date', r.payment_date) order by r.payment_date, i.number), '[]'::jsonb)
            from zil.investor_returns r join zil.investments i on i.id = r.investment_id join zil.investors v on v.id = i.investor_id where r.mode = 'pay' and r.paid_at is null and r.return_cents > 0));
end $$;

-- Admin adds or changes an investor. A new investor (or a new key) gets the private page link by email; only its hash is kept.
create function app.investor_save(p jsonb, p_staff uuid, p_portal_sha256 text default null, p_portal_token text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v zil.investors; v_email text := lower(btrim(coalesce(p ->> 'email', '')));
begin
  perform app.investors_need_on();
  if p ->> 'id' is null then
    if p_portal_sha256 is null then raise exception 'A new investor needs a page key.' using errcode = '22023'; end if;
    if length(btrim(coalesce(p ->> 'name', ''))) < 2 then raise exception 'Write the investor''s full name.' using errcode = '22023'; end if;
    if v_email !~ '^[^@\s]+@[^@\s]+\.[^@\s]+$' then raise exception 'Write the investor''s email.' using errcode = '22023'; end if;
    if exists (select 1 from zil.investors where lower(email) = v_email) then raise exception 'An investor with that email is already on the register.' using errcode = '22023'; end if;
    insert into zil.investors (name, email, phone, notes, portal_sha256, created_by)
    values (left(btrim(p ->> 'name'), 120), v_email, left(nullif(btrim(p ->> 'phone'), ''), 30), left(nullif(btrim(p ->> 'notes'), ''), 1000), p_portal_sha256, p_staff) returning * into v;
  else
    update zil.investors set name = coalesce(left(nullif(btrim(p ->> 'name'), ''), 120), name), email = coalesce(nullif(v_email, ''), email), phone = coalesce(left(nullif(btrim(p ->> 'phone'), ''), 30), phone),
        notes = coalesce(left(nullif(btrim(p ->> 'notes'), ''), 1000), notes), status = coalesce(nullif(p ->> 'status', ''), status), portal_sha256 = coalesce(p_portal_sha256, portal_sha256)
      where id = (p ->> 'id')::uuid returning * into v;
    if v.id is null then raise exception 'That investor is not on the register.' using errcode = '22023'; end if;
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'investor.save', v.id::text, jsonb_build_object('status', v.status, 'new_key', p_portal_sha256 is not null));
  if p_portal_sha256 is not null and p_portal_token is not null and app.sha256_hex(p_portal_token) = p_portal_sha256 then
    perform app.email_enqueue('investor_welcome', v.email, jsonb_build_object('investor_name', v.name, 'portal_token', p_portal_token), 'transactional', 'investor_welcome:' || v.id || ':' || left(p_portal_sha256, 12));
  end if;
  return jsonb_build_object('ok', true, 'id', v.id);
end $$;

-- Admin adds an investment (a draft): the amount, and the terms from the settings unless given.
create function app.investment_add(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s jsonb := app.setting('investors'); v zil.investors; i zil.investments; v_cents bigint;
begin
  perform app.investors_need_on();
  select * into v from zil.investors where id = (p ->> 'investor_id')::uuid and status = 'active';
  if v.id is null then raise exception 'Choose an active investor.' using errcode = '22023'; end if;
  if coalesce(p ->> 'amount', '') !~ '^[0-9]{1,8}([.][0-9]{1,2})?$' then raise exception 'Give the amount in dollars, like 25000.' using errcode = '22023'; end if;
  v_cents := round((p ->> 'amount')::numeric * 100)::bigint;
  if v_cents < coalesce((s ->> 'min_cents')::bigint, 500000) then raise exception 'The smallest investment is %.', app.money(coalesce((s ->> 'min_cents')::bigint, 500000)) using errcode = '22023'; end if;
  insert into zil.investments (investor_id, amount_cents, yearly_bps, lockup_months, payment_day, reinvest_months, created_by)
  values (v.id, v_cents, coalesce(nullif(p ->> 'yearly_bps', '')::integer, (s ->> 'yearly_bps')::integer, 1500), coalesce(nullif(p ->> 'lockup_months', '')::integer, (s ->> 'lockup_months')::integer, 6),
          coalesce(nullif(p ->> 'payment_day', '')::integer, (s ->> 'payment_day')::integer, 15),
          case p ->> 'returns' when 'reinvest' then null when 'switch' then greatest(coalesce(nullif(p ->> 'reinvest_months', '')::integer, 12), 1) else 0 end, p_staff)
  returning * into i;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'investment.add', i.id::text, jsonb_build_object('amount_cents', i.amount_cents, 'bps', i.yearly_bps));
  return jsonb_build_object('ok', true, 'id', i.id, 'number', i.number);
end $$;

-- What the agreement shows for an investment (the server makes the sign link from it).
create function app.investment_agreement_fields(p_id uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare i zil.investments; v zil.investors;
begin
  perform app.investors_need_on();
  select * into i from zil.investments where id = p_id;
  if i.id is null or i.status not in ('draft', 'sent') then raise exception 'Only a draft or sent investment takes an agreement link.' using errcode = '22023'; end if;
  select * into v from zil.investors where id = i.investor_id;
  return jsonb_build_object('investment_id', i.id, 'investor_id', v.id, 'signer_name', v.name, 'signer_email', v.email, 'fields', jsonb_build_object('investor_name', v.name, 'number', i.number,
    'amount', app.money(i.amount_cents), 'yearly_pct', rtrim(rtrim(to_char(i.yearly_bps / 100.0, 'FM990.00'), '0'), '.') || '%', 'lockup_months', i.lockup_months::text, 'payment_day', i.payment_day::text,
    'reinvest', case when i.reinvest_months is null then 'reinvested' when i.reinvest_months = 0 then 'paid monthly' else 'reinvested for the first ' || i.reinvest_months || ' months, then paid monthly' end));
end $$;

create function app.investment_agreement_link(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i zil.investments; v zil.investors; v_req uuid := (p ->> 'sign_request_id')::uuid;
begin
  perform app.investors_need_on();
  select * into i from zil.investments where id = (p ->> 'id')::uuid for update;
  if i.id is null or i.status not in ('draft', 'sent') then raise exception 'Only a draft or sent investment takes an agreement link.' using errcode = '22023'; end if;
  if not exists (select 1 from app.sign_request where id = v_req and subject = 'investment:' || i.id and status = 'open' and token_sha256 = app.sha256_hex(p ->> 'token')) then
    raise exception 'That agreement link does not belong to this investment.' using errcode = '42501';
  end if;
  update app.sign_request set status = 'void', closed_at = now(), closed_reason = 'replaced by a new link' where id = i.sign_request_id and status = 'open' and id <> v_req;
  update zil.investments set status = 'sent', sign_request_id = v_req where id = i.id;
  select * into v from zil.investors where id = i.investor_id;
  perform app.email_enqueue('investor_agreement', v.email, jsonb_build_object('investor_name', v.name, 'number', i.number, 'amount', app.money(i.amount_cents), 'sign_token', p ->> 'token'),
    'transactional', 'investor_agreement:' || v_req);
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'investment.agreement_sent', i.id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true);
end $$;

-- A signed agreement: the investment waits for its money, Finance gets a To-do, both sides are told.
create function app.investment_signed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare i zil.investments; v zil.investors;
begin
  if new.subject not like 'investment:%' then return new; end if;
  update zil.investments set status = 'signed', signed_at = now(), sign_request_id = new.id where id = substr(new.subject, 12)::uuid and status in ('draft', 'sent') returning * into i;
  if i.id is null then return new; end if;
  select * into v from zil.investors where id = i.investor_id;
  insert into app.todo (title, priority, source, kind, role, detail, url, due)
  values ('Record the money received for investment ' || i.number, 2, 'investment:' || i.id, 'money', 'finance', v.name || ' signed for ' || app.money(i.amount_cents) || '.', '/staff/investors/' || v.id,
          (now() at time zone 'America/Toronto')::date + 7);
  perform app.email_enqueue('investor_agreement_signed', v.email, jsonb_build_object('investor_name', v.name, 'number', i.number, 'amount', app.money(i.amount_cents)), 'transactional', 'investor_signed:' || i.id);
  perform app.email_staff('staff_investment_signed', jsonb_build_object('investor_name', v.name, 'investor_id', v.id, 'number', i.number, 'amount', app.money(i.amount_cents)), 'staff_investment_signed:' || i.id);
  return new;
end $$;
revoke all on function app.investment_signed() from public, anon, authenticated;
create trigger investment_signed after update of status on app.sign_request for each row when (new.status = 'signed' and old.status is distinct from 'signed') execute function app.investment_signed();

-- Finance records the money received: the Investment Date is that day and the lockup runs from it.
create function app.investment_received(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i zil.investments; v zil.investors; v_on date := nullif(p ->> 'received_on', '')::date; v_ref text := btrim(coalesce(p ->> 'reference', ''));
begin
  perform app.investors_need_on();
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  select * into i from zil.investments where id = (p ->> 'id')::uuid for update;
  if i.id is null or i.status <> 'signed' then raise exception 'Only a signed investment can be marked received.' using errcode = '22023'; end if;
  if v_on is null or v_on > (now() at time zone 'America/Toronto')::date then raise exception 'Give the day the money arrived (not in the future).' using errcode = '22023'; end if;
  if length(v_ref) < 3 then raise exception 'Enter the transfer reference.' using errcode = '22023'; end if;
  update zil.investments set status = 'active', invested_on = v_on, lockup_end = (v_on + make_interval(months => lockup_months))::date, received_reference = left(v_ref, 120) where id = i.id returning * into i;
  update app.todo set done_at = now() where source = 'investment:' || i.id and done_at is null;
  select * into v from zil.investors where id = i.investor_id;
  perform app.email_enqueue('investor_investment_received', v.email, jsonb_build_object('investor_name', v.name, 'number', i.number, 'amount', app.money(i.amount_cents),
    'invested_on', to_char(i.invested_on, 'FMMonth FMDD, YYYY'), 'lockup_end', to_char(i.lockup_end, 'FMMonth FMDD, YYYY')), 'transactional', 'investor_received:' || i.id);
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'investment.received', i.id::text, jsonb_build_object('on', v_on, 'reference', v_ref));
  return jsonb_build_object('ok', true);
end $$;

-- Finance records a paid Return (sent by bank transfer).
create function app.investor_return_pay(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r zil.investor_returns; i zil.investments; v zil.investors; v_ref text := btrim(coalesce(p ->> 'reference', ''));
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  if length(v_ref) < 3 then raise exception 'Enter the transfer reference.' using errcode = '22023'; end if;
  update zil.investor_returns set paid_at = now(), paid_reference = left(v_ref, 120), paid_by = p_staff
   where investment_id = (p ->> 'investment_id')::uuid and month = (p ->> 'month')::date and mode = 'pay' and paid_at is null returning * into r;
  if r.investment_id is null then raise exception 'That Return is not waiting to be paid.' using errcode = '22023'; end if;
  select * into i from zil.investments where id = r.investment_id;
  select * into v from zil.investors where id = i.investor_id;
  perform app.email_enqueue('investor_return_paid', v.email, jsonb_build_object('investor_name', v.name, 'number', i.number, 'amount', app.money(r.return_cents),
    'month', to_char(r.month, 'FMMonth YYYY'), 'reference', left(v_ref, 120)), 'transactional', 'investor_paid:' || i.id || ':' || r.month);
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'investor.return_paid', i.id::text, jsonb_build_object('month', r.month, 'cents', r.return_cents, 'reference', v_ref));
  return jsonb_build_object('ok', true, 'paid_cents', r.return_cents);
end $$;

-- Admin voids a draft or sent investment, or ends an active one on a date (Returns stop after it).
create function app.investment_close(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i zil.investments; v_on date := nullif(p ->> 'ended_on', '')::date;
begin
  select * into i from zil.investments where id = (p ->> 'id')::uuid for update;
  if i.id is null then raise exception 'That investment was not found.' using errcode = '22023'; end if;
  if i.status in ('draft', 'sent') then
    update zil.investments set status = 'void' where id = i.id;
    update app.sign_request set status = 'void', closed_at = now(), closed_reason = 'investment voided' where id = i.sign_request_id and status = 'open';
  elsif i.status = 'active' then
    if v_on is null or v_on < i.invested_on then raise exception 'Give the day it ended (on or after the Investment Date).' using errcode = '22023'; end if;
    update zil.investments set status = 'ended', ended_on = v_on where id = i.id;
  else raise exception 'That investment is already closed.' using errcode = '22023';
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'investment.close', i.id::text, jsonb_build_object('from', i.status, 'ended_on', v_on));
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- the company model and search traction
-- Each month from the first payment (at most 36 back) to this month: the ledger-account totals of the company statement,
-- the paid orders, and the investor money in and out. The forecast itself runs in src/features/investors/model.ts.
create function app.finance_model_actuals() returns jsonb
language sql stable security definer set search_path = '' as $$
  with t as (select date_trunc('month', now() at time zone 'America/Toronto')::date cur),
  f as (select greatest(coalesce(date_trunc('month', min(y.at) at time zone 'America/Toronto')::date, t.cur), (t.cur - interval '36 months')::date) first from zil.payments y, t group by t.cur),
  ms as (select generate_series(f.first, t.cur, interval '1 month')::date m from f, t)
  select coalesce(jsonb_agg(jsonb_build_object('month', ms.m, 'complete', ms.m < t.cur,
      'orders', (select count(*) from zil.orders o where o.paid_at >= ms.m::timestamp at time zone 'America/Toronto' and o.paid_at < (ms.m + interval '1 month')::timestamp at time zone 'America/Toronto'),
      'gl', (select coalesce(jsonb_object_agg(g, c), '{}'::jsonb) from (select x ->> 'gl' g, sum((x ->> 'cents')::bigint) c from jsonb_array_elements(app.statement_lines(ms.m) -> 'lines') x group by 1) q),
      'investor_capital_cents', (select coalesce(sum(amount_cents), 0) from zil.investments i where i.invested_on >= ms.m and i.invested_on < ms.m + interval '1 month'),
      'investor_returns_cents', (select coalesce(sum(return_cents), 0) from zil.investor_returns r where r.mode = 'pay' and r.month = (ms.m - interval '1 month')::date)) order by ms.m), '[]'::jsonb)
  from ms, t $$;

create function app.finance_model_data() returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('inputs', coalesce(app.setting('finance_model') -> 'inputs', '{}'::jsonb), 'actuals', app.finance_model_actuals(),
    'investors', (select coalesce(jsonb_agg(jsonb_build_object('invested_cents', i.amount_cents, 'yearly_bps', i.yearly_bps, 'lockup_end_date', i.lockup_end, 'status', i.status,
                    'reinvest', i.reinvest_months is null)), '[]'::jsonb) from zil.investments i where i.status = 'active'),
    'search', (select coalesce(jsonb_agg(jsonb_build_object('month', month, 'clicks', clicks, 'impressions', impressions, 'pages', pages) order by month), '[]'::jsonb)
                 from (select * from zil.search_traction order by month desc limit 12) s)) $$;

create function app.finance_model_view() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
begin
  if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
  return app.finance_model_data();
end $$;

create function app.finance_model_save(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if jsonb_typeof(p -> 'inputs') is distinct from 'object' or length((p -> 'inputs')::text) > 20000 then raise exception 'The assumptions could not be read.' using errcode = '22023'; end if;
  update zil.settings set value = jsonb_set(value, '{inputs}', p -> 'inputs'), updated_at = now(), updated_by = p_staff where key = 'finance_model';
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'finance_model.save', 'finance_model', p -> 'inputs');
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- the investor's own page (keyed link)
create function app.investor_portal(p_sha256 text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.investor_json(v) - 'notes' || jsonb_build_object('settings', app.setting('investors'), 'model', app.finance_model_data(),
      'years', (select coalesce(jsonb_agg(distinct extract(year from r.month)::integer), '[]'::jsonb) from zil.investor_returns r join zil.investments i on i.id = r.investment_id where i.investor_id = v.id),
      'sign', (select coalesce(jsonb_agg(jsonb_build_object('number', i.number, 'status', i.status)), '[]'::jsonb) from zil.investments i where i.investor_id = v.id and i.status = 'sent'))
    from zil.investors v where v.portal_sha256 = p_sha256 and v.status = 'active' and app.investors_on() $$;

-- A year's statement of one investor: per investment, the Invested Amount at the start, the Returns earned, reinvested
-- and paid, and the Invested Amount at the end.
create function app.investor_statement(p_sha256 text, p_year integer) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', v.name, 'year', p_year, 'investments', coalesce(jsonb_agg(jsonb_build_object('number', i.number, 'invested_on', i.invested_on, 'yearly_bps', i.yearly_bps,
      'opening_cents', i.amount_cents + coalesce((select sum(return_cents) from zil.investor_returns r where r.investment_id = i.id and r.mode = 'reinvest' and r.month < make_date(p_year, 1, 1)), 0),
      'earned_cents', coalesce(y.earned, 0), 'reinvested_cents', coalesce(y.reinvested, 0), 'paid_cents', coalesce(y.paid, 0), 'owing_cents', coalesce(y.owing, 0),
      'closing_cents', i.amount_cents + coalesce((select sum(return_cents) from zil.investor_returns r where r.investment_id = i.id and r.mode = 'reinvest' and r.month < make_date(p_year + 1, 1, 1)), 0),
      'months', coalesce(y.rows, '[]'::jsonb)) order by i.number) filter (where i.id is not null), '[]'::jsonb))
  from zil.investors v
  left join zil.investments i on i.investor_id = v.id and i.status in ('active', 'ended') and i.invested_on < make_date(p_year + 1, 1, 1)
  left join lateral (select sum(return_cents) earned, sum(return_cents) filter (where mode = 'reinvest') reinvested, sum(return_cents) filter (where mode = 'pay' and paid_at is not null) paid,
                            sum(return_cents) filter (where mode = 'pay' and paid_at is null) owing,
                            jsonb_agg(jsonb_build_object('month', month, 'return_cents', return_cents, 'mode', mode, 'paid', paid_at is not null) order by month) rows
                       from zil.investor_returns r where r.investment_id = i.id and extract(year from r.month) = p_year) y on true
  where v.portal_sha256 = p_sha256 and v.status = 'active' and app.investors_on() group by v.id, v.name $$;

-- ---------------------------------------------------------------- the door
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    else raise exception 'That action is not available.'$o$,
  $n$    when 'staff_read:investors' then return app.investors_view();
    when 'staff_read:investor' then
      if not app.money_role_ok() then raise exception 'This is for Finance and Admin.' using errcode = '42501'; end if;
      return (select app.investor_json(v) from zil.investors v where v.id = (p ->> 'id')::uuid);
    when 'admin_do:investor_save' then return app.investor_save(p - 'portal_sha256' - 'portal_token', p_staff, p ->> 'portal_sha256', p ->> 'portal_token');
    when 'admin_do:investment_add' then return app.investment_add(p, p_staff);
    when 'admin_read:investment_agreement_fields' then return app.investment_agreement_fields((p ->> 'id')::uuid);
    when 'admin_do:investment_agreement_link' then return app.investment_agreement_link(p, p_staff);
    when 'admin_do:investment_close' then return app.investment_close(p, p_staff);
    when 'staff_do:investment_received' then return app.investment_received(p, p_staff);
    when 'staff_do:investor_return_pay' then return app.investor_return_pay(p, p_staff);
    when 'staff_read:finance_model' then return app.finance_model_view();
    when 'admin_do:finance_model_save' then return app.finance_model_save(p, p_staff);
    else raise exception 'That action is not available.'$n$);

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype and p.proname = any (array['investors_on', 'investors_need_on', 'investor_return_cents', 'investor_accrue',
              'investors_job', 'investment_json', 'investor_json', 'investors_view', 'investor_save', 'investment_add', 'investment_agreement_fields', 'investment_agreement_link',
              'investment_received', 'investor_return_pay', 'investment_close', 'finance_model_actuals', 'finance_model_data', 'finance_model_view', 'finance_model_save',
              'investor_portal', 'investor_statement']) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

update app.schema_marker set version = 46, applied_at = now();
