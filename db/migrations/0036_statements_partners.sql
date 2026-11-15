-- R4: monthly print shop statements (earned, charges, payouts with their transfer ids), shop charges taken from the next
-- payout, and referral partners (link, attribution once per order, commission that follows refunds, keyed portal, paid
-- by Finance). See docs/changes/2026-11-15-0036_statements_partners.md.

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

insert into zil.settings (key, value, label) values
  ('statements', jsonb_build_object('day', 2), 'Print shop statements: the day of the month the statement of the month before is made (1 to 28)'),
  ('partners', jsonb_build_object('enabled', true, 'commission_pct', 10, 'cookie_days', 30, 'approve_days_after_delivery', 30, 'min_payout_cents', 2500),
   'Referral partners: on or off, the default commission on the order before tax and shipping, days a link is remembered, days after delivery a commission is approved, the least paid at once');

-- ---------------------------------------------------------------- shop charges (a reprint's blanks when the shop was at fault)
create table zil.shop_charges (
  id           uuid primary key default gen_random_uuid(),
  shop_id      uuid not null references zil.print_shops (id) on delete cascade,
  claim_id     uuid unique references zil.order_claims (id) on delete set null,
  reason       text not null check (length(reason) between 3 and 300),
  amount_cents bigint not null check (amount_cents > 0),
  taken_cents  bigint not null default 0 check (taken_cents >= 0),
  status       text not null default 'open' check (status in ('open', 'taken', 'waived')),
  created_at   timestamptz not null default now(),
  check (taken_cents <= amount_cents)
);
create index shop_charges_shop on zil.shop_charges (shop_id, created_at desc);
create table zil.shop_charge_takes (
  id         uuid primary key default gen_random_uuid(),
  charge_id  uuid not null references zil.shop_charges (id) on delete cascade,
  job_id     uuid references zil.fulfilment_jobs (id) on delete set null,
  amount_cents bigint not null check (amount_cents > 0),
  at         timestamptz not null default now()
);
create index shop_charge_takes_charge on zil.shop_charge_takes (charge_id);
create index shop_charge_takes_job on zil.shop_charge_takes (job_id);

-- Take open charges of a shop from an amount about to be paid, oldest first; returns what was taken (never more than p_max).
create function app.shop_charges_take(p_shop uuid, p_job uuid, p_max bigint) returns bigint
language plpgsql security definer set search_path = '' as $$
declare c record; v_left bigint := greatest(coalesce(p_max, 0), 0); v_take bigint; v_total bigint := 0;
begin
  if p_shop is null then return 0; end if;
  for c in select * from zil.shop_charges where shop_id = p_shop and status = 'open' order by created_at, id for update loop
    exit when v_left = 0;
    v_take := least(c.amount_cents - c.taken_cents, v_left);
    insert into zil.shop_charge_takes (charge_id, job_id, amount_cents) values (c.id, p_job, v_take);
    update zil.shop_charges set taken_cents = taken_cents + v_take, status = case when taken_cents + v_take = amount_cents then 'taken' else 'open' end where id = c.id;
    v_left := v_left - v_take; v_total := v_total + v_take;
  end loop;
  return v_total;
end $$;

-- A reprint at the shop's cost records its charge.
select pg_temp.patch_fn('app.claim_act(jsonb, uuid)'::regprocedure,
  $o$    perform app.email_enqueue('customer_claim_reprint',$o$,
  $n$    if c.shop_charge_cents > 0 then
      insert into zil.shop_charges (shop_id, claim_id, reason, amount_cents) values (j.shop_id, c.id, 'Blanks at cost for reprint ' || j.number || ' (' || c.number || ')', c.shop_charge_cents)
      on conflict (claim_id) do nothing;
    end if;
    perform app.email_enqueue('customer_claim_reprint',$n$);

-- A shipped job's payout is its pay less any open charges; nothing is queued when the charges take all of it.
select pg_temp.patch_fn('app.job_step(uuid, text, text, jsonb, uuid)'::regprocedure, $o$v_hold integer; v_payout uuid;$o$, $n$v_hold integer; v_payout uuid; v_net bigint;$n$);
select pg_temp.patch_fn('app.job_step(uuid, text, text, jsonb, uuid)'::regprocedure,
  $o$    if j.payout_cents > 0 and s.id is not null then$o$,
  $n$    v_net := j.payout_cents - app.shop_charges_take(s.id, j.id, j.payout_cents);
    if v_net > 0 and s.id is not null then$n$);
select pg_temp.patch_fn('app.job_step(uuid, text, text, jsonb, uuid)'::regprocedure,
  $o$'reference', j.number, 'amount_cents', j.payout_cents,$o$, $n$'reference', j.number, 'amount_cents', v_net,$n$);
select pg_temp.patch_fn('app.job_step(uuid, text, text, jsonb, uuid)'::regprocedure,
  $o$'job_number', j.number, 'amount', app.money(j.payout_cents),$o$, $n$'job_number', j.number, 'amount', app.money(v_net),$n$);

-- ---------------------------------------------------------------- monthly print shop statements
create table zil.shop_statements (
  id            uuid primary key default gen_random_uuid(),
  shop_id       uuid not null references zil.print_shops (id) on delete cascade,
  period_start  date not null check (extract(day from period_start) = 1),
  period_end    date not null,
  jobs          jsonb not null default '[]'::jsonb,
  charges       jsonb not null default '[]'::jsonb,
  payouts       jsonb not null default '[]'::jsonb,
  earned_cents  bigint not null default 0,
  charges_cents bigint not null default 0,
  paid_cents    bigint not null default 0,
  pending_cents bigint not null default 0,
  final         boolean not null default false,
  created_at    timestamptz not null default now(),
  unique (shop_id, period_start),
  check (period_end > period_start)
);
create index shop_statements_period on zil.shop_statements (period_start desc);

-- One shop's statement of one month: jobs shipped in it (what each earned), charges made in it, payouts sent in it (with
-- the payment provider's transfer id), and what is still to be paid. Made again it gives the same numbers.
create function app.shop_statement_make(p_shop uuid, p_month date, p_final boolean default false) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_start date := date_trunc('month', p_month)::date; v_end date := (date_trunc('month', p_month) + interval '1 month')::date; v_id uuid;
  v_jobs jsonb; v_charges jsonb; v_payouts jsonb; v_pending bigint;
begin
  select coalesce(jsonb_agg(jsonb_build_object('number', j.number, 'shipped_on', (j.shipped_at at time zone 'America/Toronto')::date, 'item', app.job_item_text(i), 'pieces', j.quantity,
           'reprint', j.reprint_of is not null, 'earned_cents', j.payout_cents) order by j.shipped_at, j.number), '[]'::jsonb)
    into v_jobs from zil.fulfilment_jobs j join zil.order_items i on i.id = j.order_item_id
   where j.shop_id = p_shop and j.shipped_at >= v_start and j.shipped_at < v_end;
  select coalesce(jsonb_agg(jsonb_build_object('on', (c.created_at at time zone 'America/Toronto')::date, 'reason', c.reason, 'amount_cents', c.amount_cents) order by c.created_at), '[]'::jsonb)
    into v_charges from zil.shop_charges c where c.shop_id = p_shop and c.created_at >= v_start and c.created_at < v_end and c.status <> 'waived';
  select coalesce(jsonb_agg(jsonb_build_object('reference', p.reference, 'sent_on', (p.sent_at at time zone 'America/Toronto')::date, 'amount_cents', p.amount_cents, 'transfer_id', p.transfer_id) order by p.sent_at), '[]'::jsonb)
    into v_payouts from app.payout p where p.party_id = p_shop and p.status = 'sent' and p.sent_at >= v_start and p.sent_at < v_end;
  select coalesce(sum(amount_cents), 0) into v_pending from app.payout where party_id = p_shop and status in ('pending', 'held', 'sending') and created_at < v_end;
  if exists (select 1 from zil.shop_statements where shop_id = p_shop and period_start = v_start and final) then
    select id into v_id from zil.shop_statements where shop_id = p_shop and period_start = v_start; return v_id;   -- a final statement is never changed
  end if;
  insert into zil.shop_statements (shop_id, period_start, period_end, jobs, charges, payouts, earned_cents, charges_cents, paid_cents, pending_cents, final)
  values (p_shop, v_start, v_end - 1, v_jobs, v_charges, v_payouts,
          (select coalesce(sum((x ->> 'earned_cents')::bigint), 0) from jsonb_array_elements(v_jobs) x),
          (select coalesce(sum((x ->> 'amount_cents')::bigint), 0) from jsonb_array_elements(v_charges) x),
          (select coalesce(sum((x ->> 'amount_cents')::bigint), 0) from jsonb_array_elements(v_payouts) x), v_pending, p_final)
  on conflict (shop_id, period_start) do update set jobs = excluded.jobs, charges = excluded.charges, payouts = excluded.payouts, earned_cents = excluded.earned_cents,
      charges_cents = excluded.charges_cents, paid_cents = excluded.paid_cents, pending_cents = excluded.pending_cents, final = excluded.final, created_at = now()
  returning id into v_id;
  return v_id;
end $$;

-- The monthly run (tick): on the set day, the month before, for every shop with anything in it. Each shop is emailed once.
create function app.shop_statements_run(p_today date default current_date) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_day integer := least(greatest(coalesce((app.setting('statements') ->> 'day')::integer, 2), 1), 28); v_month date := (date_trunc('month', p_today) - interval '1 month')::date;
  s record; v_id uuid; st zil.shop_statements; v_n integer := 0;
begin
  if extract(day from p_today) < v_day then return jsonb_build_object('ok', true, 'made', 0); end if;
  for s in select x.id, x.name, x.email from zil.print_shops x
            where exists (select 1 from zil.fulfilment_jobs j where j.shop_id = x.id and j.shipped_at >= v_month and j.shipped_at < v_month + interval '1 month')
               or exists (select 1 from app.payout p where p.party_id = x.id and p.sent_at >= v_month and p.sent_at < v_month + interval '1 month')
               or exists (select 1 from zil.shop_charges c where c.shop_id = x.id and c.created_at >= v_month and c.created_at < v_month + interval '1 month') loop
    -- one Finance made during the month is made again with the whole month; the final one is made once
    if exists (select 1 from zil.shop_statements where shop_id = s.id and period_start = v_month and final) then continue; end if;
    v_id := app.shop_statement_make(s.id, v_month, true);
    select * into st from zil.shop_statements where id = v_id;
    perform app.email_enqueue('shop_statement_ready', s.email, jsonb_build_object('shop_name', s.name, 'statement_id', st.id, 'month', to_char(v_month, 'FMMonth YYYY'),
      'earned', app.money(st.earned_cents), 'charges', app.money(st.charges_cents), 'paid', app.money(st.paid_cents)), 'transactional', 'shop_statement:' || st.id);
    v_n := v_n + 1;
  end loop;
  if v_n > 0 then
    perform app.email_staff('staff_shop_statements_ready', jsonb_build_object('month', to_char(v_month, 'FMMonth YYYY'), 'count', v_n), 'shop_statements:' || v_month);
  end if;
  return jsonb_build_object('ok', true, 'made', v_n);
end $$;

create function app.shop_statements_of(p_shop uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'period_start', s.period_start, 'earned_cents', s.earned_cents, 'charges_cents', s.charges_cents, 'paid_cents', s.paid_cents) order by s.period_start desc), '[]'::jsonb)
    from zil.shop_statements s where s.shop_id = p_shop $$;

create function app.shop_statement_json(p_id uuid, p_shop uuid default null) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(s) || jsonb_build_object('shop_name', x.name, 'shop_address', app.shop_address_text(x))
    from zil.shop_statements s join zil.print_shops x on x.id = s.shop_id where s.id = p_id and (p_shop is null or s.shop_id = p_shop) $$;

-- what the shop's own portal reads
create function app.shop_statements(p_customer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$ select app.shop_statements_of(app.shop_of(p_customer)) where app.shop_of(p_customer) is not null $$;
create function app.shop_statement(p_customer uuid, p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$ select app.shop_statement_json(p_id, app.shop_of(p_customer)) where app.shop_of(p_customer) is not null $$;

-- ---------------------------------------------------------------- referral partners
create table zil.partners (
  id             uuid primary key default gen_random_uuid(),
  code           text not null unique check (code ~ '^[a-z0-9][a-z0-9-]{2,29}$'),
  name           text not null check (length(name) between 2 and 120),
  email          text not null check (email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  kind           text not null default 'referral' check (kind in ('referral', 'agency', 'reseller', 'creator')),
  commission_pct numeric(5,2) not null check (commission_pct >= 0 and commission_pct <= 50),
  status         text not null default 'active' check (status in ('active', 'paused', 'ended')),
  portal_sha256  text not null unique check (portal_sha256 ~ '^[0-9a-f]{64}$'),
  clicks         integer not null default 0,
  notes          text check (notes is null or length(notes) <= 2000),
  created_by     uuid references app.staff (id) on delete set null,
  created_at     timestamptz not null default now()
);
create index partners_created_by on zil.partners (created_by);
alter table zil.orders add column partner_id uuid references zil.partners (id) on delete set null;
create index orders_partner on zil.orders (partner_id) where partner_id is not null;

create table zil.partner_commissions (
  id              uuid primary key default gen_random_uuid(),
  partner_id      uuid not null references zil.partners (id) on delete cascade,
  order_id        uuid not null unique references zil.orders (id) on delete cascade,
  base_cents      bigint not null check (base_cents >= 0),
  pct             numeric(5,2) not null,
  amount_cents    bigint not null check (amount_cents >= 0),
  status          text not null default 'pending' check (status in ('pending', 'approved', 'paid', 'reversed')),
  approved_at     timestamptz,
  paid_at         timestamptz,
  paid_reference  text check (paid_reference is null or length(paid_reference) <= 120),
  paid_by         uuid references app.staff (id) on delete set null,
  created_at      timestamptz not null default now()
);
create index partner_commissions_partner on zil.partner_commissions (partner_id, created_at desc);
create index partner_commissions_paid_by on zil.partner_commissions (paid_by);

do $$
declare t text;
begin
  foreach t in array array['shop_charges', 'shop_charge_takes', 'shop_statements', 'partners', 'partner_commissions'] loop
    execute format('alter table zil.%I enable row level security', t);
    execute format('revoke all on zil.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;

-- A click on a partner link: counted, and the code is good (the site then remembers it in a cookie).
create function app.partner_click(p_code text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v uuid;
begin
  if not coalesce((app.setting('partners') ->> 'enabled')::boolean, true) then return jsonb_build_object('ok', false); end if;
  update zil.partners set clicks = clicks + 1 where code = lower(left(p_code, 30)) and status = 'active' returning id into v;
  return jsonb_build_object('ok', v is not null, 'days', coalesce((app.setting('partners') ->> 'cookie_days')::integer, 30));
end $$;

-- An unpaid Zillions order takes the partner of the link the buyer came by (never a store order, never changed later).
create function app.order_partner_set(p_order uuid, p_code text) returns void
language sql security definer set search_path = '' as $$
  update zil.orders o set partner_id = p.id from zil.partners p
   where o.id = p_order and o.partner_id is null and o.paid_at is null
     and (o.tenant_id is null or exists (select 1 from zil.tenants t where t.id = o.tenant_id and t.is_zillions))
     and p.code = lower(left(p_code, 30)) and p.status = 'active' and coalesce((app.setting('partners') ->> 'enabled')::boolean, true) $$;

-- A paid order credits its partner once (unique per order); a refund lowers the commission in proportion, a full refund
-- or a cancellation reverses it; delivered and past the set days, it is approved for payment.
create function app.partner_commission_follow() returns trigger
language plpgsql security definer set search_path = '' as $$
declare p zil.partners; v_base bigint; c zil.partner_commissions; v_new bigint;
begin
  if new.partner_id is null then return new; end if;
  if new.paid_at is not null and old.paid_at is null then
    select * into p from zil.partners where id = new.partner_id;
    v_base := greatest(new.subtotal_cents + new.setup_cents - new.discount_cents, 0);
    insert into zil.partner_commissions (partner_id, order_id, base_cents, pct, amount_cents)
    values (p.id, new.id, v_base, p.commission_pct, round(v_base * p.commission_pct / 100.0)::bigint)
    on conflict (order_id) do nothing;
  end if;
  select * into c from zil.partner_commissions where order_id = new.id for update;
  if c.id is null or c.status in ('paid', 'reversed') then return new; end if;
  if new.status in ('cancelled', 'refunded') or (new.paid_cents > 0 and new.refunded_cents >= new.paid_cents) then
    update zil.partner_commissions set status = 'reversed', amount_cents = 0 where id = c.id;
  elsif new.refunded_cents > coalesce(old.refunded_cents, 0) and new.paid_cents > 0 then
    v_new := round(c.base_cents * (1 - new.refunded_cents::numeric / new.paid_cents) * c.pct / 100.0)::bigint;
    update zil.partner_commissions set amount_cents = least(amount_cents, greatest(v_new, 0)) where id = c.id;
  end if;
  return new;
end $$;
create trigger partner_commission_follow after update of paid_at, status, refunded_cents on zil.orders for each row execute function app.partner_commission_follow();

create function app.partners_tick() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_days integer := coalesce((app.setting('partners') ->> 'approve_days_after_delivery')::integer, 30); v_n integer;
begin
  with a as (
    update zil.partner_commissions c set status = 'approved', approved_at = now()
      from zil.orders o where o.id = c.order_id and c.status = 'pending' and o.status = 'delivered' and c.amount_cents > 0
       and coalesce((select max(e.at) from zil.order_events e where e.order_id = o.id and e.to_status = 'delivered'),
                    (select max(f.delivered_at) from zil.fulfilment_jobs f where f.order_id = o.id)) < now() - make_interval(days => v_days) returning c.id)
  select count(*) into v_n from a;
  if exists (select 1 from zil.partner_commissions c join zil.partners p on p.id = c.partner_id where c.status = 'approved'
              group by p.id having sum(c.amount_cents) >= coalesce((app.setting('partners') ->> 'min_payout_cents')::bigint, 2500)) then
    perform app.email_staff('staff_commissions_due', jsonb_build_object('approved', v_n), 'commissions_due:' || to_char(current_date, 'IYYY-IW'));
  end if;
  return jsonb_build_object('ok', true, 'approved', v_n);
end $$;

create function app.partner_json(p zil.partners) returns jsonb
language sql stable security definer set search_path = '' as $$
  select (to_jsonb(p) - 'portal_sha256') || jsonb_build_object(
    'orders', (select count(*) from zil.partner_commissions c where c.partner_id = p.id and c.status <> 'reversed'),
    'pending_cents', (select coalesce(sum(amount_cents), 0) from zil.partner_commissions c where c.partner_id = p.id and c.status = 'pending'),
    'approved_cents', (select coalesce(sum(amount_cents), 0) from zil.partner_commissions c where c.partner_id = p.id and c.status = 'approved'),
    'paid_cents', (select coalesce(sum(amount_cents), 0) from zil.partner_commissions c where c.partner_id = p.id and c.status = 'paid')) $$;

create function app.partners_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app.partner_json(p) order by p.created_at desc), '[]'::jsonb) from zil.partners p $$;

create function app.partner_detail(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.partner_json(p) || jsonb_build_object('commissions', (select coalesce(jsonb_agg(jsonb_build_object('id', c.id, 'order_number', o.number, 'order_id', o.id, 'order_status', o.status,
      'base_cents', c.base_cents, 'pct', c.pct, 'amount_cents', c.amount_cents, 'status', c.status, 'created_at', c.created_at, 'paid_reference', c.paid_reference) order by c.created_at desc), '[]'::jsonb)
      from zil.partner_commissions c join zil.orders o on o.id = c.order_id where c.partner_id = p.id))
  from zil.partners p where p.id = p_id $$;

-- Admin and Finance add or change a partner. A new partner gets its portal key (only the hash is kept) by email.
create function app.partner_save(p jsonb, p_staff uuid, p_portal_sha256 text default null, p_portal_token text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r zil.partners; v_pct numeric := coalesce((p ->> 'commission_pct')::numeric, (app.setting('partners') ->> 'commission_pct')::numeric, 10);
begin
  if current_setting('app.staff_role', true) not in ('admin', 'finance') and not exists (select 1 from app.staff where id = p_staff and owner) then
    raise exception 'This is for Finance and Admin.' using errcode = '42501';
  end if;
  if p ->> 'id' is null then
    if p_portal_sha256 is null then raise exception 'A new partner needs its portal key.' using errcode = '22023'; end if;
    if exists (select 1 from zil.partners where code = lower(p ->> 'code')) then raise exception 'That link code is taken. Choose another.' using errcode = '22023'; end if;
    insert into zil.partners (code, name, email, kind, commission_pct, portal_sha256, notes, created_by)
    values (lower(btrim(p ->> 'code')), btrim(p ->> 'name'), lower(btrim(p ->> 'email')), coalesce(nullif(p ->> 'kind', ''), 'referral'), v_pct, p_portal_sha256, nullif(btrim(p ->> 'notes'), ''), p_staff)
    returning * into r;
  else
    update zil.partners set name = coalesce(nullif(btrim(p ->> 'name'), ''), name), email = coalesce(nullif(lower(btrim(p ->> 'email')), ''), email),
        commission_pct = coalesce((p ->> 'commission_pct')::numeric, commission_pct), status = coalesce(nullif(p ->> 'status', ''), status),
        portal_sha256 = coalesce(p_portal_sha256, portal_sha256), notes = coalesce(nullif(btrim(p ->> 'notes'), ''), notes)
      where id = (p ->> 'id')::uuid returning * into r;
    if r.id is null then raise exception 'That partner does not exist.' using errcode = '22023'; end if;
  end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'partner.save', r.id::text, jsonb_build_object('code', r.code, 'pct', r.commission_pct, 'status', r.status));
  -- the private page link goes in the email only; the database keeps its hash
  if p_portal_sha256 is not null and p_portal_token is not null and app.sha256_hex(p_portal_token) = p_portal_sha256 then
    perform app.email_enqueue('partner_welcome', r.email, jsonb_build_object('partner_name', r.name, 'code', r.code, 'pct', r.commission_pct::text, 'portal_token', p_portal_token,
      'days', coalesce((app.setting('partners') ->> 'cookie_days')::integer, 30)), 'transactional', 'partner_welcome:' || r.id || ':' || left(p_portal_sha256, 12));
  end if;
  return jsonb_build_object('ok', true, 'id', r.id, 'code', r.code, 'name', r.name, 'email', r.email);
end $$;

-- Finance records a payment of every approved commission of a partner (sent outside: bank transfer or e-transfer).
create function app.partner_pay(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r zil.partners; v_total bigint; v_ref text := btrim(coalesce(p ->> 'reference', ''));
begin
  if current_setting('app.staff_role', true) not in ('admin', 'finance') and not exists (select 1 from app.staff where id = p_staff and owner) then
    raise exception 'This is for Finance and Admin.' using errcode = '42501';
  end if;
  select * into r from zil.partners where id = (p ->> 'id')::uuid;
  if r.id is null then raise exception 'That partner does not exist.' using errcode = '22023'; end if;
  if length(v_ref) < 3 then raise exception 'Enter the payment reference (the transfer or e-transfer number).' using errcode = '22023'; end if;
  with u as (update zil.partner_commissions set status = 'paid', paid_at = now(), paid_reference = left(v_ref, 120), paid_by = p_staff
               where partner_id = r.id and status = 'approved' returning amount_cents)
  select coalesce(sum(amount_cents), 0) into v_total from u;
  if v_total = 0 then raise exception 'Nothing is approved to pay yet.' using errcode = '22023'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'partner.pay', r.id::text, jsonb_build_object('amount_cents', v_total, 'reference', v_ref));
  perform app.email_enqueue('partner_commission_paid', r.email, jsonb_build_object('partner_name', r.name, 'amount', app.money(v_total), 'reference', left(v_ref, 120)), 'transactional', 'partner_paid:' || r.id || ':' || v_ref);
  return jsonb_build_object('ok', true, 'paid_cents', v_total);
end $$;

-- The partner's own page by its key: its link, clicks, and each referred order's commission (order numbers only).
create function app.partner_portal(p_sha256 text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('name', p.name, 'code', p.code, 'status', p.status, 'commission_pct', p.commission_pct, 'clicks', p.clicks,
      'pending_cents', x ->> 'pending_cents', 'approved_cents', x ->> 'approved_cents', 'paid_cents', x ->> 'paid_cents',
      'approve_days', coalesce((app.setting('partners') ->> 'approve_days_after_delivery')::integer, 30),
      'cookie_days', coalesce((app.setting('partners') ->> 'cookie_days')::integer, 30),
      'commissions', (select coalesce(jsonb_agg(jsonb_build_object('order_number', o.number, 'on', (c.created_at at time zone 'America/Toronto')::date, 'amount_cents', c.amount_cents, 'status', c.status)
                       order by c.created_at desc), '[]'::jsonb) from zil.partner_commissions c join zil.orders o on o.id = c.order_id where c.partner_id = p.id))
    from zil.partners p, lateral (select app.partner_json(p) as x) j(x) where p.portal_sha256 = p_sha256 $$;

-- ---------------------------------------------------------------- updates and the door
insert into zil.notice_kind (template, urgent, topic, title, body, link, text_body) values
  ('shop_statement_ready', false, 'account', 'Your statement for {month}', 'Earned {earned}, charges {charges}, paid {paid}.', '/shop/statements/{statement_id}', null);

select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    else raise exception 'That action is not available.'$o$,
  $n$    when 'staff_read:shop_statements' then
      if v_role not in ('admin', 'finance') and not v_owner then raise exception 'This is for Finance.' using errcode = '42501'; end if;
      return app.shop_statements_of((p ->> 'shop_id')::uuid);
    when 'staff_read:shop_statement' then
      if v_role not in ('admin', 'finance') and not v_owner then raise exception 'This is for Finance.' using errcode = '42501'; end if;
      return app.shop_statement_json((p ->> 'id')::uuid);
    when 'staff_do:shop_statement_make' then
      if v_role not in ('admin', 'finance') and not v_owner then raise exception 'This is for Finance.' using errcode = '42501'; end if;
      return jsonb_build_object('ok', true, 'id', app.shop_statement_make((p ->> 'shop_id')::uuid, (p ->> 'month')::date));
    when 'staff_read:partners' then
      if v_role not in ('admin', 'finance', 'sales') and not v_owner then raise exception 'This is for Finance and Sales.' using errcode = '42501'; end if;
      return app.partners_list();
    when 'staff_read:partner' then
      if v_role not in ('admin', 'finance', 'sales') and not v_owner then raise exception 'This is for Finance and Sales.' using errcode = '42501'; end if;
      return app.partner_detail((p ->> 'id')::uuid);
    when 'staff_do:partner_pay' then return app.partner_pay(p, p_staff);
    when 'staff_do:partner_save' then return app.partner_save(p - 'portal_sha256' - 'portal_token', p_staff, p ->> 'portal_sha256', p ->> 'portal_token');
    else raise exception 'That action is not available.'$n$);

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype and p.proname = any (array['shop_charges_take', 'shop_statement_make', 'shop_statements_run',
              'shop_statements_of', 'shop_statement_json', 'shop_statements', 'shop_statement', 'partner_click', 'order_partner_set', 'partners_tick', 'partner_json', 'partners_list',
              'partner_detail', 'partner_save', 'partner_pay', 'partner_portal']) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;
revoke all on function app.partner_commission_follow() from public, anon, authenticated;

update app.schema_marker set version = 36, applied_at = now();
