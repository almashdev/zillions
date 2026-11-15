-- The fulfilment chain (new: neither the old site nor the platform this business copies from has it; BUILD_PLAN R3 rows
-- "Order routing to a supplier", "Supplier portal", "Supplier agreement set", and R4 "Payouts" in Zillions terms).
--
-- A paid order line becomes one FULFILMENT JOB. The job picks a PRINT SHOP (active, does the print method, serves the
-- ship-to province, has room, cheapest rate first) and a BLANKS PROVIDER (has every size in stock in the colour, lowest
-- cost). A BLANKS PURCHASE ORDER goes to the provider with the shop as the ship-to address. The shop receives the
-- blanks, prints once the artwork is approved (the order is in production), and ships straight to the customer with a
-- tracking number. When every job of an order has shipped, the order is shipped (the customer email of 0026 goes);
-- when every job is delivered, the order is delivered. Each shipped job queues one payout to the shop through the kit
-- payout queue (0030). Problems (no stock, no shop, misprint, late, damaged or short blanks) put an issue on the job,
-- a To-do for Production, an alert and an email to the team.
--
-- Who sees what: staff through the door; a print shop through its members' customer sign-in (app.shop_*), and never
-- the retail price or the Zillions margin of a Zillions order; a provider through the one link in its purchase order
-- email (only the hash of the link is kept).

create function pg_temp.patch_fn(p_sig regprocedure, p_old text, p_new text) returns void
language plpgsql as $$
declare d text := pg_get_functiondef(p_sig);
begin
  if position(p_old in d) = 0 then raise exception 'the text to change was not found in %: %', p_sig, left(p_old, 120); end if;
  execute replace(d, p_old, p_new);
end $$;

-- ---------------------------------------------------------------- settings
insert into zil.settings (key, value, label) values
  ('fulfilment', jsonb_build_object(
     'auto_route', true,               -- route every line of an order as soon as it is paid
     'po_send_on', 'paid',             -- 'paid': order blanks at once (they take days); 'in_production': after the proof is approved
     'payout_hold_days', 7,            -- a shop's payout for a job waits this long after the job ships
     'po_confirm_hours', 24,           -- a provider that has not confirmed a purchase order by then makes a To-do
     'backlog_days_max', 10,           -- a shop with more open pieces than this many days of its capacity gets no new job
     'late_grace_days', 1,             -- a job past its ship-by date by this many days is late
     'default_turnaround_days', 5,     -- print days a shop promises when it has not said
     'provider_link_days', 30),        -- how long a provider's purchase order link works
   'Fulfilment: routing, purchase orders, payouts to print shops');

-- ---------------------------------------------------------------- blanks providers and their catalogue
create table zil.blank_providers (
  id            uuid primary key default gen_random_uuid(),
  code          text not null unique check (code ~ '^[a-z0-9][a-z0-9-]{1,30}$'),
  name          text not null check (length(btrim(name)) between 2 and 120),
  contact_name  text,
  order_email   text not null check (order_email = lower(order_email) and order_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone         text,
  website       text,
  -- how the catalogue arrives: a CSV staff upload, an API feed (adapter in src/integrations/blanks), or by hand
  feed          text not null default 'csv' check (feed in ('csv', 'api', 'manual')),
  api_kind      text check (api_kind is null or api_kind in ('sanmar', 'ss', 'alphabroder')),
  lead_days     integer not null default 3 check (lead_days between 0 and 60),
  active        boolean not null default true,
  notes         text check (notes is null or length(notes) <= 2000),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table zil.blank_skus (
  id            uuid primary key default gen_random_uuid(),
  provider_id   uuid not null references zil.blank_providers (id) on delete cascade,
  style         text not null check (length(btrim(style)) between 1 and 60),
  product_id    uuid references zil.products (id) on delete set null,
  color         text not null check (length(btrim(color)) between 1 and 60),
  size          text not null check (length(btrim(size)) between 1 and 12),
  provider_sku  text,
  cost_cents    bigint not null check (cost_cents >= 0),
  -- null: the provider does not report stock (the order is sent and the provider confirms)
  stock         integer check (stock is null or stock >= 0),
  stock_at      timestamptz,
  lead_days     integer check (lead_days is null or lead_days between 0 and 60),
  active        boolean not null default true,
  updated_at    timestamptz not null default now()
);
create unique index blank_skus_one on zil.blank_skus (provider_id, lower(style), lower(color), upper(size));
create index blank_skus_match on zil.blank_skus (lower(style), lower(color), upper(size)) where active;
create index blank_skus_product on zil.blank_skus (product_id);

-- ---------------------------------------------------------------- print shops
create table zil.print_shops (
  id               uuid primary key default gen_random_uuid(),
  slug             text not null unique check (slug ~ '^[a-z0-9][a-z0-9-]{1,40}$'),
  name             text not null check (length(btrim(name)) between 2 and 120),
  status           text not null default 'applied' check (status in ('applied', 'approved', 'active', 'paused', 'ended', 'declined')),
  contact_name     text,
  email            text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone            text,
  address          jsonb not null default '{}'::jsonb,       -- line1, line2, city, province, postal_code: where blanks are delivered
  province         text references zil.tax_rules (province),
  capabilities     text[] not null default '{}' check (capabilities <@ array['screen_print', 'embroidery', 'dtf', 'dtg']),
  service_provinces text[] not null default '{}',             -- empty: ships anywhere in Canada
  capacity_per_day integer not null default 100 check (capacity_per_day between 1 and 100000),
  turnaround_days  integer check (turnaround_days is null or turnaround_days between 1 and 60),
  lead_id          uuid references app.lead (id) on delete set null,
  agreement_request_id uuid references app.sign_request (id) on delete set null,
  agreement_signed_at timestamptz,
  approved_by      uuid references app.staff (id) on delete set null,
  approved_at      timestamptz,
  notes            text check (notes is null or length(notes) <= 4000),
  created_at       timestamptz not null default now(),
  updated_at       timestamptz not null default now()
);
create index print_shops_status on zil.print_shops (status, created_at desc);
create index print_shops_province on zil.print_shops (province);
create index print_shops_lead on zil.print_shops (lead_id);
create index print_shops_agreement on zil.print_shops (agreement_request_id);
create index print_shops_approved_by on zil.print_shops (approved_by);

-- People who sign in for a shop: by email, with the customer sign-in (a link by email). Owner may change the profile.
create table zil.print_shop_members (
  shop_id    uuid not null references zil.print_shops (id) on delete cascade,
  email      text not null check (email = lower(email) and email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  role       text not null default 'owner' check (role in ('owner', 'staff')),
  added_at   timestamptz not null default now(),
  primary key (shop_id, email)
);
create index print_shop_members_email on zil.print_shop_members (email);

-- What a shop charges Zillions per piece by method (blanks are bought by Zillions and are not in this price).
create table zil.print_shop_rates (
  shop_id               uuid not null references zil.print_shops (id) on delete cascade,
  method                text not null check (method in ('screen_print', 'embroidery', 'dtf', 'dtg')),
  unit_cents            bigint not null check (unit_cents >= 0),
  extra_location_cents  bigint not null default 0 check (extra_location_cents >= 0),
  setup_cents           bigint not null default 0 check (setup_cents >= 0),
  updated_at            timestamptz not null default now(),
  primary key (shop_id, method)
);

-- ---------------------------------------------------------------- jobs, purchase orders, events
create sequence zil.job_number_seq start 10001;
create sequence zil.po_number_seq start 10001;

create table zil.fulfilment_jobs (
  id                 uuid primary key default gen_random_uuid(),
  number             text not null unique,
  order_id           uuid not null references zil.orders (id) on delete cascade,
  order_item_id      uuid not null unique references zil.order_items (id) on delete cascade,
  shop_id            uuid references zil.print_shops (id),
  provider_id        uuid references zil.blank_providers (id),
  status             text not null default 'unrouted' check (status in ('unrouted', 'routed', 'blanks_ordered', 'blanks_shipped', 'blanks_received', 'printing', 'printed', 'shipped', 'delivered', 'cancelled')),
  issue              text check (issue is null or issue in ('out_of_stock', 'no_shop', 'no_blanks_source', 'capability', 'misprint', 'late', 'damaged', 'blanks_short', 'provider_problem', 'other')),
  issue_note         text check (issue_note is null or length(issue_note) <= 2000),
  issue_at           timestamptz,
  quantity           integer not null check (quantity > 0),
  revenue_cents      bigint not null default 0 check (revenue_cents >= 0),   -- the line as sold, before tax
  shipping_cents     bigint not null default 0 check (shipping_cents >= 0),  -- this line's share of the shipping charged
  blanks_cost_cents  bigint not null default 0 check (blanks_cost_cents >= 0),
  print_cost_cents   bigint not null default 0 check (print_cost_cents >= 0),
  platform_fee_cents bigint not null default 0 check (platform_fee_cents >= 0),
  payout_cents       bigint not null default 0 check (payout_cents >= 0),
  margin_cents       bigint not null default 0,
  white_label        boolean not null default false,
  print_due          date,
  ship_due           date,
  carrier            text,
  tracking           text check (tracking is null or length(tracking) <= 80),
  shipped_at         timestamptz,
  delivered_at       timestamptz,
  payout_id          uuid references app.payout (id) on delete set null,
  created_at         timestamptz not null default now(),
  updated_at         timestamptz not null default now()
);
create index fulfilment_jobs_order on zil.fulfilment_jobs (order_id);
create index fulfilment_jobs_shop on zil.fulfilment_jobs (shop_id, created_at desc);
create index fulfilment_jobs_provider on zil.fulfilment_jobs (provider_id);
create index fulfilment_jobs_status on zil.fulfilment_jobs (status, created_at desc);
create index fulfilment_jobs_issue on zil.fulfilment_jobs (created_at desc) where issue is not null;
create index fulfilment_jobs_payout on zil.fulfilment_jobs (payout_id);

create table zil.blank_purchase_orders (
  id             uuid primary key default gen_random_uuid(),
  number         text not null unique,
  job_id         uuid not null references zil.fulfilment_jobs (id) on delete cascade,
  provider_id    uuid not null references zil.blank_providers (id),
  ship_to        jsonb not null,
  lines          jsonb not null check (jsonb_typeof(lines) = 'array' and jsonb_array_length(lines) > 0),
  total_cents    bigint not null check (total_cents >= 0),
  status         text not null default 'draft' check (status in ('draft', 'sent', 'confirmed', 'shipped', 'received', 'problem', 'cancelled')),
  token_sha256   text unique check (token_sha256 is null or token_sha256 ~ '^[0-9a-f]{64}$'),
  link_expires_at timestamptz,
  sent_at        timestamptz,
  confirmed_at   timestamptz,
  expected_on    date,
  provider_ref   text check (provider_ref is null or length(provider_ref) <= 80),
  carrier        text,
  tracking       text check (tracking is null or length(tracking) <= 80),
  shipped_at     timestamptz,
  problem_note   text check (problem_note is null or length(problem_note) <= 2000),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
create index blank_pos_job on zil.blank_purchase_orders (job_id, created_at desc);
create index blank_pos_provider on zil.blank_purchase_orders (provider_id, created_at desc);
create index blank_pos_open on zil.blank_purchase_orders (sent_at) where status = 'sent';
create unique index blank_pos_one_open on zil.blank_purchase_orders (job_id) where status not in ('cancelled', 'problem');

create table zil.fulfilment_events (
  id      bigint generated always as identity primary key,
  job_id  uuid not null references zil.fulfilment_jobs (id) on delete cascade,
  at      timestamptz not null default now(),
  kind    text not null,
  actor   text not null,       -- 'staff', 'shop', 'provider' or 'system' (names are read from the staff table, never kept here)
  staff_id uuid references app.staff (id) on delete set null,
  note    text check (note is null or length(note) <= 2000)
);
create index fulfilment_events_job on zil.fulfilment_events (job_id, at desc);
create index fulfilment_events_staff on zil.fulfilment_events (staff_id);

do $$
declare t text;
begin
  foreach t in array array['blank_providers', 'blank_skus', 'print_shops', 'print_shop_members', 'print_shop_rates', 'fulfilment_jobs', 'blank_purchase_orders', 'fulfilment_events'] loop
    execute format('alter table zil.%I enable row level security', t);
    execute format('revoke all on zil.%I from public, anon, authenticated, service_role', t);
  end loop;
end $$;
revoke all on sequence zil.job_number_seq, zil.po_number_seq from public, anon, authenticated;

-- ---------------------------------------------------------------- the print shop agreement (kit e-sign)
insert into app.agreement_version (kind, version, title, body, body_sha256)
select 'print_shop_agreement', 1, 'Print shop partner agreement', b, app.sha256_hex(b) from (select $t$# Print shop partner agreement

This agreement is between Zillions (the platform) and {{shop_name}} (the print shop). It starts on the day it is signed.

## What the print shop does
- Accepts the jobs Zillions routes to it, within the capacity and turnaround it has set in its portal.
- Receives the blank garments Zillions orders for each job from a blanks provider, checks the count and condition the day they arrive, and reports a short or damaged delivery in the portal the same day.
- Prints only from the approved artwork shown in the portal, and only once the job says it is ready to print.
- Packs and ships each job straight to the customer, enters the carrier and tracking number in the portal, and never puts its own name, flyers or prices in a Zillions package.
- Reports a misprint, a delay or any other problem in the portal as soon as it is known.

## What Zillions does
- Finds the customers, takes the payments, buys the blanks and sends them to the print shop.
- Pays the print shop for each shipped job at the rates in its portal on the day the job was routed: {{rates}}.
- Pays through the payout account the print shop sets up in its portal. A job's payout is sent {{payout_hold_days}} days after it ships.

## Quality and reprints
- A job that arrives misprinted or damaged because of the print shop's work is reprinted by the print shop at its own cost, with blanks Zillions supplies at cost.
- A problem caused by the blanks or the artwork is Zillions' cost.

## Customers and privacy
- The customer's name and address are used only to ship that job and are deleted from the print shop's own systems after delivery.
- The print shop does not contact Zillions customers for its own business.

## Ending
- Either side may end this agreement with 14 days' written notice. Jobs already routed are finished under these terms.

Print shop: {{shop_name}}, {{shop_city}}
Signed for the print shop by: {{signer_name}}
$t$::text) x(b);

-- ---------------------------------------------------------------- helpers
create function app.fulfil_setting(p_key text) returns jsonb
language sql stable security definer set search_path = '' as $$ select app.setting('fulfilment') -> p_key $$;

create function app.job_event(p_job uuid, p_kind text, p_actor text, p_note text default null, p_staff uuid default null) returns void
language sql security definer set search_path = '' as $$
  insert into zil.fulfilment_events (job_id, kind, actor, staff_id, note) values (p_job, p_kind, p_actor, p_staff, left(nullif(btrim(p_note), ''), 2000)) $$;

create function app.shop_rate_cents(p_shop uuid, p_method text, p_qty integer, p_locations integer) returns bigint
language sql stable security definer set search_path = '' as $$
  select r.unit_cents * p_qty + r.extra_location_cents * greatest(p_locations - 1, 0) * p_qty + r.setup_cents
  from zil.print_shop_rates r where r.shop_id = p_shop and r.method = p_method $$;

-- Open pieces a shop has in hand (routed and not yet shipped).
create function app.shop_open_pieces(p_shop uuid) returns bigint
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(quantity), 0) from zil.fulfilment_jobs where shop_id = p_shop and status in ('routed', 'blanks_ordered', 'blanks_shipped', 'blanks_received', 'printing', 'printed') $$;

-- The sizes of a line as (size, qty). A line with no size breakdown is one size, OS.
create function app.item_sizes(i zil.order_items) returns table (size text, qty integer)
language sql stable set search_path = '' as $$
  select upper(k), v::integer from jsonb_each_text(i.sizes) s(k, v) where v ~ '^[0-9]+$' and v::integer > 0
  union all
  select 'OS', i.quantity where not exists (select 1 from jsonb_each_text(i.sizes) s(k, v) where v ~ '^[0-9]+$' and v::integer > 0) $$;

-- The cheapest provider that has every size of a line, with its PO lines. Null when nobody has them.
create function app.blanks_pick(p_item uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare i zil.order_items; v_style text; v_best jsonb;
begin
  select * into i from zil.order_items where id = p_item;
  select coalesce(nullif(p.sanmar_style, ''), p.slug) into v_style from zil.products p where p.id = i.product_id;
  with need as (select size, qty from app.item_sizes(i)),
  offers as (
    select s.provider_id, n.size, n.qty, s.id as sku_id, s.provider_sku, s.style, s.color, s.cost_cents, coalesce(s.lead_days, pr.lead_days) as lead_days,
           row_number() over (partition by s.provider_id, n.size order by s.cost_cents, s.id) as rk
      from need n
      join zil.blank_skus s on s.active and upper(s.size) = n.size and lower(s.color) = lower(i.color)
           and (s.product_id = i.product_id or (v_style is not null and lower(s.style) = lower(v_style)))
           and (s.stock is null or s.stock >= n.qty)
      join zil.blank_providers pr on pr.id = s.provider_id and pr.active
  ),
  full_cover as (
    select provider_id, sum(cost_cents * qty) as total, max(lead_days) as lead_days,
           jsonb_agg(jsonb_build_object('sku_id', sku_id, 'provider_sku', provider_sku, 'style', style, 'color', color, 'size', size, 'qty', qty, 'cost_cents', cost_cents) order by size) as lines
      from offers where rk = 1 group by provider_id having count(*) = (select count(*) from need)
  )
  select jsonb_build_object('provider_id', provider_id, 'total_cents', total, 'lead_days', lead_days, 'lines', lines) into v_best
    from full_cover order by total, lead_days, provider_id limit 1;
  return v_best;
end $$;

-- Does any active provider list this style and colour at all (in any size or stock)? Tells "no stock" from "no source".
create function app.blanks_known(p_item uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from zil.order_items i left join zil.products p on p.id = i.product_id
                   join zil.blank_skus s on s.active and lower(s.color) = lower(i.color) and (s.product_id = i.product_id or lower(s.style) = lower(coalesce(nullif(p.sanmar_style, ''), p.slug)))
                   join zil.blank_providers pr on pr.id = s.provider_id and pr.active
                  where i.id = p_item) $$;

-- The best shop for a line: active, does the method, serves the province, has room; cheapest rate, then least busy.
-- p_force: a shop that must be used (a white-label store's own shop), when it is active.
create function app.shop_pick(p_item uuid, p_force uuid default null, p_skip uuid default null) returns uuid
language sql stable security definer set search_path = '' as $$
  select s.id
    from zil.order_items i join zil.orders o on o.id = i.order_id
    join zil.print_shops s on s.status = 'active' and (p_force is null or s.id = p_force) and (p_skip is null or s.id <> p_skip)
         and i.print_method = any (s.capabilities) and (cardinality(s.service_provinces) = 0 or o.province = any (s.service_provinces))
         and exists (select 1 from zil.print_shop_rates r where r.shop_id = s.id and r.method = i.print_method)
   where i.id = p_item
     and app.shop_open_pieces(s.id) + i.quantity <= s.capacity_per_day * coalesce((app.fulfil_setting('backlog_days_max'))::integer, 10)
   order by app.shop_rate_cents(s.id, i.print_method, i.quantity, cardinality(i.locations)), app.shop_open_pieces(s.id)::numeric / s.capacity_per_day, s.created_at
   limit 1 $$;

-- Put an issue on a job: a To-do for Production (one open per job and issue), an alert to Production and Admin, an email
-- to the team inbox. The job keeps its status; staff resolve it (reroute, reorder, clear).
create function app.job_flag(p_job uuid, p_issue text, p_note text, p_actor text, p_staff uuid default null) returns void
language plpgsql security definer set search_path = '' as $$
declare j zil.fulfilment_jobs; o zil.orders; v_title text;
  v_label text := case p_issue when 'out_of_stock' then 'Blanks out of stock' when 'no_shop' then 'No print shop can take it' when 'no_blanks_source' then 'No provider lists these blanks'
    when 'capability' then 'The store''s shop cannot do this method' when 'misprint' then 'Misprint reported' when 'late' then 'Running late' when 'damaged' then 'Damaged in transit'
    when 'blanks_short' then 'Blanks short or wrong' when 'provider_problem' then 'Provider reported a problem' else 'Problem reported' end;
begin
  update zil.fulfilment_jobs set issue = p_issue, issue_note = left(nullif(btrim(p_note), ''), 2000), issue_at = now(), updated_at = now() where id = p_job returning * into j;
  select * into o from zil.orders where id = j.order_id;
  perform app.job_event(j.id, 'issue:' || p_issue, p_actor, p_note, p_staff);
  v_title := v_label || ': job ' || j.number || ' (order ' || o.number || ')';
  if not exists (select 1 from app.todo where source = 'job:' || j.id || ':' || p_issue and done_at is null) then
    insert into app.todo (title, priority, source, kind, role, detail, url, object_id, due)
    values (v_title, case when p_issue in ('misprint', 'late', 'no_shop', 'out_of_stock', 'no_blanks_source') then 1 else 2 end, 'job:' || j.id || ':' || p_issue, 'fulfilment', 'production',
            coalesce(left(nullif(btrim(p_note), ''), 500), v_label), '/staff/fulfilment/' || j.id, j.id::text, current_date + 1);
  end if;
  insert into app.alert (staff_id, code, tier, title, body, url, grp)
  select s.id, 'job_issue', case when p_issue in ('misprint', 'late') then 'urgent' else 'normal' end, v_title, left(coalesce(nullif(btrim(p_note), ''), v_label), 300), '/staff/fulfilment/' || j.id, 'fulfilment'
    from app.staff s where s.active and (s.owner or s.role in ('admin', 'production'));
  perform app.email_staff('staff_fulfilment_issue', jsonb_build_object('job_number', j.number, 'job_id', j.id, 'order_number', o.number, 'issue', v_label, 'note', nullif(btrim(p_note), '')),
    'job_issue:' || j.id || ':' || p_issue || ':' || to_char(now(), 'YYYYMMDDHH24'));
  perform app.live_bump(array['fulfilment', 'alerts']);
end $$;

create function app.job_issue_close(p_job uuid, p_issue text default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update app.todo set done_at = now() where source like 'job:' || p_job || ':%' and done_at is null and (p_issue is null or source = 'job:' || p_job || ':' || p_issue);
  update zil.fulfilment_jobs set issue = null, issue_note = null, issue_at = null, updated_at = now() where id = p_job and (p_issue is null or issue = p_issue);
end $$;

-- Shop and provider facts for emails and screens.
create function app.shop_address_text(s zil.print_shops) returns text
language sql immutable set search_path = '' as $$
  select concat_ws(', ', nullif(s.address ->> 'line1', ''), nullif(s.address ->> 'line2', ''), nullif(s.address ->> 'city', ''), nullif(s.address ->> 'province', ''), nullif(s.address ->> 'postal_code', '')) $$;

create function app.job_item_text(i zil.order_items) returns text
language sql stable set search_path = '' as $$
  select i.quantity || ' x ' || i.product_name || ' (' || i.color || '), ' || replace(i.print_method, '_', ' ') || ', ' || array_to_string(array(select replace(l, '_', ' ') from unnest(i.locations) l), ', ')
    || coalesce(' / sizes ' || (select string_agg(size || ' ' || qty, ', ' order by size) from app.item_sizes(i)), '') $$;

-- Send a purchase order: a fresh link for the provider (the token goes only in the email; its hash is kept).
create function app.po_send(p_po uuid, p_actor text default 'system', p_staff uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare po zil.blank_purchase_orders; pr zil.blank_providers; j zil.fulfilment_jobs; s zil.print_shops; v_token text := encode(public.gen_random_bytes(24), 'hex');
begin
  select * into po from zil.blank_purchase_orders where id = p_po for update;
  if not found then raise exception 'That purchase order does not exist.' using errcode = '22023'; end if;
  if po.status not in ('draft', 'sent') then raise exception 'This purchase order was already %.', po.status using errcode = '22023'; end if;
  select * into pr from zil.blank_providers where id = po.provider_id;
  select * into j from zil.fulfilment_jobs where id = po.job_id;
  select * into s from zil.print_shops where id = j.shop_id;
  update zil.blank_purchase_orders set status = 'sent', sent_at = now(), token_sha256 = app.sha256_hex(v_token),
      link_expires_at = now() + make_interval(days => coalesce((app.fulfil_setting('provider_link_days'))::integer, 30)), updated_at = now()
    where id = po.id returning * into po;
  update zil.fulfilment_jobs set status = 'blanks_ordered', updated_at = now() where id = j.id and status = 'routed';
  perform app.job_event(j.id, 'po_sent', p_actor, 'Purchase order ' || po.number || ' sent to ' || pr.name, p_staff);
  perform app.email_enqueue('provider_purchase_order', pr.order_email, jsonb_build_object('po_number', po.number, 'provider_name', pr.name, 'po_token', v_token,
    'ship_to_name', s.name, 'ship_to', app.shop_address_text(s), 'ship_to_phone', s.phone,
    'lines', (select jsonb_agg(jsonb_build_object('item', coalesce(x ->> 'provider_sku', x ->> 'style') || ', ' || (x ->> 'color') || ', size ' || (x ->> 'size'), 'qty', (x ->> 'qty')::integer,
      'total', app.money(((x ->> 'qty')::bigint) * (x ->> 'cost_cents')::bigint))) from jsonb_array_elements(po.lines) x),
    'total', app.money(po.total_cents)), 'transactional', 'po:' || po.id || ':' || to_char(now(), 'YYYYMMDDHH24MISS'));
  perform app.live_bump(array['fulfilment']);
  return jsonb_build_object('ok', true, 'number', po.number);
end $$;

-- Route one paid line: shop, provider, costs, purchase order. Called again by staff to reroute (p_shop / p_skip_shop).
create function app.job_route(p_item uuid, p_shop uuid default null, p_actor text default 'system', p_staff uuid default null, p_skip_shop uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  i zil.order_items; o zil.orders; t zil.tenants; j zil.fulfilment_jobs; s zil.print_shops; v_shop uuid; v_blanks jsonb; v_force uuid; v_wl boolean;
  v_ship bigint; v_print bigint; v_fee bigint; v_payout bigint; v_turn integer; v_lead integer; v_po zil.blank_purchase_orders; v_sub bigint;
begin
  select * into i from zil.order_items where id = p_item;
  if not found then raise exception 'That order line does not exist.' using errcode = '22023'; end if;
  select * into o from zil.orders where id = i.order_id;
  if o.status not in ('paid', 'in_production') then raise exception 'Only a paid order is sent to a print shop.' using errcode = '22023'; end if;
  select * into t from zil.tenants where id = o.tenant_id;
  v_wl := not t.is_zillions;
  -- a white-label store's orders go to the store's own shop (0032 adds the link; until then nothing is forced)
  v_force := case when v_wl then (select x.id from zil.print_shops x where x.id = (to_jsonb(t) ->> 'print_shop_id')::uuid) end;

  select * into j from zil.fulfilment_jobs where order_item_id = i.id for update;
  if found and j.status not in ('unrouted', 'routed', 'blanks_ordered') then raise exception 'This job is past ordering blanks; it cannot be routed again.' using errcode = '22023'; end if;
  if not found then
    insert into zil.fulfilment_jobs (number, order_id, order_item_id, quantity, white_label)
    values ('J-' || nextval('zil.job_number_seq'), o.id, i.id, i.quantity, v_wl) returning * into j;
    perform app.job_event(j.id, 'created', p_actor, app.job_item_text(i), p_staff);
  end if;
  -- a reroute cancels the open purchase order of the old route
  update zil.blank_purchase_orders set status = 'cancelled', updated_at = now() where job_id = j.id and status in ('draft', 'sent', 'confirmed');

  v_shop := coalesce(p_shop, app.shop_pick(i.id, v_force, p_skip_shop));
  if p_shop is not null and not exists (select 1 from zil.print_shops where id = p_shop and status = 'active') then raise exception 'That print shop is not active.' using errcode = '22023'; end if;
  v_blanks := app.blanks_pick(i.id);

  -- money of this line: its share of the shipping charged, the shop's price (Zillions order) or the store's take (white label)
  select coalesce(sum(line_total_cents), 0) into v_sub from zil.order_items where order_id = o.id;
  v_ship := case when v_sub > 0 then (o.shipping_cents * i.line_total_cents) / v_sub else 0 end;
  v_fee := case when v_wl then round(i.line_total_cents * t.platform_fee_pct / 100.0)::bigint else 0 end;

  if v_shop is null then
    update zil.fulfilment_jobs set shop_id = null, provider_id = (v_blanks ->> 'provider_id')::uuid, status = 'unrouted', revenue_cents = i.line_total_cents, shipping_cents = v_ship,
        blanks_cost_cents = coalesce((v_blanks ->> 'total_cents')::bigint, 0), updated_at = now() where id = j.id;
    perform app.job_flag(j.id, case when v_force is not null then 'capability' else 'no_shop' end,
      case when v_force is not null then 'The store''s own print shop is not active or does not offer ' || replace(i.print_method, '_', ' ') || '.' else 'No active print shop does ' || replace(i.print_method, '_', ' ') || ' for ' || o.province || ' with room.' end, p_actor, p_staff);
    return jsonb_build_object('ok', false, 'job_id', j.id, 'issue', 'no_shop');
  end if;
  select * into s from zil.print_shops where id = v_shop;
  v_print := coalesce(app.shop_rate_cents(s.id, i.print_method, i.quantity, cardinality(i.locations)), 0);
  v_payout := case when v_wl then greatest(i.line_total_cents + v_ship - coalesce((v_blanks ->> 'total_cents')::bigint, 0) - v_fee, 0) else v_print + v_ship end;
  v_turn := coalesce(s.turnaround_days, (app.fulfil_setting('default_turnaround_days'))::integer, 5);
  v_lead := coalesce((v_blanks ->> 'lead_days')::integer, 3);
  update zil.fulfilment_jobs set shop_id = s.id, provider_id = (v_blanks ->> 'provider_id')::uuid, status = 'routed', revenue_cents = i.line_total_cents, shipping_cents = v_ship,
      blanks_cost_cents = coalesce((v_blanks ->> 'total_cents')::bigint, 0), print_cost_cents = case when v_wl then 0 else v_print end, platform_fee_cents = v_fee, payout_cents = v_payout,
      margin_cents = i.line_total_cents + v_ship - coalesce((v_blanks ->> 'total_cents')::bigint, 0) - v_payout,
      print_due = current_date + v_lead + v_turn, ship_due = current_date + v_lead + v_turn + 1, updated_at = now()
    where id = j.id returning * into j;
  perform app.job_event(j.id, 'routed', p_actor, 'To ' || s.name || coalesce(' with blanks from ' || (select name from zil.blank_providers where id = j.provider_id), ''), p_staff);
  perform app.job_issue_close(j.id, 'no_shop'); perform app.job_issue_close(j.id, 'capability');

  if v_blanks is null then
    perform app.job_flag(j.id, case when app.blanks_known(i.id) then 'out_of_stock' else 'no_blanks_source' end,
      case when app.blanks_known(i.id) then 'No provider has every size of ' || i.product_name || ' in ' || i.color || ' in stock.' else 'No provider lists ' || i.product_name || ' in ' || i.color || '. Add it to a provider''s catalogue.' end, p_actor, p_staff);
  else
    perform app.job_issue_close(j.id, 'out_of_stock'); perform app.job_issue_close(j.id, 'no_blanks_source');
    insert into zil.blank_purchase_orders (number, job_id, provider_id, ship_to, lines, total_cents)
    values ('PO-' || nextval('zil.po_number_seq'), j.id, j.provider_id, jsonb_build_object('name', s.name, 'contact', s.contact_name, 'phone', s.phone) || s.address, v_blanks -> 'lines', (v_blanks ->> 'total_cents')::bigint)
    returning * into v_po;
    if coalesce(app.fulfil_setting('po_send_on') #>> '{}', 'paid') = 'paid' or o.status = 'in_production' then perform app.po_send(v_po.id, p_actor, p_staff); end if;
  end if;

  perform app.email_enqueue('shop_job_new', s.email, jsonb_build_object('shop_name', s.name, 'job_number', j.number, 'job_id', j.id, 'item', app.job_item_text(i),
    'ship_due', to_char(j.ship_due, 'FMMonth FMDD'), 'payout', app.money(j.payout_cents), 'blanks_from', (select name from zil.blank_providers where id = j.provider_id)), 'transactional', 'shop_job_new:' || j.id || ':' || s.id);
  perform app.live_bump(array['fulfilment', 'orders']);
  return jsonb_build_object('ok', true, 'job_id', j.id, 'shop_id', s.id, 'provider_id', j.provider_id);
end $$;

-- Every line of a paid order, once (a line that has a job is left alone).
create function app.order_route(p_order uuid, p_actor text default 'system', p_staff uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i record; v_out jsonb := '[]'::jsonb;
begin
  for i in select x.id from zil.order_items x where x.order_id = p_order and not exists (select 1 from zil.fulfilment_jobs f where f.order_item_id = x.id) order by x.created_at, x.id loop
    v_out := v_out || jsonb_build_array(app.job_route(i.id, null, p_actor, p_staff));
  end loop;
  return v_out;
end $$;

-- Order status changes drive the chain: paid routes it; in production (artwork approved) sends held purchase orders and
-- tells shops the job may be printed once blanks are in; cancelled or refunded stops every job not yet shipped.
create function app.order_fulfilment_hook() returns trigger
language plpgsql security definer set search_path = '' as $$
declare j record;
begin
  if new.status is not distinct from old.status then return new; end if;
  if new.status = 'paid' and coalesce((app.fulfil_setting('auto_route'))::boolean, true) then
    perform app.order_route(new.id);
  elsif new.status = 'in_production' then
    for j in select p.id from zil.blank_purchase_orders p join zil.fulfilment_jobs f on f.id = p.job_id where f.order_id = new.id and p.status = 'draft' loop
      perform app.po_send(j.id);
    end loop;
    for j in select f.id, f.number, s.email, s.name from zil.fulfilment_jobs f join zil.print_shops s on s.id = f.shop_id where f.order_id = new.id and f.status not in ('cancelled', 'shipped', 'delivered') loop
      perform app.job_event(j.id, 'artwork_approved', 'system', 'The customer approved the artwork. Print once the blanks are in.');
      perform app.email_enqueue('shop_job_ready', j.email, jsonb_build_object('shop_name', j.name, 'job_number', j.number, 'job_id', j.id), 'transactional', 'shop_job_ready:' || j.id);
    end loop;
  elsif new.status in ('cancelled', 'refunded') then
    for j in select f.id, f.number, f.status, s.email, s.name from zil.fulfilment_jobs f left join zil.print_shops s on s.id = f.shop_id where f.order_id = new.id and f.status not in ('cancelled', 'shipped', 'delivered') loop
      update zil.fulfilment_jobs set status = 'cancelled', updated_at = now() where id = j.id;
      perform app.job_event(j.id, 'cancelled', 'system', 'The order was ' || new.status || '.');
      perform app.job_issue_close(j.id);
      if j.email is not null then perform app.email_enqueue('shop_job_cancelled', j.email, jsonb_build_object('shop_name', j.name, 'job_number', j.number), 'transactional', 'shop_job_cancelled:' || j.id); end if;
    end loop;
    update zil.blank_purchase_orders p set status = 'cancelled', updated_at = now() from zil.fulfilment_jobs f
     where f.id = p.job_id and f.order_id = new.id and p.status in ('draft', 'sent', 'confirmed');
  end if;
  return new;
end $$;
revoke all on function app.order_fulfilment_hook() from public, anon, authenticated;
create trigger order_fulfilment_hook after update of status on zil.orders for each row execute function app.order_fulfilment_hook();

-- When every job of an order has shipped, the order ships (its tracking lists each parcel); when every job is delivered,
-- the order is delivered. The order emails of 0026 go from there.
create function app.order_follow_jobs(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o zil.orders; v_open integer; v_undelivered integer; v_tracking text;
begin
  select * into o from zil.orders where id = p_order for update;
  select count(*) filter (where status not in ('shipped', 'delivered', 'cancelled')), count(*) filter (where status <> 'delivered' and status <> 'cancelled')
    into v_open, v_undelivered from zil.fulfilment_jobs where order_id = o.id;
  if not exists (select 1 from zil.fulfilment_jobs where order_id = o.id and status <> 'cancelled') then return; end if;
  if v_open = 0 and o.status = 'in_production' then
    select string_agg(coalesce(carrier || ' ', '') || tracking, ', ' order by shipped_at) into v_tracking from zil.fulfilment_jobs where order_id = o.id and tracking is not null;
    update zil.orders set status = 'shipped', tracking = left(coalesce(v_tracking, tracking), 300) where id = o.id returning * into o;
    insert into zil.order_events (order_id, kind, from_status, to_status, note) values (o.id, 'status', 'in_production', 'shipped', 'Every part shipped from the print shop');
  end if;
  if v_undelivered = 0 and o.status = 'shipped' then
    update zil.orders set status = 'delivered' where id = o.id;
    insert into zil.order_events (order_id, kind, from_status, to_status, note) values (o.id, 'status', 'shipped', 'delivered', 'Every part delivered');
  end if;
end $$;

-- One step of a job, by a shop member, a staff member or the system. The order of steps is fixed; staff may move a job on
-- past a step a shop forgot. Printing waits for the approved artwork.
create function app.job_step(p_job uuid, p_to text, p_actor text, p jsonb default '{}'::jsonb, p_staff uuid default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare j zil.fulfilment_jobs; o zil.orders; s zil.print_shops; v_from text; v_hold integer; v_payout uuid;
  v_order text[] := array['routed', 'blanks_ordered', 'blanks_shipped', 'blanks_received', 'printing', 'printed', 'shipped', 'delivered'];
begin
  select * into j from zil.fulfilment_jobs where id = p_job for update;
  if not found then raise exception 'That job does not exist.' using errcode = '22023'; end if;
  select * into o from zil.orders where id = j.order_id;
  v_from := j.status;
  if j.status in ('cancelled', 'unrouted') then raise exception 'This job is %; nothing more can be done on it.', replace(j.status, '_', ' ') using errcode = '22023'; end if;
  if array_position(v_order, p_to) is null then raise exception 'That step does not exist.' using errcode = '22023'; end if;
  if array_position(v_order, p_to) <= array_position(v_order, j.status) then raise exception 'This job is already %.', replace(j.status, '_', ' ') using errcode = '22023'; end if;
  if p_actor = 'shop' and p_to in ('blanks_shipped') then raise exception 'The provider marks the blanks as shipped.' using errcode = '22023'; end if;
  if p_actor = 'shop' and array_position(v_order, p_to) - array_position(v_order, j.status) > 1 and not (j.status in ('blanks_ordered') and p_to = 'blanks_received') then
    raise exception 'Do the steps in order: this job is %.', replace(j.status, '_', ' ') using errcode = '22023';
  end if;
  if p_to in ('printing', 'printed', 'shipped') and o.status not in ('in_production', 'shipped') then
    raise exception 'The artwork is not approved yet. Wait for "Ready to print" before printing.' using errcode = '22023';
  end if;
  if p_to = 'shipped' and (coalesce(btrim(p ->> 'tracking'), '') = '' or coalesce(btrim(p ->> 'carrier'), '') = '') then
    raise exception 'Enter the carrier and the tracking number.' using errcode = '22023';
  end if;
  if p_to = 'shipped' and length(btrim(p ->> 'tracking')) > 80 then raise exception 'The tracking number is too long.' using errcode = '22023'; end if;

  update zil.fulfilment_jobs set status = p_to, updated_at = now(),
      carrier = case when p_to = 'shipped' then left(btrim(p ->> 'carrier'), 40) else carrier end,
      tracking = case when p_to = 'shipped' then btrim(p ->> 'tracking') else tracking end,
      shipped_at = case when p_to = 'shipped' then now() else shipped_at end,
      delivered_at = case when p_to = 'delivered' then now() else delivered_at end
    where id = j.id returning * into j;
  perform app.job_event(j.id, 'step:' || p_to, p_actor, coalesce(p ->> 'note', 'From ' || replace(v_from, '_', ' ')), p_staff);
  if p_to in ('blanks_received') then
    update zil.blank_purchase_orders set status = 'received', updated_at = now() where job_id = j.id and status in ('sent', 'confirmed', 'shipped');
    perform app.job_issue_close(j.id, 'late');
  end if;
  select * into s from zil.print_shops where id = j.shop_id;

  if p_to = 'shipped' then
    perform app.job_issue_close(j.id, 'late');
    if j.payout_cents > 0 and s.id is not null then
      v_hold := coalesce((app.fulfil_setting('payout_hold_days'))::integer, 7);
      v_payout := app.payout_queue(jsonb_build_object('party_id', s.id, 'reference', j.number, 'amount_cents', j.payout_cents, 'hold', v_hold || ' days'));
      update zil.fulfilment_jobs set payout_id = v_payout where id = j.id;
      perform app.email_enqueue('shop_payout_queued', s.email, jsonb_build_object('shop_name', s.name, 'job_number', j.number, 'amount', app.money(j.payout_cents),
        'when', to_char(now() + make_interval(days => v_hold), 'FMMonth FMDD')), 'transactional', 'shop_payout_queued:' || j.id);
    end if;
  end if;
  if p_to in ('shipped', 'delivered') then perform app.order_follow_jobs(j.order_id); end if;
  perform app.live_bump(array['fulfilment', 'orders']);
  return jsonb_build_object('ok', true, 'status', j.status);
end $$;

-- ---------------------------------------------------------------- the provider's link (purchase order page)
create function app.po_for_token(p_token_sha256 text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('number', p.number, 'status', p.status, 'provider_name', pr.name, 'ship_to', p.ship_to, 'lines', p.lines, 'total_cents', p.total_cents,
           'expected_on', p.expected_on, 'carrier', p.carrier, 'tracking', p.tracking, 'provider_ref', p.provider_ref, 'sent_at', p.sent_at)
    from zil.blank_purchase_orders p join zil.blank_providers pr on pr.id = p.provider_id
   where p.token_sha256 = p_token_sha256 and p.link_expires_at > now() and p.status <> 'cancelled' $$;

-- p_do: confirm (expected_on, provider_ref), shipped (carrier, tracking), problem (note: out of stock, a size missing...).
create function app.po_provider_act(p_token_sha256 text, p_do text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare po zil.blank_purchase_orders; j zil.fulfilment_jobs; s zil.print_shops;
begin
  select * into po from zil.blank_purchase_orders where token_sha256 = p_token_sha256 and link_expires_at > now() for update;
  if not found or po.status = 'cancelled' then raise exception 'This link is not valid any more. Reply to the purchase order email.' using errcode = '22023'; end if;
  select * into j from zil.fulfilment_jobs where id = po.job_id;
  select * into s from zil.print_shops where id = j.shop_id;
  if p_do = 'confirm' then
    if po.status not in ('sent', 'confirmed') then raise exception 'This order is already %.', po.status using errcode = '22023'; end if;
    update zil.blank_purchase_orders set status = 'confirmed', confirmed_at = coalesce(confirmed_at, now()), expected_on = nullif(p ->> 'expected_on', '')::date,
        provider_ref = left(nullif(btrim(p ->> 'provider_ref'), ''), 80), updated_at = now() where id = po.id;
    update app.todo set done_at = now() where source = 'po_confirm:' || po.id and done_at is null;
    perform app.job_event(j.id, 'po_confirmed', 'provider', 'Purchase order ' || po.number || ' confirmed' || coalesce(', arriving ' || to_char(nullif(p ->> 'expected_on', '')::date, 'FMMonth FMDD'), ''));
  elsif p_do = 'shipped' then
    if po.status not in ('sent', 'confirmed', 'shipped') then raise exception 'This order is already %.', po.status using errcode = '22023'; end if;
    if coalesce(btrim(p ->> 'tracking'), '') = '' then raise exception 'Enter the tracking number.' using errcode = '22023'; end if;
    update zil.blank_purchase_orders set status = 'shipped', confirmed_at = coalesce(confirmed_at, now()), carrier = left(nullif(btrim(p ->> 'carrier'), ''), 40),
        tracking = left(btrim(p ->> 'tracking'), 80), shipped_at = now(), updated_at = now() where id = po.id returning * into po;
    update app.todo set done_at = now() where source = 'po_confirm:' || po.id and done_at is null;
    update zil.fulfilment_jobs set status = 'blanks_shipped', updated_at = now() where id = j.id and status in ('routed', 'blanks_ordered');
    perform app.job_event(j.id, 'blanks_shipped', 'provider', 'Blanks shipped: ' || coalesce(po.carrier || ' ', '') || po.tracking);
    if s.id is not null then
      perform app.email_enqueue('shop_blanks_shipped', s.email, jsonb_build_object('shop_name', s.name, 'job_number', j.number, 'job_id', j.id, 'po_number', po.number,
        'tracking', coalesce(po.carrier || ' ', '') || po.tracking), 'transactional', 'shop_blanks_shipped:' || po.id);
    end if;
  elsif p_do = 'problem' then
    if coalesce(btrim(p ->> 'note'), '') = '' then raise exception 'Say what the problem is (for example which size is out of stock).' using errcode = '22023'; end if;
    update zil.blank_purchase_orders set status = 'problem', problem_note = left(btrim(p ->> 'note'), 2000), updated_at = now() where id = po.id;
    perform app.job_flag(j.id, 'provider_problem', 'Purchase order ' || po.number || ': ' || btrim(p ->> 'note'), 'provider');
  else raise exception 'That action is not available.' using errcode = '22023';
  end if;
  perform app.live_bump(array['fulfilment']);
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- print shop portal (members sign in as customers)
-- The shop a signed-in person belongs to, or null.
create function app.shop_of(p_customer uuid) returns uuid
language sql stable security definer set search_path = '' as $$
  select m.shop_id from zil.print_shop_members m join zil.customers c on c.email = m.email and c.id = p_customer and c.deleted_at is null
    join zil.print_shops s on s.id = m.shop_id and s.status in ('approved', 'active', 'paused')
   order by (m.role = 'owner') desc, m.added_at limit 1 $$;

-- What a shop sees of a job: never the retail price or the Zillions margin of a Zillions order.
create function app.shop_job_json(j zil.fulfilment_jobs, p_full boolean default false) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('id', j.id, 'number', j.number, 'status', j.status, 'issue', j.issue, 'issue_note', j.issue_note, 'quantity', j.quantity,
      'item', app.job_item_text(i), 'product_name', i.product_name, 'color', i.color, 'print_method', i.print_method, 'locations', to_jsonb(i.locations), 'specs', i.specs,
      'sizes', (select coalesce(jsonb_agg(jsonb_build_object('size', z.size, 'qty', z.qty) order by z.size), '[]'::jsonb) from app.item_sizes(i) z),
      'print_due', j.print_due, 'ship_due', j.ship_due, 'carrier', j.carrier, 'tracking', j.tracking, 'payout_cents', j.payout_cents, 'print_cost_cents', j.print_cost_cents,
      'white_label', j.white_label, 'created_at', j.created_at, 'ready_to_print', o.status in ('in_production', 'shipped', 'delivered'), 'order_number', o.number)
    || case when j.white_label then jsonb_build_object('revenue_cents', j.revenue_cents, 'platform_fee_cents', j.platform_fee_cents, 'blanks_cost_cents', j.blanks_cost_cents) else '{}'::jsonb end
    || case when p_full then jsonb_build_object(
         'ship_to', case when o.status in ('in_production', 'shipped') and j.status not in ('delivered', 'cancelled') then
                      jsonb_build_object('name', o.customer_name) || (o.shipping_address - 'country') end,
         'design_key', case when o.status in ('in_production', 'shipped', 'delivered') then i.design_key end,
         'render_key', case when o.status in ('in_production', 'shipped', 'delivered') then i.render_key end,
         'proof', (select jsonb_build_object('id', d.id, 'version', f.version, 'content_type', d.content_type) from zil.order_proofs f join app.document d on d.id = f.document_id
                    where f.order_id = o.id and f.status = 'approved' order by f.version desc limit 1),
         'blanks', (select jsonb_build_object('po_number', p.number, 'status', p.status, 'expected_on', p.expected_on, 'carrier', p.carrier, 'tracking', p.tracking, 'lines', p.lines - 'cost_cents')
                      from zil.blank_purchase_orders p where p.job_id = j.id and p.status <> 'cancelled' order by p.created_at desc limit 1),
         'events', (select coalesce(jsonb_agg(jsonb_build_object('at', e.at, 'kind', e.kind, 'actor', e.actor, 'note', e.note) order by e.at desc, e.id desc), '[]'::jsonb)
                      from zil.fulfilment_events e where e.job_id = j.id)) else '{}'::jsonb end
  from zil.order_items i join zil.orders o on o.id = i.order_id where i.id = j.order_item_id $$;

create function app.shop_home(p_customer uuid) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare v_shop uuid := app.shop_of(p_customer); s zil.print_shops;
begin
  if v_shop is null then return null; end if;
  select * into s from zil.print_shops where id = v_shop;
  return jsonb_build_object(
    'shop', jsonb_build_object('id', s.id, 'name', s.name, 'slug', s.slug, 'status', s.status, 'email', s.email, 'phone', s.phone, 'contact_name', s.contact_name, 'address', s.address,
      'capabilities', to_jsonb(s.capabilities), 'service_provinces', to_jsonb(s.service_provinces), 'capacity_per_day', s.capacity_per_day, 'turnaround_days', s.turnaround_days,
      'agreement_signed_at', s.agreement_signed_at, 'open_pieces', app.shop_open_pieces(s.id),
      'role', (select m.role from zil.print_shop_members m join zil.customers c on c.email = m.email where c.id = p_customer and m.shop_id = s.id)),
    'rates', (select coalesce(jsonb_agg(jsonb_build_object('method', r.method, 'unit_cents', r.unit_cents, 'extra_location_cents', r.extra_location_cents, 'setup_cents', r.setup_cents) order by r.method), '[]'::jsonb)
                from zil.print_shop_rates r where r.shop_id = s.id),
    'payout_account', (select jsonb_build_object('payouts_enabled', a.payouts_enabled, 'details_submitted', a.details_submitted, 'currently_due', a.currently_due) from app.connect_account a where a.party_id = s.id),
    'jobs', (select coalesce(jsonb_agg(app.shop_job_json(j) order by (j.status in ('shipped', 'delivered', 'cancelled')), j.created_at desc), '[]'::jsonb)
               from (select * from zil.fulfilment_jobs x where x.shop_id = s.id order by x.created_at desc limit 200) j),
    'payouts', (select coalesce(jsonb_agg(jsonb_build_object('reference', p.reference, 'amount_cents', p.amount_cents, 'status', p.status, 'eligible_at', p.eligible_at, 'sent_at', p.sent_at) order by p.created_at desc), '[]'::jsonb)
                  from (select * from app.payout x where x.party_id = s.id order by x.created_at desc limit 100) p));
end $$;

create function app.shop_job(p_customer uuid, p_job uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.shop_job_json(j, true) from zil.fulfilment_jobs j where j.id = p_job and j.shop_id = app.shop_of(p_customer) $$;

-- A shop's file of a job (artwork or approved proof), only once the artwork is approved.
create function app.shop_job_file(p_customer uuid, p_job uuid, p_which text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case p_which
           when 'design' then (select jsonb_build_object('storage_key', i.design_key, 'content_type', null, 'filename', 'artwork-' || j.number) where i.design_key is not null)
           when 'render' then (select jsonb_build_object('storage_key', i.render_key, 'content_type', 'image/png', 'filename', 'mockup-' || j.number || '.png') where i.render_key is not null)
           when 'proof' then (select jsonb_build_object('storage_key', d.storage_key, 'content_type', d.content_type, 'filename', coalesce(d.filename, 'proof-' || j.number))
                                from zil.order_proofs f join app.document d on d.id = f.document_id where f.order_id = o.id and f.status = 'approved' order by f.version desc limit 1)
         end
    from zil.fulfilment_jobs j join zil.order_items i on i.id = j.order_item_id join zil.orders o on o.id = j.order_id
   where j.id = p_job and j.shop_id = app.shop_of(p_customer) and o.status in ('in_production', 'shipped', 'delivered') $$;

-- A shop member's action on a job: received, printing, printed, shipped (carrier, tracking), delivered, issue (kind, note).
create function app.shop_job_act(p_customer uuid, p_job uuid, p_do text, p jsonb default '{}'::jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare j zil.fulfilment_jobs; v_shop uuid := app.shop_of(p_customer);
begin
  select * into j from zil.fulfilment_jobs where id = p_job and shop_id = v_shop;
  if v_shop is null or not found then raise exception 'That job is not in your list.' using errcode = '42501'; end if;
  if (select status from zil.print_shops where id = v_shop) not in ('active', 'paused') then raise exception 'Your shop is not active yet.' using errcode = '42501'; end if;
  if p_do = 'issue' then
    if coalesce(p ->> 'kind', '') not in ('misprint', 'late', 'damaged', 'blanks_short', 'other') then raise exception 'Choose what went wrong.' using errcode = '22023'; end if;
    if coalesce(length(btrim(p ->> 'note')), 0) < 5 then raise exception 'Describe the problem in a few words.' using errcode = '22023'; end if;
    perform app.job_flag(j.id, p ->> 'kind', btrim(p ->> 'note'), 'shop');
    return jsonb_build_object('ok', true);
  end if;
  if p_do not in ('blanks_received', 'printing', 'printed', 'shipped', 'delivered') then raise exception 'That action is not available.' using errcode = '22023'; end if;
  return app.job_step(j.id, p_do, 'shop', p);
end $$;

-- The shop's own profile: capacity, turnaround, service area, phone, address, rates. Owners only.
create function app.shop_profile_save(p_customer uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid := app.shop_of(p_customer); r jsonb;
begin
  if v_shop is null or not exists (select 1 from zil.print_shop_members m join zil.customers c on c.email = m.email where c.id = p_customer and m.shop_id = v_shop and m.role = 'owner') then
    raise exception 'Only the shop owner can change the profile.' using errcode = '42501';
  end if;
  return app.print_shop_apply_fields(v_shop, p, true);
end $$;

-- ---------------------------------------------------------------- staff and admin
-- Shared field writer for Admin and the shop owner. p: name, contact_name, phone, address {line1, line2, city, province,
-- postal_code}, capabilities[], service_provinces[], capacity_per_day, turnaround_days, rates [{method, unit_cents, extra_location_cents, setup_cents}].
create function app.print_shop_apply_fields(p_shop uuid, p jsonb, p_by_shop boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb; v_caps text[];
begin
  if p ? 'capabilities' then
    v_caps := array(select jsonb_array_elements_text(p -> 'capabilities'));
    if not v_caps <@ array['screen_print', 'embroidery', 'dtf', 'dtg'] then raise exception 'Choose methods from the list.' using errcode = '22023'; end if;
  end if;
  if p ? 'service_provinces' and exists (select 1 from jsonb_array_elements_text(p -> 'service_provinces') x where x not in (select province from zil.tax_rules)) then
    raise exception 'A province in the service area is not known.' using errcode = '22023';
  end if;
  update zil.print_shops set
      name = coalesce(nullif(btrim(p ->> 'name'), ''), name), contact_name = coalesce(nullif(btrim(p ->> 'contact_name'), ''), contact_name),
      phone = case when p ? 'phone' then nullif(btrim(p ->> 'phone'), '') else phone end,
      address = case when p ? 'address' then (p -> 'address') else address end,
      province = case when p ? 'address' then nullif(upper(p #>> '{address,province}'), '') else province end,
      capabilities = coalesce(v_caps, capabilities),
      service_provinces = case when p ? 'service_provinces' then array(select upper(jsonb_array_elements_text(p -> 'service_provinces'))) else service_provinces end,
      capacity_per_day = coalesce((p ->> 'capacity_per_day')::integer, capacity_per_day), turnaround_days = coalesce((p ->> 'turnaround_days')::integer, turnaround_days),
      updated_at = now()
    where id = p_shop;
  if p ? 'rates' then
    for r in select * from jsonb_array_elements(p -> 'rates') loop
      if r ->> 'unit_cents' is null or r ->> 'unit_cents' = '' then
        delete from zil.print_shop_rates where shop_id = p_shop and method = r ->> 'method';
      else
        insert into zil.print_shop_rates (shop_id, method, unit_cents, extra_location_cents, setup_cents)
        values (p_shop, r ->> 'method', (r ->> 'unit_cents')::bigint, coalesce((r ->> 'extra_location_cents')::bigint, 0), coalesce((r ->> 'setup_cents')::bigint, 0))
        on conflict (shop_id, method) do update set unit_cents = excluded.unit_cents, extra_location_cents = excluded.extra_location_cents, setup_cents = excluded.setup_cents, updated_at = now();
      end if;
    end loop;
  end if;
  perform app.live_bump(array['fulfilment']);
  return jsonb_build_object('ok', true, 'id', p_shop);
end $$;

-- A print shop application from the public form (a lead of kind supplier) becomes a shop in "applied".
create function app.print_shop_from_lead() returns trigger
language plpgsql security definer set search_path = '' as $$
declare v_slug text; v_name text; v_caps text[]; v_id uuid;
begin
  if new.kind <> 'supplier' or new.email is null then return new; end if;
  v_name := coalesce(nullif(btrim(new.detail ->> 'business_name'), ''), nullif(btrim(new.name), ''), 'Print shop');
  v_slug := left(trim(both '-' from regexp_replace(lower(v_name), '[^a-z0-9]+', '-', 'g')), 30);
  if length(v_slug) < 2 then v_slug := 'shop'; end if;
  if exists (select 1 from zil.print_shops where slug = v_slug) then v_slug := left(v_slug, 25) || '-' || substr(md5(new.id::text), 1, 4); end if;
  v_caps := array(select x from jsonb_array_elements_text(coalesce(new.detail -> 'decoration_types', '[]'::jsonb)) x where x in ('screen_print', 'embroidery', 'dtf', 'dtg'));
  insert into zil.print_shops (slug, name, contact_name, email, phone, capabilities, lead_id, notes, address)
  values (v_slug, v_name, new.name, lower(new.email), new.phone, v_caps, new.id, left(new.message, 4000), jsonb_build_object('city', nullif(btrim(new.detail ->> 'location'), '')))
  returning id into v_id;
  insert into zil.print_shop_members (shop_id, email, role) values (v_id, lower(new.email), 'owner') on conflict do nothing;
  return new;
end $$;
revoke all on function app.print_shop_from_lead() from public, anon, authenticated;
create trigger print_shop_from_lead after insert on app.lead for each row when (new.kind = 'supplier') execute function app.print_shop_from_lead();

create function app.print_shop_json(s zil.print_shops) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(s) || jsonb_build_object('open_pieces', app.shop_open_pieces(s.id),
    'members', (select coalesce(jsonb_agg(jsonb_build_object('email', m.email, 'role', m.role) order by m.added_at), '[]'::jsonb) from zil.print_shop_members m where m.shop_id = s.id),
    'rates', (select coalesce(jsonb_agg(to_jsonb(r) - 'shop_id' order by r.method), '[]'::jsonb) from zil.print_shop_rates r where r.shop_id = s.id),
    'payout_account', (select jsonb_build_object('payouts_enabled', a.payouts_enabled, 'currently_due', a.currently_due) from app.connect_account a where a.party_id = s.id),
    'jobs_done', (select count(*) from zil.fulfilment_jobs j where j.shop_id = s.id and j.status in ('shipped', 'delivered'))) $$;

create function app.print_shops_list(p jsonb default '{}'::jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rows', coalesce(jsonb_agg(app.print_shop_json(s) order by s.created_at desc), '[]'::jsonb))
    from zil.print_shops s where nullif(p ->> 'status', '') is null or s.status = p ->> 'status' $$;

create function app.print_shop_detail(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.print_shop_json(s) || jsonb_build_object(
    'jobs', (select coalesce(jsonb_agg(jsonb_build_object('id', j.id, 'number', j.number, 'status', j.status, 'issue', j.issue, 'quantity', j.quantity, 'payout_cents', j.payout_cents, 'created_at', j.created_at) order by j.created_at desc), '[]'::jsonb)
               from (select * from zil.fulfilment_jobs x where x.shop_id = s.id order by x.created_at desc limit 50) j),
    'payouts', (select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'reference', p.reference, 'amount_cents', p.amount_cents, 'status', p.status, 'eligible_at', p.eligible_at, 'transfer_id', p.transfer_id) order by p.created_at desc), '[]'::jsonb)
                  from (select * from app.payout x where x.party_id = s.id order by x.created_at desc limit 50) p))
  from zil.print_shops s where s.id = p_id $$;

-- Admin: create or change a shop. p: id (absent: new), slug, email, members [emails], plus the fields of print_shop_apply_fields.
create function app.print_shop_save(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid; v_email text := lower(nullif(btrim(p ->> 'email'), '')); m text;
begin
  if v_id is null then
    if v_email is null then raise exception 'A print shop needs an email address.' using errcode = '22023'; end if;
    insert into zil.print_shops (slug, name, email, status) values (lower(btrim(p ->> 'slug')), btrim(p ->> 'name'), v_email, 'approved') returning id into v_id;
    insert into zil.print_shop_members (shop_id, email, role) values (v_id, v_email, 'owner') on conflict do nothing;
  elsif v_email is not null then
    update zil.print_shops set email = v_email where id = v_id;
  end if;
  if p ? 'members' then
    delete from zil.print_shop_members where shop_id = v_id and role = 'staff' and email not in (select lower(btrim(x)) from jsonb_array_elements_text(p -> 'members') x);
    for m in select lower(btrim(x)) from jsonb_array_elements_text(p -> 'members') x where btrim(x) <> '' loop
      insert into zil.print_shop_members (shop_id, email, role) values (v_id, m, 'staff') on conflict do nothing;
    end loop;
  end if;
  perform app.print_shop_apply_fields(v_id, p);
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'print_shop.save', v_id::text, jsonb_build_object('keys', (select jsonb_agg(k) from jsonb_object_keys(p) k)));
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Admin: approve (sends the welcome with the agreement to sign in the portal), activate, pause, end, decline.
create function app.print_shop_status(p_id uuid, p_status text, p_staff uuid, p_note text default null) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s zil.print_shops; v_from text;
begin
  select * into s from zil.print_shops where id = p_id for update;
  if not found then raise exception 'That print shop does not exist.' using errcode = '22023'; end if;
  v_from := s.status;
  if p_status not in ('approved', 'active', 'paused', 'ended', 'declined') then raise exception 'That status does not exist.' using errcode = '22023'; end if;
  if p_status = 'active' then
    if s.agreement_signed_at is null then raise exception 'The shop has not signed the partner agreement yet.' using errcode = '22023'; end if;
    if cardinality(s.capabilities) = 0 or not exists (select 1 from zil.print_shop_rates r where r.shop_id = s.id) then raise exception 'Add the shop''s methods and rates first.' using errcode = '22023'; end if;
    if coalesce(s.address ->> 'line1', '') = '' or s.province is null then raise exception 'Add the shop''s delivery address first: blanks are shipped there.' using errcode = '22023'; end if;
  end if;
  if p_status = 'approved' and v_from not in ('applied', 'declined') then raise exception 'Only an application is approved.' using errcode = '22023'; end if;
  update zil.print_shops set status = p_status, approved_by = case when p_status = 'approved' then p_staff else approved_by end, approved_at = case when p_status = 'approved' then now() else approved_at end, updated_at = now()
    where id = s.id returning * into s;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'print_shop.status', s.id::text, jsonb_build_object('from', v_from, 'to', p_status, 'note', p_note));
  if p_status = 'approved' then
    perform app.email_enqueue('shop_approved', s.email, jsonb_build_object('shop_name', s.name, 'first_name', split_part(coalesce(s.contact_name, ''), ' ', 1)), 'transactional', 'shop_approved:' || s.id);
  elsif p_status = 'active' then
    perform app.email_enqueue('shop_activated', s.email, jsonb_build_object('shop_name', s.name), 'transactional', 'shop_activated:' || s.id || ':' || to_char(now(), 'YYYYMMDD'));
  elsif p_status = 'declined' then
    perform app.email_enqueue('shop_declined', s.email, jsonb_build_object('shop_name', s.name, 'first_name', split_part(coalesce(s.contact_name, ''), ' ', 1)), 'transactional', 'shop_declined:' || s.id);
  end if;
  perform app.live_bump(array['fulfilment']);
  return jsonb_build_object('ok', true, 'status', s.status);
end $$;

-- The agreement's merged fields for a shop (the portal makes the sign request with these, kit esign).
create function app.shop_agreement_fields(p_customer uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('shop_id', s.id, 'shop_name', s.name, 'shop_city', coalesce(nullif(s.address ->> 'city', ''), 'Canada'), 'signer_name', coalesce(nullif(s.contact_name, ''), s.name),
           'signer_email', s.email, 'payout_hold_days', coalesce(app.fulfil_setting('payout_hold_days') #>> '{}', '7'), 'signed', s.agreement_signed_at is not null,
           'rates', coalesce((select string_agg(replace(r.method, '_', ' ') || ' ' || app.money(r.unit_cents) || ' a piece' || case when r.setup_cents > 0 then ' plus ' || app.money(r.setup_cents) || ' setup' else '' end, '; ' order by r.method)
                               from zil.print_shop_rates r where r.shop_id = s.id), 'as agreed in writing with Zillions'))
    from zil.print_shops s where s.id = app.shop_of(p_customer) $$;

create function app.shop_agreement_link(p_customer uuid, p_request uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare v_shop uuid := app.shop_of(p_customer);
begin
  if v_shop is null or not exists (select 1 from app.sign_request where id = p_request and subject = 'print_shop:' || v_shop and status = 'open') then
    raise exception 'That agreement link does not belong to your shop.' using errcode = '42501';
  end if;
  update app.sign_request q set status = 'void', closed_at = now(), closed_reason = 'replaced by a new link'
    from zil.print_shops s where s.id = v_shop and q.id = s.agreement_request_id and q.status = 'open' and q.id <> p_request;
  update zil.print_shops set agreement_request_id = p_request, updated_at = now() where id = v_shop;
end $$;

-- A signed agreement: the shop is told, the team is told, and an approved shop with methods, rates and address is active.
create function app.shop_agreement_signed() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s zil.print_shops;
begin
  if new.subject not like 'print_shop:%' then return new; end if;
  select * into s from zil.print_shops where id = substr(new.subject, 12)::uuid for update;
  if not found then return new; end if;
  update zil.print_shops set agreement_signed_at = now(), agreement_request_id = new.id, updated_at = now() where id = s.id returning * into s;
  if s.status = 'approved' and cardinality(s.capabilities) > 0 and exists (select 1 from zil.print_shop_rates r where r.shop_id = s.id) and coalesce(s.address ->> 'line1', '') <> '' and s.province is not null then
    update zil.print_shops set status = 'active' where id = s.id returning * into s;
  end if;
  perform app.email_enqueue('shop_agreement_signed', s.email, jsonb_build_object('shop_name', s.name, 'active', s.status = 'active'), 'transactional', 'shop_agreement_signed:' || new.id);
  perform app.email_staff('staff_shop_agreement_signed', jsonb_build_object('shop_name', s.name, 'shop_id', s.id, 'active', s.status = 'active'), 'staff_shop_agreement_signed:' || new.id);
  perform app.live_bump(array['fulfilment']);
  return new;
end $$;
revoke all on function app.shop_agreement_signed() from public, anon, authenticated;
create trigger shop_agreement_signed after update of status on app.sign_request for each row when (new.status = 'signed' and old.status is distinct from 'signed') execute function app.shop_agreement_signed();

-- Providers and the catalogue. p: id, code, name, contact_name, order_email, phone, website, feed, api_kind, lead_days, active, notes.
create function app.provider_save(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_id uuid := nullif(p ->> 'id', '')::uuid;
begin
  if v_id is null then
    insert into zil.blank_providers (code, name, order_email) values (lower(btrim(p ->> 'code')), btrim(p ->> 'name'), lower(btrim(p ->> 'order_email'))) returning id into v_id;
  end if;
  update zil.blank_providers set name = coalesce(nullif(btrim(p ->> 'name'), ''), name), contact_name = case when p ? 'contact_name' then nullif(btrim(p ->> 'contact_name'), '') else contact_name end,
      order_email = coalesce(lower(nullif(btrim(p ->> 'order_email'), '')), order_email), phone = case when p ? 'phone' then nullif(btrim(p ->> 'phone'), '') else phone end,
      website = case when p ? 'website' then nullif(btrim(p ->> 'website'), '') else website end, feed = coalesce(nullif(p ->> 'feed', ''), feed),
      api_kind = case when p ? 'api_kind' then nullif(p ->> 'api_kind', '') else api_kind end, lead_days = coalesce((p ->> 'lead_days')::integer, lead_days),
      active = coalesce((p ->> 'active')::boolean, active), notes = case when p ? 'notes' then nullif(btrim(p ->> 'notes'), '') else notes end, updated_at = now()
    where id = v_id;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, 'provider.save', v_id::text, '{}'::jsonb);
  return jsonb_build_object('ok', true, 'id', v_id);
end $$;

-- Catalogue rows from a CSV or a feed: style, color, size, cost_cents, stock (blank: not reported), provider_sku, lead_days.
-- A row that is not readable is skipped and listed; the rest go in. p_replace: rows of this provider not in the file go inactive.
create function app.skus_import(p_provider uuid, p_rows jsonb, p_replace boolean default false) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r jsonb; n integer := 0; v_bad jsonb := '[]'::jsonb; v_seen uuid[] := '{}'; v_id uuid; v_row integer := 0; v_off integer := 0;
begin
  if not exists (select 1 from zil.blank_providers where id = p_provider) then raise exception 'That provider does not exist.' using errcode = '22023'; end if;
  if jsonb_typeof(p_rows) <> 'array' or jsonb_array_length(p_rows) > 20000 then raise exception 'Send up to 20,000 rows at a time.' using errcode = '22023'; end if;
  for r in select * from jsonb_array_elements(p_rows) loop
    v_row := v_row + 1;
    if coalesce(btrim(r ->> 'style'), '') = '' or coalesce(btrim(r ->> 'color'), '') = '' or coalesce(btrim(r ->> 'size'), '') = '' or coalesce(r ->> 'cost_cents', '') !~ '^[0-9]{1,9}$'
       or coalesce(r ->> 'stock', '') !~ '^[0-9]{0,9}$' then
      if jsonb_array_length(v_bad) < 50 then v_bad := v_bad || jsonb_build_array(v_row); end if;
      continue;
    end if;
    insert into zil.blank_skus (provider_id, style, color, size, cost_cents, stock, stock_at, provider_sku, lead_days, product_id)
    values (p_provider, btrim(r ->> 'style'), btrim(r ->> 'color'), upper(btrim(r ->> 'size')), (r ->> 'cost_cents')::bigint, nullif(r ->> 'stock', '')::integer,
            case when nullif(r ->> 'stock', '') is not null then now() end, nullif(btrim(r ->> 'provider_sku'), ''), nullif(r ->> 'lead_days', '')::integer,
            (select id from zil.products where lower(sanmar_style) = lower(btrim(r ->> 'style')) or slug = lower(btrim(r ->> 'style')) limit 1))
    on conflict (provider_id, lower(style), lower(color), upper(size)) do update set cost_cents = excluded.cost_cents, stock = excluded.stock, stock_at = excluded.stock_at,
      provider_sku = coalesce(excluded.provider_sku, zil.blank_skus.provider_sku), lead_days = excluded.lead_days, product_id = coalesce(excluded.product_id, zil.blank_skus.product_id), active = true, updated_at = now()
    returning id into v_id;
    v_seen := v_seen || v_id; n := n + 1;
  end loop;
  if p_replace then
    update zil.blank_skus set active = false, updated_at = now() where provider_id = p_provider and active and not (id = any (v_seen));
    get diagnostics v_off = row_count;
  end if;
  update zil.blank_providers set updated_at = now() where id = p_provider;
  return jsonb_build_object('ok', true, 'saved', n, 'skipped_rows', v_bad, 'skipped_count', v_row - n, 'turned_off', v_off);
end $$;

create function app.providers_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(to_jsonb(pr) || jsonb_build_object('skus', (select count(*) from zil.blank_skus s where s.provider_id = pr.id and s.active),
           'in_stock', (select count(*) from zil.blank_skus s where s.provider_id = pr.id and s.active and (s.stock is null or s.stock > 0)),
           'stock_at', (select max(stock_at) from zil.blank_skus s where s.provider_id = pr.id)) order by pr.name), '[]'::jsonb)
  from zil.blank_providers pr $$;

create function app.job_staff_json(j zil.fulfilment_jobs) returns jsonb
language sql stable security definer set search_path = '' as $$
  select to_jsonb(j) || jsonb_build_object('item', app.job_item_text(i), 'order_number', o.number, 'order_status', o.status, 'customer_name', o.customer_name, 'province', o.province,
    'shop_name', (select name from zil.print_shops where id = j.shop_id), 'provider_name', (select name from zil.blank_providers where id = j.provider_id),
    'late', j.ship_due is not null and j.ship_due < current_date and j.status not in ('shipped', 'delivered', 'cancelled'))
  from zil.order_items i join zil.orders o on o.id = i.order_id where i.id = j.order_item_id $$;

-- The fulfilment board: filter by status, or 'issues' for every job with a problem; newest first.
create function app.fulfilment_list(p jsonb default '{}'::jsonb) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('rows', coalesce(jsonb_agg(app.job_staff_json(j) order by j.created_at desc), '[]'::jsonb),
    'counts', (select jsonb_build_object('issues', count(*) filter (where issue is not null and status <> 'cancelled'), 'open', count(*) filter (where status not in ('shipped', 'delivered', 'cancelled')),
                 'late', count(*) filter (where ship_due < current_date and status not in ('shipped', 'delivered', 'cancelled'))) from zil.fulfilment_jobs))
  from (select * from zil.fulfilment_jobs x
         where (coalesce(p ->> 'filter', '') = '' and x.status not in ('delivered', 'cancelled'))
            or (p ->> 'filter' = 'issues' and x.issue is not null and x.status <> 'cancelled')
            or (p ->> 'filter' = 'late' and x.ship_due < current_date and x.status not in ('shipped', 'delivered', 'cancelled'))
            or x.status = p ->> 'filter'
         order by x.created_at desc limit 200) j $$;

create function app.fulfilment_job(p_id uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select app.job_staff_json(j) || jsonb_build_object(
    'pos', (select coalesce(jsonb_agg(to_jsonb(p) - 'token_sha256' order by p.created_at desc), '[]'::jsonb) from zil.blank_purchase_orders p where p.job_id = j.id),
    'events', (select coalesce(jsonb_agg(jsonb_build_object('at', e.at, 'kind', e.kind, 'actor', e.actor, 'note', e.note, 'by', (select name from app.staff s where s.id = e.staff_id)) order by e.at desc, e.id desc), '[]'::jsonb)
                 from zil.fulfilment_events e where e.job_id = j.id),
    'shops', (select coalesce(jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name, 'price_cents', app.shop_rate_cents(s.id, i.print_method, i.quantity, cardinality(i.locations)), 'open_pieces', app.shop_open_pieces(s.id)) order by s.name), '[]'::jsonb)
                from zil.print_shops s where s.status = 'active' and i.print_method = any (s.capabilities)),
    'payout', (select jsonb_build_object('status', p.status, 'eligible_at', p.eligible_at, 'transfer_id', p.transfer_id) from app.payout p where p.id = j.payout_id))
  from zil.fulfilment_jobs j join zil.order_items i on i.id = j.order_item_id where j.id = p_id $$;

create function app.order_fulfilment(p_order uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(app.job_staff_json(j) order by j.created_at), '[]'::jsonb) from zil.fulfilment_jobs j where j.order_id = p_order $$;

-- Staff actions on a job. p: id, do ('route' with optional shop_id / 'skip' current shop, 'step' with to + carrier/tracking,
-- 'issue' with kind and note, 'clear' an issue, 'po_send', 'po_received', 'cancel').
create function app.fulfilment_act(p jsonb, p_staff uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare j zil.fulfilment_jobs; v_do text := p ->> 'do'; v_po uuid;
begin
  if current_setting('app.staff_role', true) not in ('admin', 'production') and not exists (select 1 from app.staff where id = p_staff and owner) then
    raise exception 'This is for production staff.' using errcode = '42501';
  end if;
  select * into j from zil.fulfilment_jobs where id = (p ->> 'id')::uuid;
  if not found then raise exception 'That job does not exist.' using errcode = '22023'; end if;
  if v_do = 'route' then
    return app.job_route(j.order_item_id, nullif(p ->> 'shop_id', '')::uuid, 'staff', p_staff, case when (p ->> 'skip')::boolean then j.shop_id end);
  elsif v_do = 'step' then
    return app.job_step(j.id, p ->> 'to', 'staff', p, p_staff);
  elsif v_do = 'issue' then
    if coalesce(length(btrim(p ->> 'note')), 0) < 3 then raise exception 'Write what the problem is.' using errcode = '22023'; end if;
    perform app.job_flag(j.id, coalesce(nullif(p ->> 'kind', ''), 'other'), p ->> 'note', 'staff', p_staff);
  elsif v_do = 'clear' then
    perform app.job_issue_close(j.id);
    perform app.job_event(j.id, 'issue_cleared', 'staff', p ->> 'note', p_staff);
  elsif v_do = 'po_send' then
    select id into v_po from zil.blank_purchase_orders where job_id = j.id and status in ('draft', 'sent') order by created_at desc limit 1;
    if v_po is null then raise exception 'This job has no purchase order to send. Route it again.' using errcode = '22023'; end if;
    return app.po_send(v_po, 'staff', p_staff);
  elsif v_do = 'cancel' then
    if j.status in ('shipped', 'delivered', 'cancelled') then raise exception 'A job that shipped cannot be cancelled.' using errcode = '22023'; end if;
    update zil.fulfilment_jobs set status = 'cancelled', updated_at = now() where id = j.id;
    update zil.blank_purchase_orders set status = 'cancelled', updated_at = now() where job_id = j.id and status in ('draft', 'sent', 'confirmed');
    perform app.job_issue_close(j.id);
    perform app.job_event(j.id, 'cancelled', 'staff', p ->> 'note', p_staff);
  else raise exception 'That action is not available.' using errcode = '22023';
  end if;
  perform app.live_bump(array['fulfilment']);
  return jsonb_build_object('ok', true);
end $$;

-- Payouts to shops for Finance and Admin: hold, release (kit functions), list.
create function app.shop_payouts_list() returns jsonb
language sql stable security definer set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object('id', p.id, 'reference', p.reference, 'amount_cents', p.amount_cents, 'status', p.status, 'eligible_at', p.eligible_at, 'sent_at', p.sent_at,
           'transfer_id', p.transfer_id, 'error', p.error, 'hold_reason', p.hold_reason, 'shop_name', s.name, 'shop_id', s.id,
           'account_ready', coalesce((select a.payouts_enabled from app.connect_account a where a.party_id = s.id), false)) order by p.created_at desc), '[]'::jsonb)
  from (select * from app.payout x order by x.created_at desc limit 300) p join zil.print_shops s on s.id = p.party_id $$;

create function app.shop_payout_hold(p_staff uuid, p jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('app.staff_role', true) not in ('admin', 'finance') and not exists (select 1 from app.staff where id = p_staff and owner) then
    raise exception 'This is for Finance.' using errcode = '42501';
  end if;
  -- the kit's check names operations staff; at Zillions Finance and Admin hold payouts, so the check is made here
  update app.payout set status = case when (p ->> 'hold')::boolean then 'held' else 'pending' end, held_by = case when (p ->> 'hold')::boolean then p_staff end,
      hold_reason = case when (p ->> 'hold')::boolean then left(p ->> 'reason', 300) end, attempts = case when (p ->> 'hold')::boolean then attempts else 0 end, error = null, updated_at = now()
    where id = (p ->> 'id')::uuid and ((p ->> 'hold')::boolean and status in ('pending', 'failed') or not (p ->> 'hold')::boolean and status in ('held', 'failed'));
  if not found then raise exception 'This payout cannot be changed now.' using errcode = '22023'; end if;
  insert into app.audit_log (actor, action, subject, detail) values (p_staff::text, case when (p ->> 'hold')::boolean then 'payout.hold' else 'payout.release' end, p ->> 'id', jsonb_build_object('reason', p ->> 'reason'));
  return jsonb_build_object('ok', true);
end $$;

-- A payout the tick sent: the shop is told once.
create function app.shop_payout_sent_notice() returns trigger
language plpgsql security definer set search_path = '' as $$
declare s zil.print_shops;
begin
  select * into s from zil.print_shops where id = new.party_id;
  if found then
    perform app.email_enqueue('shop_payout_sent', s.email, jsonb_build_object('shop_name', s.name, 'reference', new.reference, 'amount', app.money(new.amount_cents)), 'transactional', 'shop_payout_sent:' || new.id);
  end if;
  return new;
end $$;
revoke all on function app.shop_payout_sent_notice() from public, anon, authenticated;
create trigger shop_payout_sent_notice after update of status on app.payout for each row when (new.status = 'sent' and old.status is distinct from 'sent') execute function app.shop_payout_sent_notice();

-- ---------------------------------------------------------------- the tick: late providers, late blanks, late jobs
create function app.fulfilment_tick() returns jsonb
language plpgsql security definer set search_path = '' as $$
declare r record; v_po integer := 0; v_late integer := 0; v_grace integer := coalesce((app.fulfil_setting('late_grace_days'))::integer, 1); v_hours integer := coalesce((app.fulfil_setting('po_confirm_hours'))::integer, 24);
begin
  -- a provider that has not answered a purchase order
  for r in select p.id, p.number, pr.name, f.id as job_id, f.number as job_number from zil.blank_purchase_orders p join zil.blank_providers pr on pr.id = p.provider_id join zil.fulfilment_jobs f on f.id = p.job_id
            where p.status = 'sent' and p.sent_at < now() - make_interval(hours => v_hours)
              and not exists (select 1 from app.todo t where t.source = 'po_confirm:' || p.id) loop
    insert into app.todo (title, priority, source, kind, role, detail, url, object_id, due)
    values ('Call ' || r.name || ': purchase order ' || r.number || ' not confirmed', 2, 'po_confirm:' || r.id, 'fulfilment', 'production',
            'The provider has not confirmed the blanks for job ' || r.job_number || '. Call or email them, then record the answer on the job.', '/staff/fulfilment/' || r.job_id, r.job_id::text, current_date);
    v_po := v_po + 1;
  end loop;
  -- blanks that did not arrive by the date the provider gave
  for r in select f.id from zil.fulfilment_jobs f join zil.blank_purchase_orders p on p.job_id = f.id and p.status in ('confirmed', 'shipped')
            where f.status in ('blanks_ordered', 'blanks_shipped') and p.expected_on is not null and p.expected_on + v_grace < current_date and f.issue is null loop
    perform app.job_flag(r.id, 'late', 'The blanks have not been marked received and were due by the provider''s date.', 'system');
    v_late := v_late + 1;
  end loop;
  -- jobs past their ship-by date: the shop is asked, the customer told of the delay once
  for r in select f.id, f.number, f.order_id, s.email, s.name from zil.fulfilment_jobs f join zil.print_shops s on s.id = f.shop_id
            where f.status in ('routed', 'blanks_ordered', 'blanks_shipped', 'blanks_received', 'printing', 'printed') and f.ship_due + v_grace < current_date and f.issue is null loop
    perform app.job_flag(r.id, 'late', 'The job is past its ship-by date.', 'system');
    perform app.email_enqueue('shop_job_late', r.email, jsonb_build_object('shop_name', r.name, 'job_number', r.number, 'job_id', r.id), 'transactional', 'shop_job_late:' || r.id);
    perform app.email_enqueue('customer_order_delayed', c.email, app.order_email_vars(o), 'transactional', 'customer_order_delayed:' || o.id)
       from zil.orders o join zil.customers c on c.id = o.customer_id where o.id = r.order_id;
    v_late := v_late + 1;
  end loop;
  return jsonb_build_object('po_todos', v_po, 'late', v_late);
end $$;

-- The payout account of a party (a shop), for the portal's setup button.
create function app.connect_account_of(p_party uuid) returns text
language sql stable security definer set search_path = '' as $$ select account_id from app.connect_account where party_id = p_party $$;

-- ---------------------------------------------------------------- the door
select pg_temp.patch_fn('app.door(uuid, text, text, text, jsonb)'::regprocedure, $o$    else raise exception 'That action is not available.'$o$,
  $n$    when 'staff_read:fulfilment' then return app.fulfilment_list(p);
    when 'staff_read:fulfilment_job' then return app.fulfilment_job((p ->> 'id')::uuid);
    when 'staff_read:order_fulfilment' then return app.order_fulfilment((p ->> 'id')::uuid);
    when 'staff_read:print_shops' then return app.print_shops_list(p);
    when 'staff_read:print_shop' then return app.print_shop_detail((p ->> 'id')::uuid);
    when 'staff_read:providers' then return app.providers_list();
    when 'staff_read:shop_payouts' then
      if v_role not in ('admin', 'finance') and not v_owner then raise exception 'This is for Finance.' using errcode = '42501'; end if;
      return app.shop_payouts_list();
    when 'ops_do:fulfilment_act' then return app.fulfilment_act(p, p_staff);
    when 'staff_do:shop_payout_hold' then return app.shop_payout_hold(p_staff, p);
    when 'admin_do:print_shop_save' then return app.print_shop_save(p, p_staff);
    when 'admin_do:print_shop_status' then return app.print_shop_status((p ->> 'id')::uuid, p ->> 'status', p_staff, p ->> 'note');
    when 'admin_do:provider_save' then return app.provider_save(p, p_staff);
    when 'admin_do:skus_import' then return app.skus_import((p ->> 'provider_id')::uuid, p -> 'rows', coalesce((p ->> 'replace')::boolean, false));
    else raise exception 'That action is not available.'$n$);

do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
            where n.nspname = 'app' and p.prokind = 'f' and p.prorettype <> 'trigger'::regtype and p.proname = any (array['connect_account_of', 'blanks_known', 'blanks_pick', 'fulfil_setting', 'fulfilment_act', 'fulfilment_job', 'fulfilment_list', 'fulfilment_tick', 'item_sizes', 'job_event', 'job_flag', 'job_issue_close', 'job_item_text', 'job_route', 'job_staff_json', 'job_step', 'order_follow_jobs', 'order_fulfilment', 'order_fulfilment_hook', 'order_route', 'po_for_token', 'po_provider_act', 'po_send', 'print_shop_apply_fields', 'print_shop_detail', 'print_shop_from_lead', 'print_shop_json', 'print_shop_save', 'print_shop_status', 'print_shops_list', 'provider_save', 'providers_list', 'shop_address_text', 'shop_agreement_fields', 'shop_agreement_link', 'shop_agreement_signed', 'shop_home', 'shop_job', 'shop_job_act', 'shop_job_file', 'shop_job_json', 'shop_of', 'shop_open_pieces', 'shop_payout_hold', 'shop_payout_sent_notice', 'shop_payouts_list', 'shop_pick', 'shop_profile_save', 'shop_rate_cents', 'skus_import']) loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

update app.schema_marker set version = 31, applied_at = now();
