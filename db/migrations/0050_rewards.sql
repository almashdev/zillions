-- R5: Zillions Rewards, the customer loyalty programme. From the reference platform's rewards (its 0214 points, ways to
-- earn, redeeming and expiry; 1305 points for a review; 2421 tiers by points in 12 months) as a sibling platform built
-- it, adapted to Zillions orders, with the owner rule for the top two tiers (a birthday and holiday discount):
--   1. Points: rewards.points_per_dollar (1) per dollar of a delivered Zillions order before tax and shipping, after the
--      discount and any refund. Store orders (print shop stores) earn nothing. More ways to earn are rows of
--      zil.reward_actions: the first order 100, the birthday 100. Each award has a unique source key, so it is given once.
--   2. Tiers by points earned in the last 12 months (redeeming never lowers a tier): Member 0, Gold 1,000, Platinum
--      5,000, Black 20,000 (zil.reward_tiers, an Admin edits them).
--   3. Birthday and holiday discount (owner rule): Platinum 10% and Black 20% off the products of an order placed within
--      7 days either side of the customer's birthday or within an Ontario holiday window (the statutory holiday and 3
--      days either side). The two never stack, and the discount never stacks with a promo code: the biggest one wins.
--   4. Redeeming: points become a one-time code bound to the customer's email (100 points = $1, at least 500), valid
--      rewards.code_days (90), used like any promo code at checkout. A code given back or ended unused returns its points.
--   5. Expiry: points end 12 months after the last earn or redeem; an email 30 days before.
-- Every moment is an email in the Zillions theme, kept in the account's Updates.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into zil.settings (key, value, label) values
  -- your defaults, confirm
  ('rewards', jsonb_build_object('enabled', true, 'points_per_dollar', 1, 'cents_per_100_points', 100, 'min_redeem', 500, 'code_days', 90, 'expire_months', 12,
     'expire_notice_days', 30, 'birthday_window_days', 7, 'holiday_window_days', 3),
   'Zillions Rewards: on or off, points per dollar of products, the value of 100 points in cents, the smallest redeem, code days, expiry months and the reminder days before, and the birthday and holiday windows (days either side)');

alter table zil.customers add column birthday date check (birthday is null or birthday between '1900-01-01' and '2100-01-01');
alter table zil.orders add column reward_occasion text check (reward_occasion is null or reward_occasion in ('birthday', 'holiday'));
alter table zil.promo_codes add column reward_customer_id uuid references zil.customers (id) on delete cascade, add column reward_points integer check (reward_points is null or reward_points > 0);
create index promo_codes_reward_customer on zil.promo_codes (reward_customer_id) where reward_customer_id is not null;

create table zil.reward_tiers (
  code         text primary key check (code ~ '^[a-z]{3,20}$'),
  name         text not null check (length(name) between 2 and 30),
  min_points   integer not null check (min_points >= 0),
  occasion_pct integer not null default 0 check (occasion_pct between 0 and 50),
  perks        text[] not null default '{}' check (cardinality(perks) <= 8),
  sort         integer not null unique,
  updated_by   uuid references app.staff (id) on delete set null,
  updated_at   timestamptz not null default now()
);
create index reward_tiers_by on zil.reward_tiers (updated_by);
insert into zil.reward_tiers (code, name, min_points, occasion_pct, perks, sort) values
  ('member',   'Member',   0,     0,  '{"A point for every dollar of products","Turn 500 points into $5 off"}', 1),
  ('gold',     'Gold',     1000,  0,  '{"Your quote requests answered first"}', 2),
  ('platinum', 'Platinum', 5000,  10, '{"10% off orders placed within 7 days of your birthday or around a holiday"}', 3),
  ('black',    'Black',    20000, 20, '{"20% off orders placed within 7 days of your birthday or around a holiday"}', 4);

create table zil.reward_actions (
  code   text primary key check (code ~ '^[a-z_]{3,30}$'),
  label  text not null check (length(label) between 3 and 80),
  points integer not null check (points between 0 and 100000),
  on_off boolean not null default true
);
insert into zil.reward_actions (code, label, points) values ('first_order', 'Your first order with us', 100), ('birthday', 'Your birthday', 100);

create table zil.reward_ledger (
  id          bigint generated always as identity primary key,
  customer_id uuid not null references zil.customers (id) on delete cascade,
  kind        text not null check (kind in ('earn', 'redeem', 'refund', 'expire', 'adjust')),
  points      integer not null check (points <> 0),
  label       text not null check (length(label) between 3 and 160),
  source_key  text unique,
  order_id    uuid references zil.orders (id) on delete set null,
  staff_id    uuid references app.staff (id) on delete set null,
  created_at  timestamptz not null default now()
);
create index reward_ledger_customer on zil.reward_ledger (customer_id, created_at desc);
create index reward_ledger_order on zil.reward_ledger (order_id);
create index reward_ledger_staff on zil.reward_ledger (staff_id);
do $$
declare t text;
begin
  foreach t in array array['reward_tiers', 'reward_actions', 'reward_ledger'] loop
    execute format('alter table zil.%I enable row level security', t);
    execute format('revoke all on zil.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;

-- ---------------------------------------------------------------- the rules
create function app.rewards_on() returns boolean
language sql stable security definer set search_path = '' as $$ select coalesce((app.setting('rewards') ->> 'enabled')::boolean, true) $$;
create function app.rw_int(p_key text, p_default integer) returns integer
language sql stable security definer set search_path = '' as $$ select coalesce((app.setting('rewards') ->> p_key)::integer, p_default) $$;
create function app.rewards_balance(p_customer uuid) returns integer
language sql stable security definer set search_path = '' as $$ select coalesce(sum(points), 0)::integer from zil.reward_ledger where customer_id = p_customer $$;
-- earned in the last 12 months (what the tier reads); redeeming and expiry never lower it
create function app.rewards_points_12m(p_customer uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select greatest(coalesce(sum(points), 0), 0)::integer from zil.reward_ledger where customer_id = p_customer and kind in ('earn', 'adjust') and created_at > now() - interval '12 months' $$;
create function app.rewards_tier_of(p_customer uuid) returns zil.reward_tiers
language sql stable security definer set search_path = '' as $$
  select * from zil.reward_tiers where min_points <= app.rewards_points_12m(p_customer) order by min_points desc limit 1 $$;

-- Ontario's statutory holidays of a year: New Year's Day, Family Day, Good Friday, Victoria Day, Canada Day, Civic
-- Holiday, Labour Day, Thanksgiving, Christmas Day and Boxing Day (Easter by the Gregorian computus).
create function app.ontario_holidays(p_year integer) returns table (day date, name text)
language plpgsql immutable set search_path = '' as $$
declare a integer := p_year % 19; b integer := p_year / 100; c integer := p_year % 100; d integer; e integer; f integer; g integer; h integer; i integer; k integer; l integer; m integer;
  v_easter date; v_may24 date := make_date(p_year, 5, 24);
begin
  d := b / 4; e := b % 4; f := (b + 8) / 25; g := (b - f + 1) / 3; h := (19 * a + b - d - g + 15) % 30; i := c / 4; k := c % 4; l := (32 + 2 * e + 2 * i - h - k) % 7; m := (a + 11 * h + 22 * l) / 451;
  v_easter := make_date(p_year, (h + l - 7 * m + 114) / 31, ((h + l - 7 * m + 114) % 31) + 1);
  return query values
    (make_date(p_year, 1, 1), 'New Year''s Day'),
    (make_date(p_year, 2, 1) + ((8 - extract(isodow from make_date(p_year, 2, 1))::integer) % 7) + 14, 'Family Day'),
    (v_easter - 2, 'Good Friday'),
    (v_may24 - ((extract(isodow from v_may24)::integer + 6) % 7), 'Victoria Day'),
    (make_date(p_year, 7, 1), 'Canada Day'),
    (make_date(p_year, 8, 1) + ((8 - extract(isodow from make_date(p_year, 8, 1))::integer) % 7), 'Civic Holiday'),
    (make_date(p_year, 9, 1) + ((8 - extract(isodow from make_date(p_year, 9, 1))::integer) % 7), 'Labour Day'),
    (make_date(p_year, 10, 1) + ((8 - extract(isodow from make_date(p_year, 10, 1))::integer) % 7) + 7, 'Thanksgiving'),
    (make_date(p_year, 12, 25), 'Christmas Day'),
    (make_date(p_year, 12, 26), 'Boxing Day');
end $$;

-- The occasion discount on a day: the customer's tier must have one; their birthday (7 days either side) or an Ontario
-- holiday window (3 days either side). The tier gives one rate, so the birthday is named first and they never add up.
create function app.rewards_occasion(p_customer uuid, p_day date) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t zil.reward_tiers; b date; v_y integer := extract(year from p_day)::integer; v_why text; v_name text; y integer;
begin
  if p_customer is null or not app.rewards_on() then return null; end if;
  t := app.rewards_tier_of(p_customer);
  if t.code is null or t.occasion_pct <= 0 then return null; end if;
  select birthday into b from zil.customers where id = p_customer;
  if b is not null then
    for y in v_y - 1 .. v_y + 1 loop
      -- a February 29 birthday is kept on February 28 in other years
      if abs(make_date(y, extract(month from b)::integer, least(extract(day from b)::integer, extract(day from (make_date(y, extract(month from b)::integer, 1) + interval '1 month - 1 day'))::integer)) - p_day)
         <= app.rw_int('birthday_window_days', 7) then v_why := 'birthday'; v_name := 'your birthday'; end if;
    end loop;
  end if;
  if v_why is null then
    select 'holiday', h.name into v_why, v_name from (select * from app.ontario_holidays(v_y - 1) union all select * from app.ontario_holidays(v_y) union all select * from app.ontario_holidays(v_y + 1)) h
     where abs(h.day - p_day) <= app.rw_int('holiday_window_days', 3) order by abs(h.day - p_day) limit 1;
  end if;
  if v_why is null then return null; end if;
  return jsonb_build_object('pct', t.occasion_pct, 'tier', t.name, 'why', v_why, 'name', v_name);
end $$;

-- One award. Nothing when the programme or the way to earn is off, or the source was used. A new tier is emailed.
create function app.rewards_award(p_customer uuid, p_points integer, p_label text, p_key text, p_order uuid default null) returns integer
language plpgsql security definer set search_path = '' as $$
declare v_before zil.reward_tiers; v_after zil.reward_tiers; v_id bigint; c zil.customers;
begin
  if not app.rewards_on() or p_customer is null or coalesce(p_points, 0) <= 0 then return 0; end if;
  select * into c from zil.customers where id = p_customer and deleted_at is null;
  if c.id is null then return 0; end if;
  v_before := app.rewards_tier_of(p_customer);
  insert into zil.reward_ledger (customer_id, kind, points, label, source_key, order_id) values (p_customer, 'earn', p_points, left(p_label, 160), p_key, p_order)
  on conflict (source_key) do nothing returning id into v_id;
  if v_id is null then return 0; end if;
  v_after := app.rewards_tier_of(p_customer);
  if v_after.min_points > v_before.min_points then
    perform app.email_enqueue('customer_rewards_tier_up', c.email, jsonb_build_object('name', coalesce(c.name, ''), 'tier', v_after.name, 'perks', array_to_string(v_after.perks, '; ')),
      'transactional', 'rwtier:' || p_customer || ':' || v_after.code || ':' || to_char(now(), 'YYYY'));
  end if;
  return p_points;
end $$;

-- Points when a Zillions order is delivered: the products after the discount and the refunded share; the first order too.
create function app.rewards_on_order() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_base bigint; v_pts integer; a zil.reward_actions; c zil.customers;
begin
  if new.status <> 'delivered' or old.status = 'delivered' or not app.rewards_on() then return new; end if;
  if not exists (select 1 from zil.tenants where id = new.tenant_id and is_zillions) then return new; end if;
  v_base := greatest(new.subtotal_cents - new.discount_cents - case when new.total_cents > 0 then round(new.refunded_cents::numeric * (new.subtotal_cents - new.discount_cents) / new.total_cents) else 0 end, 0);
  v_pts := floor(v_base / 100.0 * coalesce((app.setting('rewards') ->> 'points_per_dollar')::numeric, 1))::integer;
  select * into c from zil.customers where id = new.customer_id;
  if app.rewards_award(new.customer_id, v_pts, 'Your order ' || new.number, 'order:' || new.id, new.id) > 0 then
    perform app.email_enqueue('customer_rewards_earned', c.email, jsonb_build_object('name', coalesce(c.name, ''), 'points', v_pts, 'order_number', new.number, 'balance', app.rewards_balance(new.customer_id)),
      'transactional', 'rwearn:' || new.id);
  end if;
  select * into a from zil.reward_actions where code = 'first_order' and on_off;
  if a.code is not null and not exists (select 1 from zil.orders where customer_id = new.customer_id and status = 'delivered' and id <> new.id) then
    perform app.rewards_award(new.customer_id, a.points, a.label, 'first:' || new.customer_id, new.id);
  end if;
  return new;
end $$;
create trigger orders_rewards after update of status on zil.orders for each row execute function app.rewards_on_order();

-- the checkout: the birthday or holiday discount of a Zillions order, or the promo code, whichever is bigger (never both)
select pg_temp.patch_fn('app.order_create(jsonb)'::regprocedure, $o$v_discount bigint := 0; v_promo jsonb;$o$, $n$v_discount bigint := 0; v_promo jsonb; v_occ jsonb; v_occ_cents bigint := 0;$n$);
select pg_temp.patch_fn('app.order_create(jsonb)'::regprocedure, $o$  v_tot := app.order_totals(v_sub, v_discount, v_addr ->> 'province');$o$,
  $n$  if exists (select 1 from zil.tenants where id = v_tenant and is_zillions) then
    v_occ := app.rewards_occasion(v_customer, (now() at time zone 'America/Toronto')::date);
    v_occ_cents := coalesce(round(v_sub * (v_occ ->> 'pct')::integer / 100.0)::bigint, 0);
    if v_occ_cents > v_discount then v_discount := v_occ_cents; p := p - 'promo_code'; else v_occ := null; end if;
  end if;
  v_tot := app.order_totals(v_sub, v_discount, v_addr ->> 'province');$n$);
select pg_temp.patch_fn('app.order_create(jsonb)'::regprocedure, $o$  insert into zil.order_events (order_id, kind, to_status) values (v_id, 'created', 'new');$o$,
  $n$  if v_occ is not null then update zil.orders set reward_occasion = v_occ ->> 'why' where id = v_id returning * into v_order; end if;
  insert into zil.order_events (order_id, kind, to_status) values (v_id, 'created', 'new');$n$);

-- a rewards code is the customer's own: only their email can use it
select pg_temp.patch_fn('app.promo_check(text, bigint, text)'::regprocedure, $o$  if c.used_at is not null then$o$,
  $n$  if c.reward_customer_id is not null and c.email is distinct from lower(btrim(coalesce(p_email, ''))) then return jsonb_build_object('ok', false, 'message', 'That rewards code belongs to another account. Sign in with the email it was made for.'); end if;
  if c.used_at is not null then$n$);

-- ---------------------------------------------------------------- the customer
create function app.customer_rewards(p_customer uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare t zil.reward_tiers; v_next zil.reward_tiers; v_12 integer;
begin
  t := app.rewards_tier_of(p_customer); v_12 := app.rewards_points_12m(p_customer);
  select * into v_next from zil.reward_tiers where min_points > v_12 order by min_points limit 1;
  return jsonb_build_object('on', app.rewards_on(), 'balance', app.rewards_balance(p_customer), 'points_12m', v_12, 'tier', jsonb_build_object('code', t.code, 'name', t.name, 'perks', t.perks, 'occasion_pct', t.occasion_pct),
    'next', case when v_next.code is not null then jsonb_build_object('name', v_next.name, 'needs', v_next.min_points - v_12) end,
    'occasion', app.rewards_occasion(p_customer, (now() at time zone 'America/Toronto')::date),
    'ladder', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name, 'min_points', min_points, 'perks', perks, 'occasion_pct', occasion_pct) order by sort), '[]'::jsonb) from zil.reward_tiers),
    'ways', (select coalesce(jsonb_agg(jsonb_build_object('label', label, 'points', points) order by points desc), '[]'::jsonb) from zil.reward_actions where on_off),
    'rules', jsonb_build_object('points_per_dollar', app.setting('rewards') -> 'points_per_dollar', 'cents_per_100', app.rw_int('cents_per_100_points', 100), 'min_redeem', app.rw_int('min_redeem', 500),
      'code_days', app.rw_int('code_days', 90), 'expire_months', app.rw_int('expire_months', 12), 'birthday_window_days', app.rw_int('birthday_window_days', 7), 'holiday_window_days', app.rw_int('holiday_window_days', 3)),
    'birthday', (select birthday from zil.customers where id = p_customer),
    'codes', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'value_cents', amount_cents, 'used', used_at is not null, 'expires_at', expires_at) order by created_at desc), '[]'::jsonb)
       from zil.promo_codes where reward_customer_id = p_customer and created_at > now() - interval '18 months'),
    'history', (select coalesce(jsonb_agg(jsonb_build_object('kind', kind, 'points', points, 'label', label, 'at', created_at) order by created_at desc), '[]'::jsonb)
       from (select * from zil.reward_ledger where customer_id = p_customer order by created_at desc limit 50) x));
end $$;

create function app.rewards_new_code() returns text
language plpgsql volatile set search_path = '' as $$
declare v text;
begin
  loop
    v := 'RW' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 8));
    exit when not exists (select 1 from zil.promo_codes where code = v);
  end loop;
  return v;
end $$;

-- Points become a one-time code of the customer's own (used at checkout like a promo code).
create function app.customer_rewards_redeem(p_customer uuid, p_points integer) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare c zil.customers; v_code text; v_cents integer; v_min integer := app.rw_int('min_redeem', 500);
begin
  select * into c from zil.customers where id = p_customer and deleted_at is null;
  if c.id is null then raise exception 'Please sign in again.' using errcode = '42501'; end if;
  if not app.rewards_on() then raise exception 'Zillions Rewards is paused. Your points are kept.' using errcode = '22023'; end if;
  perform pg_advisory_xact_lock(hashtext('rewards:' || p_customer));
  if coalesce(p_points, 0) < v_min then raise exception 'Use at least % points.', v_min using errcode = '22023'; end if;
  if p_points % 100 <> 0 then raise exception 'Use points in hundreds.' using errcode = '22023'; end if;
  if p_points > app.rewards_balance(p_customer) then raise exception 'You have % points.', app.rewards_balance(p_customer) using errcode = '22023'; end if;
  v_cents := p_points / 100 * app.rw_int('cents_per_100_points', 100);
  if v_cents < 100 or v_cents > 100000 then raise exception 'Use between % and % points at a time.', v_min, 100000 / app.rw_int('cents_per_100_points', 100) * 100 using errcode = '22023'; end if;
  v_code := app.rewards_new_code();
  insert into zil.promo_codes (code, amount_cents, email, expires_at, source, reward_customer_id, reward_points)
  values (v_code, v_cents, c.email, now() + make_interval(days => app.rw_int('code_days', 90)), 'rewards', p_customer, p_points);
  insert into zil.reward_ledger (customer_id, kind, points, label, source_key) values (p_customer, 'redeem', -p_points, 'Code ' || v_code, 'redeem:' || v_code);
  perform app.email_enqueue('customer_rewards_code', c.email, jsonb_build_object('name', coalesce(c.name, ''), 'code', v_code, 'amount', app.money(v_cents), 'days', app.rw_int('code_days', 90)),
    'transactional', 'rwcode:' || v_code);
  return jsonb_build_object('ok', true, 'code', v_code, 'value_cents', v_cents);
end $$;

-- An unused code given back for its points.
create function app.customer_rewards_cancel(p_customer uuid, p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r zil.promo_codes;
begin
  delete from zil.promo_codes where code = upper(btrim(coalesce(p_code, ''))) and reward_customer_id = p_customer and used_at is null and expires_at > now() returning * into r;
  if r.code is null then raise exception 'That code is used, ended or not yours.' using errcode = '22023'; end if;
  insert into zil.reward_ledger (customer_id, kind, points, label, source_key) values (p_customer, 'refund', r.reward_points, 'Code ' || r.code || ' given back', 'cancel:' || r.code);
  return jsonb_build_object('ok', true, 'points', r.reward_points);
end $$;

-- The birthday is set once by the customer (staff correct it on request).
create function app.customer_birthday_set(p_customer uuid, p_day date) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if p_day is null or p_day > (now() at time zone 'America/Toronto')::date - interval '13 years' or p_day < '1900-01-01' then raise exception 'Give your date of birth.' using errcode = '22023'; end if;
  update zil.customers set birthday = p_day, updated_at = now() where id = p_customer and birthday is null and deleted_at is null;
  if not found then raise exception 'Your birthday is on file. Write to us if it is wrong.' using errcode = '22023'; end if;
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- staff and Admin
create function app.rewards_admin_view(p jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('settings', app.setting('rewards'),
    'tiers', (select coalesce(jsonb_agg(jsonb_build_object('code', code, 'name', name, 'min_points', min_points, 'occasion_pct', occasion_pct, 'perks', perks) order by sort), '[]'::jsonb) from zil.reward_tiers),
    'actions', (select coalesce(jsonb_agg(to_jsonb(a) order by a.code), '[]'::jsonb) from zil.reward_actions a),
    'members', (select coalesce(jsonb_agg(m.x order by (m.x ->> 'points_12m')::integer desc), '[]'::jsonb) from (
       select jsonb_build_object('id', c.id, 'name', c.name, 'email', c.email, 'balance', app.rewards_balance(c.id), 'points_12m', app.rewards_points_12m(c.id), 'tier', (app.rewards_tier_of(c.id)).name) x
       from zil.customers c where c.deleted_at is null and exists (select 1 from zil.reward_ledger l where l.customer_id = c.id) limit 200) m),
    'recent', (select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'email', c.email, 'kind', l.kind, 'points', l.points, 'label', l.label, 'at', l.created_at, 'by', (select name from app.staff where id = l.staff_id)) order by l.created_at desc), '[]'::jsonb)
       from (select * from zil.reward_ledger order by created_at desc limit 60) l join zil.customers c on c.id = l.customer_id)) $$;

-- An Admin adds or takes points with a reason (audited), edits a tier, or switches a way to earn.
create function app.rewards_admin_do(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_c uuid; v_pts integer; v_reason text := nullif(btrim(p ->> 'reason'), ''); v_perks text[];
begin
  if p ->> 'what' = 'adjust' then
    select id into v_c from zil.customers where email = lower(btrim(coalesce(p ->> 'email', ''))) and deleted_at is null;
    if v_c is null then raise exception 'No customer with that email.' using errcode = '22023'; end if;
    v_pts := nullif(btrim(p ->> 'points'), '')::integer;
    if coalesce(v_pts, 0) = 0 or abs(v_pts) > 100000 then raise exception 'Give the points to add or take (up to 100,000).' using errcode = '22023'; end if;
    if v_reason is null or length(v_reason) < 5 then raise exception 'Give the reason.' using errcode = '22023'; end if;
    if v_pts < 0 and app.rewards_balance(v_c) + v_pts < 0 then raise exception 'The customer has only % points.', app.rewards_balance(v_c) using errcode = '22023'; end if;
    insert into zil.reward_ledger (customer_id, kind, points, label, staff_id) values (v_c, 'adjust', v_pts, left(v_reason, 160), p_staff);
  elsif p ->> 'what' = 'tier' then
    v_perks := array(select btrim(x) from unnest(string_to_array(coalesce(p ->> 'perks', ''), E'\n')) x where btrim(x) <> '');
    update zil.reward_tiers set name = coalesce(nullif(btrim(p ->> 'name'), ''), name), min_points = case when code = 'member' then 0 else (p ->> 'min_points')::integer end,
      occasion_pct = coalesce(nullif(p ->> 'occasion_pct', '')::integer, 0), perks = v_perks, updated_by = p_staff, updated_at = now() where code = p ->> 'code';
    if not found then raise exception 'That tier is not known.' using errcode = '22023'; end if;
    if exists (select 1 from zil.reward_tiers a join zil.reward_tiers b on a.sort < b.sort and a.min_points >= b.min_points) then raise exception 'Each tier needs more points than the one below it.' using errcode = '22023'; end if;
  elsif p ->> 'what' = 'action' then
    update zil.reward_actions set points = (p ->> 'points')::integer, on_off = coalesce((p ->> 'on')::boolean, false) where code = p ->> 'code';
    if not found then raise exception 'That way to earn is not known.' using errcode = '22023'; end if;
  else raise exception 'That action is not available.' using errcode = '22023';
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'rewards.' || (p ->> 'what'), coalesce(p ->> 'email', p ->> 'code'), p - 'what');
  return jsonb_build_object('ok', true);
exception when invalid_text_representation or numeric_value_out_of_range or check_violation then raise exception 'Give whole numbers (points from 0, a percentage from 0 to 50).' using errcode = '22023';
end $$;

-- ---------------------------------------------------------------- the daily job
create function app.rewards_job() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r record; a zil.reward_actions; v_n integer := 0; v_months integer := app.rw_int('expire_months', 12); v_notice integer := app.rw_int('expire_notice_days', 30); v_bal integer;
  v_today date := (now() at time zone 'America/Toronto')::date; o jsonb;
begin
  if not app.rewards_on() then return jsonb_build_object('off', true); end if;
  -- birthday points on the day, with the birthday discount named when the tier has one
  select * into a from zil.reward_actions where code = 'birthday' and on_off;
  for r in select id, email, name from zil.customers where birthday is not null and deleted_at is null and to_char(birthday, 'MM-DD') = to_char(v_today, 'MM-DD') loop
    if a.code is not null then perform app.rewards_award(r.id, a.points, a.label, 'bday:' || r.id || ':' || extract(year from v_today)); end if;
    o := app.rewards_occasion(r.id, v_today);
    perform app.email_enqueue('customer_rewards_birthday', r.email, jsonb_build_object('name', coalesce(r.name, ''), 'points', coalesce(a.points, 0),
      'pct', coalesce((o ->> 'pct')::integer, 0), 'days', app.rw_int('birthday_window_days', 7)), 'transactional', 'rwbday:' || r.id || ':' || extract(year from v_today));
    v_n := v_n + 1;
  end loop;
  -- unused codes that ended give their points back
  for r in select * from zil.promo_codes where reward_customer_id is not null and used_at is null and expires_at < now()
             and not exists (select 1 from zil.reward_ledger l where l.source_key = 'ended:' || code) loop
    insert into zil.reward_ledger (customer_id, kind, points, label, source_key) values (r.reward_customer_id, 'refund', r.reward_points, 'Code ' || r.code || ' ended unused', 'ended:' || r.code) on conflict (source_key) do nothing;
  end loop;
  -- expiry: a reminder before, then the balance ends after the months without an earn or redeem
  for r in select l.customer_id, max(l.created_at) last_at, c.email, c.name from zil.reward_ledger l join zil.customers c on c.id = l.customer_id
             where l.kind in ('earn', 'redeem', 'adjust') and c.deleted_at is null group by l.customer_id, c.email, c.name loop
    v_bal := app.rewards_balance(r.customer_id);
    continue when v_bal <= 0;
    if r.last_at < now() - make_interval(months => v_months) then
      insert into zil.reward_ledger (customer_id, kind, points, label, source_key) values (r.customer_id, 'expire', -v_bal, 'Points ended after ' || v_months || ' months without an order', 'expire:' || r.customer_id || ':' || r.last_at)
      on conflict (source_key) do nothing;
    elsif r.last_at < now() - make_interval(months => v_months) + make_interval(days => v_notice) then
      perform app.email_enqueue('customer_rewards_expiring', r.email, jsonb_build_object('name', coalesce(r.name, ''), 'points', v_bal, 'until', to_char(r.last_at + make_interval(months => v_months), 'FMMonth FMDD, YYYY')),
        'transactional', 'rwexp:' || r.customer_id || ':' || r.last_at);
    end if;
  end loop;
  return jsonb_build_object('birthdays', v_n);
end $$;

-- ---------------------------------------------------------------- updates, the door, grants
insert into zil.notice_kind (template, urgent, topic, title, body, link, text_body) values
  ('customer_rewards_earned', false, 'account', 'You earned {points} points', 'Order {order_number} earned {points} points. You have {balance} points to use.', '/account/rewards', null),
  ('customer_rewards_tier_up', false, 'account', 'Welcome to {tier}', 'You reached {tier} in Zillions Rewards. Your perks: {perks}.', '/account/rewards', null),
  ('customer_rewards_code', false, 'account', 'Your code for {amount} off', 'Use {code} at checkout within {days} days.', '/account/rewards', null),
  ('customer_rewards_birthday', false, 'account', 'Happy birthday from Zillions', 'We added {points} points to your account.', '/account/rewards', null),
  ('customer_rewards_expiring', false, 'account', 'Your {points} points end soon', 'Order or turn them into a code before {until} to keep them.', '/account/rewards', null);

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    else raise exception 'That action is not available.'$o$,
  $n$    when 'admin_read:rewards' then return app.rewards_admin_view(p);
    when 'admin_do:rewards_do' then return app.rewards_admin_do(p, p_staff);
    else raise exception 'That action is not available.'$n$);

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.prokind = 'f' and p.proname = any (array['rewards_on', 'rw_int', 'rewards_balance', 'rewards_points_12m', 'rewards_tier_of', 'ontario_holidays',
              'rewards_occasion', 'rewards_award', 'rewards_on_order', 'customer_rewards', 'rewards_new_code', 'customer_rewards_redeem', 'customer_rewards_cancel', 'customer_birthday_set',
              'rewards_admin_view', 'rewards_admin_do', 'rewards_job']) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    if f.sig::text not like '%rewards_on_order%' then execute format('grant execute on function %s to service_role', f.sig); end if;
  end loop;
end $$;

update app.schema_marker set version = 50, applied_at = now();
