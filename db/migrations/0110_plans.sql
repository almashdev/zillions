-- 0110 REQ-039 (almash REQ-115): Free and Pro for the stores of print shops. Part 1 is the kit's plans.sql.tmpl (0.52.0) with the
-- settings and the emails of this site; part 2 joins it to the own domain of a store (0038). Pro is the own domain and nothing else.
-- Tests: db/tests/99_plans.sql, db/tests/18_store_domain_plan.sql, tests/unit/plans.test.ts.
--
-- Who has a plan is a `subject` (the store, the company site, the owner, the staff member: the business's own uuid). Who pays is a
-- `party_id` of app.payment_customer. No row means the free plan. Every price, limit, grace day and retry is in ONE settings row,
-- app.plan_setting; a subject may hold one live plan per `family` (most brands use the one family `site`).
--
-- One period is never charged twice:
--   app.plan_charge holds one row per subscription and period (unique), with the amount fixed when it is made.
--   The provider's idempotency key is the charge row and its attempt. The attempt moves on ONLY after a refusal the payment ledger
--   (app.payment) shows or the bank names; an answer nobody saw (a crash, a time-out) is asked again with the SAME key.
--   A tick claims a subscription under a row lock with a 10 minute lease; before it charges, the ledger is read: money already
--   taken for that period settles it. A pay link open for the period is closed first.
--   A claim older than the lease holds nobody up: the owner can still stop the plan, and money that comes in after that goes back.
--   Money that arrives for a period that is already paid, or for a plan that ended, opens one staff To do to refund it.
--
-- Hooks a brand replaces with the same signature: app.plan_config() (settings kept elsewhere), app.plan_tell(jsonb) (its own emails).

create table app.plan_setting (
  one        boolean primary key default true check (one),
  value      jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by uuid
);
insert into app.plan_setting (value) values ($j${
  "on": true, "currency": "cad", "grace_days": 7, "retry_hours": [24, 72, 120], "warn_days": 2,
  "plans": [
    {"key": "free", "family": "site", "name": "Free", "blurb": "Your store on a zillions.ink address.", "price_cents": 0, "period": "month", "active": true, "features": [], "limits": {}},
    {"key": "pro", "family": "site", "name": "Pro", "blurb": "The same store on your own web address.", "price_cents": 1500, "period": "month", "active": true, "features": ["own_domain"], "limits": {}}
  ]
}$j$);

create sequence app.plan_charge_number start 1001;
revoke all on sequence app.plan_charge_number from public, anon, authenticated;

create table app.plan_subscription (
  id          uuid primary key default gen_random_uuid(),
  subject     uuid not null,
  family      text not null check (family ~ '^[a-z][a-z0-9_]{1,30}$'),
  plan        text not null check (plan ~ '^[a-z][a-z0-9_]{1,30}$'),
  source      text not null check (source in ('card', 'granted')),
  -- pending: the first payment is not in. active, past_due (a renewal failed, inside the grace). ended: back on free.
  status      text not null check (status in ('pending', 'active', 'past_due', 'ended')),
  party_id    uuid,
  email       text,
  name        text,
  price_cents bigint not null check (price_cents >= 0),
  currency    text not null default 'cad' check (currency ~ '^[a-z]{3}$'),
  period      text not null default 'month' check (period in ('month', 'year')),
  -- a period ends at anchor + (its number - anchor_no) months, so the 31st stays the 31st
  anchor      timestamptz,
  anchor_no   integer not null default 0,
  periods     integer not null default 0 check (periods >= 0),
  period_end  timestamptz,
  cancel_at_period_end boolean not null default false,
  failed_at   timestamptz,
  grace_until timestamptz,
  next_try_at timestamptz,
  claimed_at  timestamptz,
  granted_by  uuid,
  note        text check (length(note) <= 300),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now(),
  ended_at    timestamptz,
  end_reason  text check (end_reason in ('cancelled', 'unpaid', 'replaced', 'abandoned', 'grant_over', 'grant_removed', 'closed')),
  check (source <> 'card' or (party_id is not null and price_cents > 0)),
  check (status not in ('active', 'past_due') or source = 'granted' or (anchor is not null and period_end is not null)),
  check ((status = 'ended') = (ended_at is not null))
);
create unique index plan_subscription_live on app.plan_subscription (subject, family) where status in ('active', 'past_due');
create unique index plan_subscription_pending on app.plan_subscription (subject, family) where status = 'pending';
create index plan_subscription_due on app.plan_subscription (period_end) where status in ('active', 'past_due');
create index plan_subscription_subject on app.plan_subscription (subject, created_at desc);

create table app.plan_charge (
  id              uuid primary key default gen_random_uuid(),
  subscription_id uuid not null references app.plan_subscription (id) on delete cascade,
  period_no       integer not null check (period_no >= 1),
  -- the receipt number, and the `reference` of the payment ledger
  number          text not null unique default 'PLAN-' || nextval('app.plan_charge_number'),
  amount_cents    bigint not null check (amount_cents > 0),
  status          text not null default 'open' check (status in ('open', 'paid', 'void')),
  attempt         integer not null default 1 check (attempt >= 1),
  period_start    timestamptz,
  period_end      timestamptz,
  payment_id      uuid unique references app.payment (id),
  paid_at         timestamptz,
  link_until      timestamptz,
  doubt_since     timestamptz,
  last_error      text,
  created_at      timestamptz not null default now(),
  unique (subscription_id, period_no),
  check ((status = 'paid') = (payment_id is not null))
);

-- What happened, once each (the dedupe key): the receipts, notices and staff To dos are sent from here in the same transaction.
create table app.plan_event (
  id              bigint generated always as identity primary key,
  at              timestamptz not null default now(),
  subscription_id uuid not null references app.plan_subscription (id) on delete cascade,
  kind            text not null,
  dedupe          text not null unique,
  data            jsonb not null default '{}'::jsonb
);
create index plan_event_subscription on app.plan_event (subscription_id, at desc);

-- ---------------------------------------------------------------- the settings row
-- The price and the grace days are the Admin's settings of print shop stores (white_label): one place, read here.
create function app.plan_config() returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select value || jsonb_build_object('grace_days', coalesce((w ->> 'domain_grace_days')::integer, 7),
      'plans', (select jsonb_agg(case when x ->> 'key' = 'pro' then x || jsonb_build_object('price_cents', coalesce((w ->> 'domain_price_cents')::bigint, 1500)) else x end order by n)
                  from jsonb_array_elements(value -> 'plans') with ordinality as p(x, n)))
    from app.plan_setting, app.setting('white_label') w where one $$;
create function app.plan_row(p_key text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select x from jsonb_array_elements(app.plan_config() -> 'plans') x where x ->> 'key' = p_key $$;
create function app.plan_free(p_family text) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select x from jsonb_array_elements(app.plan_config() -> 'plans') x where x ->> 'family' = p_family and (x ->> 'price_cents')::bigint = 0 limit 1 $$;

-- Refuses a settings row the rules below could not run on, in plain words.
create function app.plan_config_check(v jsonb) returns void language plpgsql stable set search_path = app, pg_temp as $$
declare x jsonb; f text; keys text[]; n integer;
begin
  if jsonb_typeof(v -> 'on') is distinct from 'boolean' or coalesce(v ->> 'currency', '') <> 'cad' then raise exception 'Say if plans are on. The currency is cad: the card charge knows no other yet.' using errcode = '22023'; end if;
  if coalesce(v ->> 'grace_days', '') !~ '^[0-9]{1,2}$' or coalesce(v ->> 'warn_days', '') !~ '^[0-9]{1,2}$' then raise exception 'The grace days and the reminder days are whole numbers from 0 to 99.' using errcode = '22023'; end if;
  if jsonb_typeof(v -> 'retry_hours') is distinct from 'array' or jsonb_array_length(v -> 'retry_hours') > 10
     or exists (select 1 from jsonb_array_elements_text(v -> 'retry_hours') h where h !~ '^[1-9][0-9]{0,2}$') then raise exception 'The retry hours are a list of whole hours, like 24, 72, 120.' using errcode = '22023'; end if;
  if jsonb_typeof(v -> 'plans') is distinct from 'array' then raise exception 'Add at least one free plan.' using errcode = '22023'; end if;
  for x in select * from jsonb_array_elements(v -> 'plans') loop
    if coalesce(x ->> 'key', '') !~ '^[a-z][a-z0-9_]{1,30}$' or coalesce(x ->> 'family', '') !~ '^[a-z][a-z0-9_]{1,30}$' then raise exception 'A plan needs a key and a family in small letters.' using errcode = '22023'; end if;
    if length(coalesce(x ->> 'name', '')) not between 1 and 40 or length(coalesce(x ->> 'blurb', '')) > 200 then raise exception 'A plan name is 1 to 40 letters and its line at most 200.' using errcode = '22023'; end if;
    if coalesce(x ->> 'price_cents', '') !~ '^[0-9]{1,8}$' or coalesce(x ->> 'period', '') not in ('month', 'year') then raise exception '%: the price is whole cents, for a month or a year.', x ->> 'name' using errcode = '22023'; end if;
    if jsonb_typeof(x -> 'active') is distinct from 'boolean' or jsonb_typeof(x -> 'features') is distinct from 'array' or jsonb_typeof(x -> 'limits') is distinct from 'object' then
      raise exception '%: say if it is on sale, its features and its limits.', x ->> 'name' using errcode = '22023'; end if;
    if exists (select 1 from jsonb_each_text(x -> 'limits') l where l.value is not null and l.value !~ '^[0-9]{1,7}$') then raise exception '%: a limit is a whole number, or empty for no limit.', x ->> 'name' using errcode = '22023'; end if;
  end loop;
  if (select count(distinct y ->> 'key') from jsonb_array_elements(v -> 'plans') y) <> jsonb_array_length(v -> 'plans') then raise exception 'Two plans have the same key.' using errcode = '22023'; end if;
  if jsonb_array_length(v -> 'plans') = 0 then raise exception 'Add at least one free plan.' using errcode = '22023'; end if;
  for f in select distinct y ->> 'family' from jsonb_array_elements(v -> 'plans') y loop
    select count(*) into n from jsonb_array_elements(v -> 'plans') y where y ->> 'family' = f and (y ->> 'price_cents')::bigint = 0;
    if n <> 1 then raise exception 'Each family of plans has exactly one free plan (%).', f using errcode = '22023'; end if;
    -- a limit left out of one plan would read as "no limit" by accident
    select array_agg(distinct k) into keys from jsonb_array_elements(v -> 'plans') y, jsonb_object_keys(y -> 'limits') k where y ->> 'family' = f;
    if exists (select 1 from jsonb_array_elements(v -> 'plans') y where y ->> 'family' = f and not (y -> 'limits') ?& coalesce(keys, '{}')) then
      raise exception 'Every plan of a family names the same limits (empty for no limit).' using errcode = '22023'; end if;
  end loop;
end $$;

create function app.plan_need_admin(p_staff uuid) returns void language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from app.staff s where s.id = p_staff and s.active and coalesce((s.owner or s.role = 'admin'), false)) then raise exception 'This is for administrators.' using errcode = '42501'; end if;
end $$;

-- ---------------------------------------------------------------- what a subject has now
-- A renewal the tick has not reached yet keeps the plan on, but never longer than the grace days.
create function app.plan_is_live(s app.plan_subscription) returns boolean language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce(case s.status
    when 'active' then s.period_end is null or s.period_end > now()
      or (s.source = 'card' and not s.cancel_at_period_end and s.period_end > now() - make_interval(days => (app.plan_config() ->> 'grace_days')::integer))
    when 'past_due' then s.grace_until > now() end, false) $$;
create function app.plan_of(p_subject uuid, p_family text default 'site') returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select coalesce((select app.plan_row(s.plan) from app.plan_subscription s where s.subject = p_subject and s.family = p_family and s.status in ('active', 'past_due') and app.plan_is_live(s)), app.plan_free(p_family)) $$;

-- Does this subject's plan include the feature? A feature no plan names is a typing mistake, so it raises and never answers.
create function app.plan_allows(p_subject uuid, p_feature text) returns boolean language plpgsql stable security definer set search_path = app, pg_temp as $$
begin
  if not exists (select 1 from jsonb_array_elements(app.plan_config() -> 'plans') x where x -> 'features' ? p_feature) then raise exception 'No plan has the feature %.', p_feature using errcode = '22023'; end if;
  return exists (select 1 from (select distinct x ->> 'family' as f from jsonb_array_elements(app.plan_config() -> 'plans') x) fam where app.plan_of(p_subject, fam.f) -> 'features' ? p_feature);
end $$;
-- The number this subject's plan allows; null means no limit.
create function app.plan_limit(p_subject uuid, p_key text) returns integer language plpgsql stable security definer set search_path = app, pg_temp as $$
declare f text;
begin
  select x ->> 'family' into f from jsonb_array_elements(app.plan_config() -> 'plans') x where x -> 'limits' ? p_key order by 1 limit 1;
  if f is null then raise exception 'No plan has the limit %.', p_key using errcode = '22023'; end if;
  return (app.plan_of(p_subject, f) -> 'limits' ->> p_key)::integer;
end $$;

-- ---------------------------------------------------------------- receipts and notices
-- The shop's own emails (0038), and a To do for Finance about money to give back or to look up.
create function app.plan_tell(p jsonb) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare
  t zil.tenants; d text := 'FMMonth FMDD, YYYY'; k text := p ->> 'kind'; v_money text := app.money(coalesce((p ->> 'amount_cents')::bigint, 0));
  v_end text := to_char((p ->> 'period_end')::timestamptz at time zone 'America/Toronto', d); v_grace text := to_char((p ->> 'grace_until')::timestamptz at time zone 'America/Toronto', d);
begin
  select * into t from zil.tenants where id = (p ->> 'subject')::uuid;
  if k in ('refund_due', 'in_doubt') then
    insert into app.todo (title, due, priority, source, kind, role, url, object_id)
    values (case when k = 'refund_due' then format('Give back %s: %s was paid for a Pro month that needed no payment (%s)', v_money, p ->> 'number', coalesce(t.name, 'store'))
                 else format('Look up payment %s (%s) at the card provider: no answer for a day', p ->> 'number', v_money) end,
            (now() at time zone 'America/Toronto')::date, 1, 'plan:' || (p ->> 'dedupe'), 'money', 'finance', '/staff/stores', t.id::text);
    return;
  end if;
  if t.id is null then return; end if;
  case
    when k = 'started' or (k = 'renewed' and coalesce((p ->> 'resumed')::boolean, false)) then
      perform app.store_tell(t, 'shop_domain_on', jsonb_build_object('resumed', k = 'renewed', 'store_url', app.tenant_brand(t) ->> 'origin', 'receipt', p ->> 'number', 'amount', v_money, 'date', v_end), 'plan:' || (p ->> 'dedupe'));
    when k in ('renewed', 'resumed') then
      perform app.store_tell(t, 'shop_domain_renewed', jsonb_build_object('kept', k = 'resumed', 'receipt', p ->> 'number', 'amount', v_money, 'date', v_end), 'plan:' || (p ->> 'dedupe'));
    when k = 'granted' then perform app.store_tell(t, 'shop_domain_included', jsonb_build_object('date', v_end, 'live', app.store_domain_live(t)), 'plan:' || (p ->> 'dedupe'));
    when k = 'canceling' then perform app.store_tell(t, 'shop_domain_ending', jsonb_build_object('date', v_end), 'plan:' || (p ->> 'dedupe'));
    when k = 'payment_failed' then perform app.store_tell(t, 'shop_domain_payment_failed', jsonb_build_object('date', v_grace), 'plan:' || (p ->> 'dedupe'));
    when k = 'last_days' then perform app.store_tell(t, 'shop_domain_last_days', jsonb_build_object('date', v_grace), 'plan:' || (p ->> 'dedupe'));
    when k = 'ended' then
      perform app.store_tell(t, 'shop_domain_ended', '{}'::jsonb, 'plan:' || (p ->> 'dedupe'));
      perform app.activity_add('changed', 'store', t.id::text, 'Pro ended for ' || t.name || ': back on its free address', '/staff/stores');
    else null;
  end case;
end $$;

create function app.plan_log(s app.plan_subscription, p_kind text, p_dedupe text, p_data jsonb default '{}'::jsonb) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare v jsonb;
begin
  v := jsonb_build_object('kind', p_kind, 'dedupe', p_dedupe, 'subscription_id', s.id, 'subject', s.subject, 'plan', s.plan, 'plan_name', coalesce(app.plan_row(s.plan) ->> 'name', s.plan), 'email', s.email, 'name', s.name,
    'amount_cents', s.price_cents, 'currency', s.currency, 'period_end', s.period_end, 'grace_until', s.grace_until) || p_data;
  insert into app.plan_event (subscription_id, kind, dedupe, data) values (s.id, p_kind, p_dedupe, v) on conflict (dedupe) do nothing;
  if found then perform app.plan_tell(v); end if;
  perform app.live_bump(array['plans']);
end $$;

-- ---------------------------------------------------------------- the money
create function app.plan_end(p_id uuid, p_reason text) returns app.plan_subscription language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription; v_open app.plan_charge;
begin
  select * into s from app.plan_subscription where id = p_id;
  -- a charge whose answer nobody saw: staff look it up with the provider, because no tick asks again
  for v_open in select * from app.plan_charge where subscription_id = p_id and status = 'open' and (doubt_since is not null or s.claimed_at is not null) loop
    perform app.plan_log(s, 'in_doubt', 'doubt:' || v_open.id, jsonb_build_object('number', v_open.number));
  end loop;
  update app.payment_request r set status = 'canceled' from app.plan_charge c where c.subscription_id = p_id and c.status = 'open' and r.reference = c.number and r.status = 'open';
  update app.plan_charge set status = 'void' where subscription_id = p_id and status = 'open';
  update app.plan_subscription set status = 'ended', ended_at = now(), end_reason = p_reason, claimed_at = null, next_try_at = null, updated_at = now() where id = p_id and status <> 'ended' returning * into s;
  return s;
end $$;

-- Settle a charge from the payment ledger: the one place that turns money into a paid period. Safe to call again.
-- Returns {paid, repeat, refund}. Lock order everywhere: the subscription, then its charge.
create function app.plan_settle(p_number text) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription; c app.plan_charge; y app.payment; o app.plan_subscription; x app.payment; v_first boolean; v_step interval;
begin
  select u.* into s from app.plan_subscription u join app.plan_charge k on k.subscription_id = u.id where k.number = p_number;
  if not found then return jsonb_build_object('paid', false, 'reason', 'unknown'); end if;
  -- a first payment can end another plan of the same owner: one at a time per owner, as in plan_start
  if s.periods = 0 then perform pg_advisory_xact_lock(hashtextextended('plan:' || s.subject || ':' || s.family, 0)); end if;
  select * into s from app.plan_subscription where id = s.id for update;
  select * into c from app.plan_charge where number = p_number for update;
  -- every payment beyond the one that paid the period goes back
  for x in select * from app.payment where reference = p_number and kind = 'charge' and status = 'succeeded' and refunded_cents = 0 and c.status = 'paid' and id <> c.payment_id loop
    perform app.plan_log(s, 'refund_due', 'refund:' || x.id, jsonb_build_object('number', c.number, 'payment_id', x.id, 'amount_cents', x.captured_cents));
  end loop;
  if c.status = 'paid' then return jsonb_build_object('paid', true, 'repeat', true); end if;
  select * into y from app.payment where reference = p_number and kind = 'charge' and status = 'succeeded' and refunded_cents = 0 and captured_cents >= c.amount_cents and currency = s.currency order by created_at limit 1;
  if y.id is null then return jsonb_build_object('paid', false, 'reason', 'not_paid'); end if;
  v_first := s.periods = 0;
  select * into o from app.plan_subscription where subject = s.subject and family = s.family and status in ('active', 'past_due') and id <> s.id for update;
  if s.status = 'ended' and (not v_first or o.id is not null or s.end_reason = 'closed') then
    -- the plan was over, or another one had taken its place, when this money came in
    perform app.plan_log(s, 'refund_due', 'refund:' || y.id, jsonb_build_object('number', c.number, 'payment_id', y.id, 'amount_cents', y.captured_cents));
    return jsonb_build_object('paid', false, 'reason', 'over', 'refund', true);
  end if;
  v_step := case s.period when 'year' then interval '1 year' else interval '1 month' end;
  if v_first then
    if o.id is not null then perform app.plan_end(o.id, 'replaced'); end if;
    update app.plan_subscription set status = 'active', ended_at = null, end_reason = null, anchor = now(), anchor_no = 0, periods = 1, period_end = now() + v_step, updated_at = now() where id = s.id returning * into s;
    update app.plan_charge set status = 'paid', payment_id = y.id, paid_at = now(), period_start = s.anchor, period_end = s.period_end, link_until = null where id = c.id returning * into c;
    perform app.plan_log(s, 'started', 'paid:' || c.id, jsonb_build_object('number', c.number, 'amount_cents', c.amount_cents, 'period_start', c.period_start));
  else
    -- a late payment pays the period that fell due: the days of grace were days of service
    update app.plan_charge set status = 'paid', payment_id = y.id, paid_at = now(), link_until = null, doubt_since = null where id = c.id returning * into c;
    update app.plan_subscription set status = 'active', periods = c.period_no, period_end = c.period_end, failed_at = null, grace_until = null, next_try_at = null, claimed_at = null, updated_at = now() where id = s.id returning * into s;
    perform app.plan_log(s, 'renewed', 'paid:' || c.id, jsonb_build_object('number', c.number, 'amount_cents', c.amount_cents, 'period_start', c.period_start, 'resumed', c.attempt > 1));
  end if;
  update app.payment_request set status = 'canceled' where reference = c.number and status = 'open';
  return jsonb_build_object('paid', true, 'plan', s.plan, 'period_end', s.period_end);
end $$;

-- Start a paid plan, or pay an overdue month with another card. p: subject, plan, party_id, email, name, token_sha256 (a pay link's).
-- The caller has checked that this person may buy for the subject. Answers what the pay link needs (kit/plans startPlanPurchase).
create function app.plan_start(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare
  v_plan jsonb := app.plan_row(p ->> 'plan'); v_subject uuid := (p ->> 'subject')::uuid; v_party uuid := (p ->> 'party_id')::uuid; v_email text := lower(nullif(btrim(p ->> 'email'), ''));
  s app.plan_subscription; n app.plan_subscription; c app.plan_charge; v_req uuid; v_until timestamptz := now() + interval '30 minutes';
begin
  if v_subject is null or v_party is null or coalesce(p ->> 'token_sha256', '') !~ '^[0-9a-f]{64}$' then raise exception 'A plan needs its owner, its payer and a pay link.' using errcode = '22023'; end if;
  if v_plan is null or (v_plan ->> 'price_cents')::bigint = 0 then raise exception 'Choose a paid plan.' using errcode = 'P0001'; end if;
  perform pg_advisory_xact_lock(hashtextextended('plan:' || v_subject || ':' || (v_plan ->> 'family'), 0));
  select * into s from app.plan_subscription where subject = v_subject and family = v_plan ->> 'family' and status in ('active', 'past_due') for update;
  if s.claimed_at > now() - interval '10 minutes' then raise exception 'A payment for your plan is being taken right now. Try again in a few minutes.' using errcode = 'P0001'; end if;
  if s.status = 'past_due' and s.plan = v_plan ->> 'key' then
    select * into c from app.plan_charge where subscription_id = s.id and status = 'open' for update;
    -- the bank may have taken the last charge: the tick asks again first, so the month is never paid twice
    if c.doubt_since is not null then raise exception 'We are asking the bank about your last payment. Try again in about 15 minutes.' using errcode = 'P0001'; end if;
    update app.plan_subscription set party_id = v_party, email = coalesce(v_email, email), name = coalesce(nullif(btrim(p ->> 'name'), ''), name), updated_at = now() where id = s.id;
  else
    if s.plan = v_plan ->> 'key' and (s.source = 'card' or app.plan_is_live(s)) then raise exception 'You are on this plan already.' using errcode = 'P0001'; end if;
    if not (app.plan_config() ->> 'on')::boolean or not (v_plan ->> 'active')::boolean then raise exception 'This plan is not on sale right now.' using errcode = 'P0001'; end if;
    select * into n from app.plan_subscription where subject = v_subject and family = v_plan ->> 'family' and status = 'pending' for update;
    if n.id is not null then
      select * into c from app.plan_charge where subscription_id = n.id;
      -- paid a moment ago, and only the answer was lost
      if (app.plan_settle(c.number) ->> 'paid')::boolean then return jsonb_build_object('paid', true); end if;
      if n.plan <> v_plan ->> 'key' or n.price_cents <> (v_plan ->> 'price_cents')::bigint or n.party_id <> v_party then perform app.plan_end(n.id, 'abandoned'); n := null; end if;
    end if;
    if n.id is null then
      insert into app.plan_subscription (subject, family, plan, source, status, party_id, email, name, price_cents, currency, period)
      values (v_subject, v_plan ->> 'family', v_plan ->> 'key', 'card', 'pending', v_party, v_email, nullif(btrim(p ->> 'name'), ''), (v_plan ->> 'price_cents')::bigint, app.plan_config() ->> 'currency', v_plan ->> 'period') returning * into n;
      insert into app.plan_charge (subscription_id, period_no, amount_cents) values (n.id, 1, n.price_cents) returning * into c;
    end if;
    s := n;
  end if;
  update app.payment_request set status = 'canceled' where reference = c.number and status = 'open';
  insert into app.payment_request (token_sha256, reference, party_id, kind, amount_cents, reason, expires_at)
  values (p ->> 'token_sha256', c.number, v_party, 'charge', c.amount_cents, (v_plan ->> 'name') || ' plan, one ' || s.period, v_until) returning id into v_req;
  update app.plan_charge set link_until = v_until where id = c.id;
  return jsonb_build_object('paid', false, 'payreq_id', v_req, 'reference', c.number, 'amount_cents', c.amount_cents, 'currency', s.currency, 'title', (v_plan ->> 'name') || ' plan, one ' || s.period,
    'party', jsonb_build_object('id', v_party, 'email', v_email, 'name', p ->> 'name'), 'customer_id', (select customer_id from app.payment_customer where party_id = v_party));
end $$;

-- A refused renewal: past due inside the grace days, tried again on the schedule, told once.
create function app.plan_refused(p_charge uuid, p_error text) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription; c app.plan_charge; v_hours text;
begin
  update app.plan_charge set attempt = attempt + 1, doubt_since = null, last_error = left(p_error, 300) where id = p_charge and status = 'open' returning * into c;
  if c.id is null then return; end if;
  v_hours := app.plan_config() -> 'retry_hours' ->> (c.attempt - 2);
  update app.plan_subscription set status = 'past_due', failed_at = coalesce(failed_at, now()), claimed_at = null, updated_at = now(),
      grace_until = coalesce(grace_until, now() + make_interval(days => (app.plan_config() ->> 'grace_days')::integer)),
      next_try_at = case when v_hours is null then 'infinity'::timestamptz else coalesce(failed_at, now()) + make_interval(hours => v_hours::integer) end
    where id = c.subscription_id returning * into s;
  perform app.plan_log(s, 'payment_failed', 'failed:' || c.id, jsonb_build_object('number', c.number, 'amount_cents', c.amount_cents, 'error', left(p_error, 200)));
end $$;

-- The renewals to charge now, claimed for this caller (10 minutes). Two ticks at once never get the same one.
create function app.plan_renew_claim(p_limit integer default 50) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription; c app.plan_charge; k app.payment_customer; v jsonb := '[]'::jsonb;
begin
  -- one row at a time until enough are claimed: a row that settles or is refused here moves on and never ends the run for the ones behind it
  while jsonb_array_length(v) < greatest(1, least(coalesce(p_limit, 50), 500)) loop
    select * into s from app.plan_subscription u where status in ('active', 'past_due') and source = 'card' and not cancel_at_period_end and period_end <= now()
             and (next_try_at is null or next_try_at <= now()) and (claimed_at is null or claimed_at < now() - interval '10 minutes')
             -- not while the person is paying this period on a link
             and not exists (select 1 from app.plan_charge pc where pc.subscription_id = u.id and pc.status = 'open' and pc.link_until > now())
           order by period_end limit 1 for update skip locked;
    exit when not found;
    -- the tick was away for longer than the grace days, so the plan was off: the new period starts today, missed months are never charged
    if s.status = 'active' and not app.plan_is_live(s) and not exists (select 1 from app.plan_charge where subscription_id = s.id and period_no = s.periods + 1) then
      update app.plan_subscription set anchor = now(), anchor_no = periods, period_end = now() where id = s.id returning * into s;
    end if;
    insert into app.plan_charge (subscription_id, period_no, amount_cents, period_start, period_end)
    values (s.id, s.periods + 1, s.price_cents, s.period_end, s.anchor + (s.periods + 1 - s.anchor_no) * case s.period when 'year' then interval '1 year' else interval '1 month' end)
    on conflict (subscription_id, period_no) do nothing;
    select * into c from app.plan_charge where subscription_id = s.id and period_no = s.periods + 1 for update;
    continue when (app.plan_settle(c.number) ->> 'paid')::boolean;
    update app.payment_request set status = 'canceled' where reference = c.number and status = 'open';
    select * into k from app.payment_customer where party_id = s.party_id and method_id is not null;
    if k.party_id is null then perform app.plan_refused(c.id, 'There is no card on file.'); continue; end if;
    update app.plan_subscription set claimed_at = now(), updated_at = now() where id = s.id;
    v := v || jsonb_build_object('charge_id', c.id, 'attempt', c.attempt, 'charge_key', 'plan:' || c.id || ':' || c.attempt, 'reference', c.number, 'amount_cents', c.amount_cents, 'currency', s.currency, 'party_id', s.party_id,
      'customer_id', k.customer_id, 'method_id', k.method_id, 'title', coalesce(app.plan_row(s.plan) ->> 'name', s.plan) || ' plan, one ' || s.period);
  end loop;
  return v;
end $$;

-- What the charge came to. p: charge_id, attempt, reason, error. The ledger decides, not the caller: money there pays the period;
-- a refusal the ledger shows (or a reason only a bank gives) is a refusal; anything else is unknown and is asked again with the same key.
create function app.plan_renew_result(p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription; c app.plan_charge; v jsonb;
begin
  select u.* into s from app.plan_subscription u join app.plan_charge k on k.subscription_id = u.id where k.id = (p ->> 'charge_id')::uuid for update of u;
  select * into c from app.plan_charge where id = (p ->> 'charge_id')::uuid for update;
  if c.id is null then raise exception 'There is no such plan payment.' using errcode = 'P0002'; end if;
  v := app.plan_settle(c.number);
  if (v ->> 'paid')::boolean or (v ->> 'refund')::boolean then return v || jsonb_build_object('result', case when (v ->> 'paid')::boolean then 'paid' else 'refund' end); end if;
  if c.status <> 'open' or c.attempt <> (p ->> 'attempt')::integer or s.claimed_at is null then return jsonb_build_object('result', 'stale'); end if;
  if coalesce(p ->> 'reason', '') in ('authentication_required', 'card_declined', 'expired_card', 'insufficient_funds', 'incorrect_cvc', 'no_saved_card')
     or exists (select 1 from app.payment y where y.reference = c.number and y.status in ('failed', 'canceled') and y.updated_at >= s.claimed_at) then
    perform app.plan_refused(c.id, coalesce(nullif(p ->> 'error', ''), 'The card was declined.'));
    return jsonb_build_object('result', 'refused');
  end if;
  update app.plan_charge set doubt_since = coalesce(doubt_since, now()), last_error = left(p ->> 'error', 300) where id = c.id;
  return jsonb_build_object('result', 'unknown');
end $$;

-- The tick, before the renewals: first payments whose answer was lost, plans that end, reminders, money to give back.
create function app.plan_sweep() returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription; r record; v_ended integer := 0; v_settled integer := 0;
begin
  for r in select distinct c.number from app.plan_charge c join app.payment y on y.reference = c.number and y.kind = 'charge' and y.status = 'succeeded' and y.refunded_cents = 0
            where c.created_at > now() - interval '90 days' and y.id is distinct from c.payment_id and not exists (select 1 from app.plan_event e where e.dedupe = 'refund:' || y.id) order by c.number loop
    if (app.plan_settle(r.number) ->> 'paid')::boolean then v_settled := v_settled + 1; end if;
  end loop;
  for s in select * from app.plan_subscription where status = 'past_due' and (claimed_at is null or claimed_at < now() - interval '10 minutes') and grace_until > now() and grace_until <= now() + make_interval(days => (app.plan_config() ->> 'warn_days')::integer) for update skip locked loop
    perform app.plan_log(s, 'last_days', 'last:' || s.id || ':' || s.periods);
  end loop;
  for s in select * from app.plan_subscription u where (claimed_at is null or claimed_at < now() - interval '10 minutes')
             and ((status = 'active' and period_end <= now() and (cancel_at_period_end or source = 'granted')) or (status = 'past_due' and grace_until <= now())
               -- the provider never answered about this charge in all the grace days: it is not asked again
               or (status = 'active' and source = 'card' and not app.plan_is_live(u) and exists (select 1 from app.plan_charge pc where pc.subscription_id = u.id and pc.status = 'open' and pc.doubt_since < now() - interval '1 day'))) for update skip locked loop
    -- somebody is on the pay page for the overdue month: they get an hour, however often the page is opened
    continue when s.grace_until > now() - interval '1 hour' and exists (select 1 from app.plan_charge where subscription_id = s.id and status = 'open' and link_until > now());
    s := app.plan_end(s.id, case when s.source = 'granted' then 'grant_over' when s.status = 'past_due' or not s.cancel_at_period_end then 'unpaid' else 'cancelled' end);
    perform app.plan_log(s, 'ended', 'ended:' || s.id, jsonb_build_object('reason', s.end_reason));
    v_ended := v_ended + 1;
  end loop;
  for s in select * from app.plan_subscription where status = 'pending' and updated_at < now() - interval '3 days' for update skip locked loop perform app.plan_end(s.id, 'abandoned'); end loop;
  for r in select u as sub, c.number, c.id from app.plan_charge c join app.plan_subscription u on u.id = c.subscription_id where c.status = 'open' and c.doubt_since < now() - interval '1 day' loop
    perform app.plan_log(r.sub, 'in_doubt', 'doubt:' || r.id, jsonb_build_object('number', r.number));
  end loop;
  return jsonb_build_object('ended', v_ended, 'settled', v_settled);
end $$;

-- ---------------------------------------------------------------- the owner of the plan
-- Stop at the end of the paid period; an overdue plan, or p_now (the account closes), stops at once.
create function app.plan_cancel(p_subject uuid, p_family text default 'site', p_now boolean default false) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription;
begin
  perform pg_advisory_xact_lock(hashtextextended('plan:' || p_subject || ':' || p_family, 0));
  if p_now then perform app.plan_end(u.id, 'closed') from app.plan_subscription u where u.subject = p_subject and u.family = p_family and u.status = 'pending'; end if;
  select * into s from app.plan_subscription where subject = p_subject and family = p_family and status in ('active', 'past_due') for update;
  if s.id is null and p_now then return jsonb_build_object('ok', true, 'status', 'ended'); end if;
  if s.id is null then raise exception 'There is no paid plan to stop.' using errcode = 'P0001'; end if;
  if s.claimed_at > now() - interval '10 minutes' then raise exception 'A payment for your plan is being taken right now. Try again in a few minutes.' using errcode = 'P0001'; end if;
  if s.source = 'granted' and not p_now then raise exception 'This plan was included for you, so there is nothing to stop.' using errcode = 'P0001'; end if;
  if s.status = 'past_due' or p_now then
    s := app.plan_end(s.id, case when p_now then 'closed' else 'cancelled' end);
    perform app.plan_log(s, 'ended', 'ended:' || s.id, jsonb_build_object('reason', s.end_reason));
  elsif not s.cancel_at_period_end then
    update app.plan_subscription set cancel_at_period_end = true, updated_at = now() where id = s.id returning * into s;
    perform app.plan_log(s, 'canceling', 'canceling:' || s.id || ':' || extract(epoch from now()));
  end if;
  return jsonb_build_object('ok', true, 'status', s.status, 'period_end', s.period_end);
end $$;
create function app.plan_resume(p_subject uuid, p_family text default 'site') returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription;
begin
  update app.plan_subscription set cancel_at_period_end = false, updated_at = now()
   where subject = p_subject and family = p_family and status = 'active' and source = 'card' and cancel_at_period_end and period_end > now() returning * into s;
  if s.id is null then raise exception 'That plan is over. Choose it again to turn it back on.' using errcode = 'P0001'; end if;
  perform app.plan_log(s, 'resumed', 'resumed:' || s.id || ':' || extract(epoch from now()));
  return jsonb_build_object('ok', true, 'period_end', s.period_end);
end $$;

-- ---------------------------------------------------------------- Admin: include a plan at no charge, or take it back
-- p: subject, plan, until (a date, empty: no end), email, name, note
create function app.plan_grant(p_staff uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare v_plan jsonb := app.plan_row(p ->> 'plan'); v_subject uuid := (p ->> 'subject')::uuid; v_until timestamptz; s app.plan_subscription; n app.plan_subscription;
begin
  perform app.plan_need_admin(p_staff);
  if v_subject is null or v_plan is null or (v_plan ->> 'price_cents')::bigint = 0 then raise exception 'Choose who gets it and a paid plan.' using errcode = '22023'; end if;
  if nullif(p ->> 'until', '') is not null then v_until := ((p ->> 'until')::date + 1)::timestamp at time zone 'America/Toronto'; end if;
  if v_until <= now() then raise exception 'Choose an end date from today on, or leave it empty.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtextextended('plan:' || v_subject || ':' || (v_plan ->> 'family'), 0));
  select * into s from app.plan_subscription where subject = v_subject and family = v_plan ->> 'family' and status in ('active', 'past_due') for update;
  if s.claimed_at > now() - interval '10 minutes' then raise exception 'A payment for this plan is being taken right now. Try again in a few minutes.' using errcode = '22023'; end if;
  -- a pay link still open for this owner closes: paid after all, the money goes back
  perform app.plan_end(u.id, 'replaced') from app.plan_subscription u where u.subject = v_subject and u.family = v_plan ->> 'family' and u.status = 'pending';
  if s.id is not null then perform app.plan_end(s.id, 'replaced'); end if;
  insert into app.plan_subscription (subject, family, plan, source, status, email, name, price_cents, currency, period, anchor, period_end, granted_by, note)
  values (v_subject, v_plan ->> 'family', v_plan ->> 'key', 'granted', 'active', coalesce(lower(nullif(btrim(p ->> 'email'), '')), s.email), coalesce(nullif(btrim(p ->> 'name'), ''), s.name), 0, app.plan_config() ->> 'currency', v_plan ->> 'period',
    now(), v_until, p_staff, left(p ->> 'note', 300)) returning * into n;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'plan.grant', v_subject::text, jsonb_build_object('plan', n.plan, 'until', v_until, 'replaced', s.id));
  perform app.plan_log(n, 'granted', 'granted:' || n.id);
  return jsonb_build_object('ok', true, 'id', n.id, 'until', v_until);
end $$;
create function app.plan_grant_end(p_staff uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription;
begin
  perform app.plan_need_admin(p_staff);
  select * into s from app.plan_subscription where subject = (p ->> 'subject')::uuid and family = coalesce(nullif(p ->> 'family', ''), 'site') and status = 'active' and source = 'granted' for update;
  if s.id is null then raise exception 'No included plan was found.' using errcode = '22023'; end if;
  s := app.plan_end(s.id, 'grant_removed');
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'plan.grant_end', s.subject::text, jsonb_build_object('plan', s.plan));
  perform app.plan_log(s, 'ended', 'ended:' || s.id, jsonb_build_object('reason', s.end_reason));
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- what the screens read
create function app.plan_view(p_subject uuid, p_family text default 'site') returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('on', (app.plan_config() ->> 'on')::boolean, 'currency', app.plan_config() ->> 'currency', 'grace_days', (app.plan_config() ->> 'grace_days')::integer,
    'plans', (select coalesce(jsonb_agg(x order by (x ->> 'price_cents')::bigint), '[]'::jsonb) from jsonb_array_elements(app.plan_config() -> 'plans') x
               where x ->> 'family' = p_family and ((x ->> 'active')::boolean or x ->> 'key' = (select s.plan from app.plan_subscription s where s.subject = p_subject and s.family = p_family and s.status in ('active', 'past_due')))),
    'current', app.plan_of(p_subject, p_family) ->> 'key',
    'subscription', (select jsonb_build_object('plan', plan, 'status', status, 'source', source, 'price_cents', price_cents, 'period', period, 'period_end', period_end, 'cancel_at_period_end', cancel_at_period_end,
        'grace_until', grace_until, 'paying', coalesce(claimed_at > now() - interval '10 minutes', false), 'live', app.plan_is_live(s)) from app.plan_subscription s where s.subject = p_subject and s.family = p_family and s.status in ('active', 'past_due')),
    'card', (select jsonb_build_object('brand', k.card_brand, 'last4', k.card_last4) from app.plan_subscription s join app.payment_customer k on k.party_id = s.party_id
              where s.subject = p_subject and s.family = p_family and s.status in ('active', 'past_due') and k.method_id is not null),
    'receipts', (select coalesce(jsonb_agg(jsonb_build_object('number', q.number, 'amount_cents', q.amount_cents, 'paid_at', q.paid_at, 'period_start', q.period_start, 'period_end', q.period_end) order by q.paid_at desc), '[]'::jsonb)
                   from (select c.* from app.plan_charge c join app.plan_subscription u on u.id = c.subscription_id where u.subject = p_subject and u.family = p_family and c.status = 'paid' order by c.paid_at desc limit 24) q)) $$;
-- Staff: everyone on a paid or included plan, newest first, and the monthly income.
create function app.plan_list(p jsonb default '{}'::jsonb) returns jsonb language sql stable security definer set search_path = app, pg_temp as $$
  select jsonb_build_object('settings', app.plan_config(),
    'mrr_cents', (select coalesce(sum(case period when 'year' then price_cents / 12 else price_cents end), 0) from app.plan_subscription where status = 'active' and source = 'card' and not cancel_at_period_end),
    'rows', (select coalesce(jsonb_agg(jsonb_build_object('id', q.id, 'subject', q.subject, 'family', q.family, 'plan', q.plan, 'status', q.status, 'source', q.source, 'name', q.name, 'email', q.email, 'price_cents', q.price_cents, 'period', q.period,
        'period_end', q.period_end, 'cancel_at_period_end', q.cancel_at_period_end, 'grace_until', q.grace_until, 'note', q.note, 'created_at', q.created_at) order by q.created_at desc), '[]'::jsonb)
      from (select * from app.plan_subscription where status in ('active', 'past_due') order by created_at desc limit 500) q)) $$;

-- ---------------------------------------------------------------- grants
do $$
declare t text; f regprocedure;
begin
  foreach t in array array['plan_setting', 'plan_subscription', 'plan_charge', 'plan_event'] loop
    execute format('alter table app.%I enable row level security', t);
    execute format('revoke all on app.%I from public, anon, authenticated, service_role', t);
  end loop;
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.proname = any (array['plan_config', 'plan_row', 'plan_free', 'plan_config_check', 'plan_need_admin', 'plan_is_live', 'plan_of', 'plan_allows', 'plan_limit', 'plan_tell', 'plan_log',
              'plan_end', 'plan_settle', 'plan_start', 'plan_refused', 'plan_renew_claim', 'plan_renew_result', 'plan_sweep', 'plan_cancel', 'plan_resume', 'plan_grant', 'plan_grant_end', 'plan_view', 'plan_list']) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

-- ================================================================ part 2: the stores of print shops
create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- The plan of the first version (0038), billed by a card provider that renews on its own. Nothing starts one any more; one that
-- still runs keeps its rules until it ends.
create function app.store_old_plan(t zil.tenants) returns boolean language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select t.domain_sub_id is not null and coalesce(t.domain_sub_status in ('active', 'canceling', 'past_due'), false) $$;

-- Never two plans for one store: with an old plan running the provider and our tick would both charge it. The row lock and the
-- one of app.store_domain_event take turns, so the two cannot start at the same moment.
create function app.plan_one_payer() returns trigger language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare t zil.tenants;
begin
  select * into t from zil.tenants where id = new.subject for update;
  if t.id is null or t.is_zillions then raise exception 'That store does not exist.' using errcode = '22023'; end if;
  if app.store_old_plan(t) then raise exception 'Your own domain is paid already, so Pro cannot start yet. It can once that plan has ended.' using errcode = '22023'; end if;
  return new;
end $$;
create trigger plan_one_payer before insert on app.plan_subscription for each row execute function app.plan_one_payer();
select pg_temp.patch_fn('app.store_domain_event(jsonb)'::regprocedure, $o$  if not found or t.domain_sub_status = 'included' then$o$,
  $n$  -- the store has Pro here: a subscription at the provider would charge it a second time, so Finance stops it there
  if found and t.domain_sub_id is distinct from v_sub and exists (select 1 from app.plan_subscription where subject = t.id and status <> 'ended') then
    insert into app.todo (title, priority, source, kind, role, url, due) select 'Stop subscription ' || v_sub || ' at the card provider: ' || t.name || ' has Pro already', 1, 'plan:second:' || v_sub, 'money', 'finance', '/staff/stores', (now() at time zone 'America/Toronto')::date
      where not v_deleted and v_stripe <> 'canceled' and not exists (select 1 from app.todo where source = 'plan:second:' || v_sub);
    return jsonb_build_object('ok', true, 'ignored', true);
  end if;
  if not found then$n$);

-- Pro given at no charge moves to the plans, with no email: nothing changes for those shops.
insert into app.plan_subscription (subject, family, plan, source, status, email, name, price_cents, anchor, note)
  select t.id, 'site', 'pro', 'granted', 'active', coalesce(s.email, t.contact_email), coalesce(s.name, t.name), 0, now(), 'Included before plans' from zil.tenants t left join zil.print_shops s on s.id = t.print_shop_id where t.domain_sub_status = 'included';
update zil.tenants set domain_sub_status = null where domain_sub_status = 'included';
alter table zil.tenants drop constraint tenants_domain_sub_status_check, add constraint tenants_domain_sub_status_check check (domain_sub_status in ('active', 'canceling', 'past_due', 'ended'));

select pg_temp.patch_fn('app.store_domain_live(zil.tenants)'::regprocedure, $o$t.domain_sub_status in ('active', 'included')$o$, $n$t.domain_sub_status = 'active' or app.plan_allows(t.id, 'own_domain')$n$);
select pg_temp.patch_fn('app.store_json(zil.tenants)'::regprocedure, $o$'domain_grace_until', t.domain_grace_until,$o$, $n$'domain_grace_until', t.domain_grace_until, 'old_plan', app.store_old_plan(t), 'plans', app.plan_view(t.id),$n$);

-- Admin includes Pro at no charge or takes it back.
select pg_temp.patch_fn('app.store_set(jsonb, uuid)'::regprocedure, $o$
      domain_sub_status = case when (p ->> 'include_domain')::boolean then 'included'
                               when (p ->> 'include_domain')::boolean is false and domain_sub_status = 'included' then null else domain_sub_status end,$o$, '');
select pg_temp.patch_fn('app.store_set(jsonb, uuid)'::regprocedure, $o$  insert into app.audit_log$o$,
  $n$  if (p ->> 'include_domain')::boolean then
    if app.store_old_plan(t) then raise exception 'This shop still pays for its own domain. Include Pro once that plan has ended.' using errcode = '22023'; end if;
    perform app.plan_grant(p_staff, jsonb_build_object('subject', t.id, 'plan', 'pro', 'email', t.contact_email, 'name', t.name));
  elsif (p ->> 'include_domain')::boolean is false then perform app.plan_grant_end(p_staff, jsonb_build_object('subject', t.id));
  end if;
  insert into app.audit_log$n$);

-- Pro is the own domain of a store that is open. A store that is switched off, or that gives its domain up, is not charged again (what
-- is paid runs to its end); a shop that ended stops at once. Money that still comes in goes back through app.plan_settle.
create function app.plan_store_stop(p_tenant uuid, p_now boolean) returns void language plpgsql security definer set search_path = app, pg_temp as $$
declare s app.plan_subscription;
begin
  perform app.plan_end(u.id, 'closed') from app.plan_subscription u where u.subject = p_tenant and u.status = 'pending';
  select * into s from app.plan_subscription where subject = p_tenant and status in ('active', 'past_due') for update;
  if s.id is null or (s.source = 'granted' and not p_now) then return; end if;
  -- a charge is at the bank this minute: its answer settles as usual, and nothing follows it
  if s.claimed_at > now() - interval '10 minutes' then update app.plan_subscription set cancel_at_period_end = true, updated_at = now() where id = s.id;
  else perform app.plan_cancel(p_tenant, s.family, p_now); end if;
end $$;
create function app.plan_follow_store() returns trigger language plpgsql security definer set search_path = app, pg_temp as $$
begin
  if tg_table_name = 'print_shops' then perform app.plan_store_stop(t.id, true) from zil.tenants t where t.print_shop_id = new.id;
  else perform app.plan_store_stop(new.id, false); end if;
  return null;
end $$;
create trigger plan_follow_store after update of is_active, custom_domain on zil.tenants for each row
  when ((old.is_active and not new.is_active) or (old.custom_domain is not null and new.custom_domain is null)) execute function app.plan_follow_store();
create trigger plan_follow_shop after update of status on zil.print_shops for each row
  when (new.status in ('ended', 'declined') and new.status is distinct from old.status) execute function app.plan_follow_store();

-- Money the bank took on a pay link that closed in the same second is kept on record: the plan's settle pays the month with it or gives it back.
select pg_temp.patch_fn('app.payreq_settle(uuid, jsonb)'::regprocedure, $o$  if r.status <> 'open' then return$o$,
  $n$  if r.status <> 'open' and r.kind = 'charge' and v_status = 'succeeded' and r.intent_id = p_intent ->> 'id' then
    v_payment := app.payment_record(jsonb_build_object('reference', r.reference, 'party_id', r.party_id, 'kind', r.kind, 'intent', p_intent));
  end if;
  if r.status <> 'open' then return$n$);
-- A refund the bank sends back later: the shop's money did not arrive, so it counts as not given back and Finance is told.
select pg_temp.patch_fn('app.refund_event(jsonb)'::regprocedure, $o$  else
    update app.payment set status = v_status$o$, $n$  else
    insert into app.todo (title, due, priority, source, kind, role, url) select 'The bank returned the refund of ' || app.money(x.amount_cents) || ' for ' || x.reference || ': give it back another way', (now() at time zone 'America/Toronto')::date, 1, 'plan:refund_back:' || x.id, 'money', 'finance', '/staff/stores'
      from app.payment x where x.id = v_id and x.status = 'succeeded' and v_status = 'failed' and x.reference like 'PLAN-%';
    update app.payment set status = v_status$n$);
select pg_temp.patch_fn('app.refund_event(jsonb)'::regprocedure, $o$where id = v_id and status <> 'succeeded';$o$, $n$where id = v_id and (status <> 'succeeded' or v_status = 'failed');$n$);

-- What the shop's owner may do with the plan now. p.for: choose, pay (an overdue month), cancel, resume.
create or replace function app.store_domain_context(p_customer uuid, p jsonb) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v_shop uuid := app.shop_of(p_customer); s zil.print_shops; t zil.tenants; v_for text := coalesce(p ->> 'for', '');
begin
  select * into s from zil.print_shops where id = v_shop;
  if s.id is null then raise exception 'Sign in with your print shop account.' using errcode = '42501'; end if;
  if not exists (select 1 from zil.print_shop_members m join zil.customers c on c.email = m.email where c.id = p_customer and m.shop_id = s.id and m.role = 'owner') then
    raise exception 'Only the shop owner can change the store.' using errcode = '42501';
  end if;
  select * into t from zil.tenants where print_shop_id = s.id;
  if t.id is null then raise exception 'Open your store first.' using errcode = '22023'; end if;
  if v_for not in ('choose', 'pay', 'cancel', 'resume') then raise exception 'Choose what to do with your plan.' using errcode = '22023'; end if;
  if v_for in ('choose', 'pay', 'resume') then
    if s.status <> 'active' or not t.is_active then raise exception 'You can pay for Pro while your shop and store are active.' using errcode = '22023'; end if;
    if app.store_old_plan(t) then raise exception 'Your own domain is already on.' using errcode = '22023'; end if;
  end if;
  if v_for in ('choose', 'resume') and t.custom_domain is null then raise exception 'Write your domain first.' using errcode = '22023'; end if;
  if v_for = 'choose' then
    if t.domain_status <> 'verified' then raise exception 'Add the DNS record first. You pay once we see it.' using errcode = '22023'; end if;
  elsif v_for = 'pay' and not exists (select 1 from app.plan_subscription where subject = t.id and status = 'past_due') then raise exception 'There is no overdue payment.' using errcode = '22023';
  elsif v_for = 'cancel' and t.domain_sub_status = 'canceling' and app.store_old_plan(t) then raise exception 'Your plan is stopped already.' using errcode = '22023';
  end if;
  return jsonb_build_object('tenant_id', t.id, 'shop', s.name, 'email', s.email, 'old_plan', app.store_old_plan(t), 'sub_id', t.domain_sub_id, 'status', t.domain_sub_status);
end $$;
-- only the first version's payment page kept the provider's customer here
drop function app.store_domain_customer_set(uuid, text);

-- ---------------------------------------------------------------- the price, a setting an Admin changes
create function app.white_label_check(w jsonb) returns void language plpgsql immutable set search_path = pg_catalog, pg_temp as $$
begin
  if coalesce(w ->> 'domain_price_cents', '') !~ '^[0-9]{1,6}$' or (w ->> 'domain_price_cents')::bigint not between 100 and 100000 then raise exception 'The price of Pro is from $1 to $1,000 a month.' using errcode = '22023'; end if;
  if coalesce(w ->> 'domain_grace_days', '') !~ '^[0-9]{1,2}$' or (w ->> 'domain_grace_days')::integer not between 1 and 30 then raise exception 'The days of grace after a failed payment are a whole number from 1 to 30.' using errcode = '22023'; end if;
end $$;
select pg_temp.patch_fn('app.setting_set(text, jsonb, uuid)'::regprocedure, $o$  update zil.settings set value$o$, $n$  if p_key = 'white_label' then perform app.white_label_check(p_value); end if;
  update zil.settings set value$n$);
create function app.shop_plan_price(p jsonb, p_staff uuid) returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare v text := replace(replace(btrim(coalesce(p ->> 'price', '')), '$', ''), ',', ''); v_cents bigint; v_was text := app.setting('white_label') ->> 'domain_price_cents';
begin
  if v !~ '^[0-9]{1,5}(\.[0-9]{1,2})?$' then raise exception 'Give the price in dollars, like 15 or 14.50.' using errcode = '22023'; end if;
  v_cents := round(v::numeric * 100);
  perform app.setting_set('white_label', app.setting('white_label') || jsonb_build_object('domain_price_cents', v_cents), p_staff);
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'plan.price', 'pro', jsonb_build_object('was_cents', v_was, 'cents', v_cents));
  perform app.live_bump(array['stores', 'plans']);
  return jsonb_build_object('ok', true, 'message', 'Saved. Pro is ' || app.money(v_cents) || ' a month for shops that choose it from now on. A plan that runs keeps its price.');
end $$;
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    when 'admin_do:store_set' then return app.store_set(p, p_staff);$o$, $n$    when 'admin_do:store_set' then return app.store_set(p, p_staff);
    when 'admin_do:shop_plan_price' then return app.shop_plan_price(p, p_staff);$n$);

-- ---------------------------------------------------------------- the notices beside the emails
insert into zil.notice_kind (template, urgent, topic, title, body, link) values
  ('shop_domain_renewed', false, 'account', 'Your Pro plan goes on', '{domain} stays on. The next payment day is {date}.', '/shop/store'),
  ('shop_domain_included', false, 'account', 'Pro is included for you', 'Your store can open on your own web address at no charge.', '/shop/store');
update zil.notice_kind set body = 'Pay with another card by {date} to keep {domain}.' where template = 'shop_domain_payment_failed';
update zil.notice_kind set body = 'Pay with another card by {date} or {domain} switches off.',
    text_body = 'Your store domain {domain} switches off on {date}: the monthly payment did not go through. Pay with another card in the shop portal, Your store.' where template = 'shop_domain_last_days';

-- ---------------------------------------------------------------- the books: Pro is its own line of revenue
insert into zil.gl_accounts (code, name, type, cra_line, note) values ('4020', 'Pro plans of print shops', 'revenue', '101', 'Monthly payments for a store on its own web address, less what was given back');
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$xx zil.extra_payments; v_today$o$, $n$xx zil.extra_payments; xq app.payment; v_today$n$);
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$    order by 2 limit v_lim$o$,
  $n$    union all select 'plan:' || q.id, 24, q.id::text from app.payment q where q.reference like 'PLAN-%' and q.kind in ('charge', 'refund') and q.status = 'succeeded' and not exists (select 1 from j where source_key = 'plan:' || q.id)
    union all select 'plan:' || q.id || ':back', 24, q.id::text from app.payment q where q.reference like 'PLAN-%' and q.kind = 'refund' and q.status = 'failed' and exists (select 1 from j where source_key = 'plan:' || q.id) and not exists (select 1 from j where source_key = 'plan:' || q.id || ':back')
    order by 2 limit v_lim$n$);
select pg_temp.patch_fn('app.ledger_sweep(integer)'::regprocedure, $o$        when 14, 15, 16 then$o$,
  $n$        when 24 then
          select * into xq from app.payment where id = r.i::uuid;
          v_amt := case when xq.status = 'failed' then xq.amount_cents when xq.kind = 'refund' then -xq.amount_cents else xq.captured_cents end;
          perform app.ledger_post(r.k, case when xq.kind = 'refund' then 'refund' else 'payment' end, app.ledger_day(case when xq.status = 'failed' then xq.updated_at else xq.created_at end), xq.reference,
            case when xq.status = 'failed' then 'Refund the bank returned ' when xq.kind = 'refund' then 'Pro plan payment given back ' else 'Pro plan payment ' end || xq.reference, jsonb_build_array(jsonb_build_object('a', '1000', 'cents', v_amt), jsonb_build_object('a', '4020', 'cents', -v_amt)));
        when 14, 15, 16 then$n$);
select pg_temp.patch_fn('app.statement_lines(date)'::regprocedure, $o$    union all select jsonb_build_object('gl', '2200',$o$,
  $n$    union all select jsonb_build_object('gl', '4020', 'label', 'Pro plans of print shops', 'side', 'in', 'cents', coalesce(sum(q.captured_cents), 0), 'count', count(*)) from app.payment q, w where q.reference like 'PLAN-%' and q.kind = 'charge' and q.status = 'succeeded' and q.created_at <@ w.r
    union all select jsonb_build_object('gl', '4020', 'label', 'Pro plan payments given back', 'side', 'out', 'cents', coalesce(sum(q.amount_cents), 0), 'count', count(*)) from app.payment q, w where q.reference like 'PLAN-%' and q.kind = 'refund' and q.status = 'succeeded' and q.created_at <@ w.r
    union all select jsonb_build_object('gl', '2200',$n$);
-- the hub's totals: Pro is money in, but no order
create or replace function app.internal_money_summary(p_from date, p_to date) returns jsonb language sql stable security definer set search_path = pg_catalog, pg_temp as $$
  select jsonb_build_object('currency', 'CAD', 'gross_cents', s.gross + q.gross, 'refunds_cents', s.refunds + q.refunds, 'fees_cents', 0, 'net_cents', s.gross + q.gross - s.refunds - q.refunds, 'payouts_cents', 0,
    'outstanding_cents', 0, 'orders_count', s.n, 'average_order_cents', case when s.n > 0 then s.gross / s.n else 0 end, 'by_method', jsonb_build_object('card', s.gross - s.other + q.gross, 'etransfer', s.other))
  from (select coalesce(sum(p.amount_cents) filter (where p.kind = 'payment'), 0)::bigint as gross, coalesce(sum(p.amount_cents) filter (where p.kind = 'payment' and p.method <> 'card'), 0)::bigint as other, coalesce(sum(p.amount_cents) filter (where p.kind = 'refund'), 0)::bigint as refunds,
               count(*) filter (where p.kind = 'payment')::bigint as n
        from zil.payments p where (p.at at time zone 'America/Toronto')::date between p_from and p_to) s,
       (select coalesce(sum(x.captured_cents) filter (where x.kind = 'charge'), 0)::bigint as gross, coalesce(sum(x.amount_cents) filter (where x.kind = 'refund'), 0)::bigint as refunds
        from app.payment x where x.reference like 'PLAN-%' and x.status = 'succeeded' and (x.created_at at time zone 'America/Toronto')::date between p_from and p_to) q $$;

do $$
declare f regprocedure;
begin
  for f in select p.oid::regprocedure from pg_proc p join pg_namespace n on n.oid = p.pronamespace where n.nspname = 'app' and p.proname = any (array['store_old_plan', 'plan_one_payer', 'plan_store_stop', 'plan_follow_store', 'white_label_check', 'shop_plan_price']) loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;

update app.schema_marker set version = 110, applied_at = now();
